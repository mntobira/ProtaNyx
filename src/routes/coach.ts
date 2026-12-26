import { Hono } from 'hono'
import type { Env } from '../types'
import { body, requireRole, str } from '../lib/guard'
import { all, limit, one, run, stmt } from '../lib/db'
import { PLANS, isPlan } from '../lib/plans'
import { addDays, isLocal, monthOf, nowLocal, todayJ, weekStartOf } from '../lib/dates'
import { composeDraft, composeLog } from '../lib/journal'
import { monthlyAnalysis } from '../lib/ai'
import { makeDraft } from '../lib/drafts'
import { monthApproved, nodesWithStars, streakOf } from '../lib/stats'
import { cleanBranches, saveTree } from '../lib/tree'
import { hashPassword } from '../lib/crypto'
import { coachEmail, firebaseCfg } from './auth'
import { pushReady, pushTo } from '../lib/push'
import { mountPush } from '../lib/pushroutes'
import { askGemini, askJson, geminiReady } from '../lib/gemini'
import { createSurvey, surveysOf, note, bundleOf, ensurePayments, getSetting, karteOf, leagueOf, mindmapOf, prepOf, prepText, qualityOf, riskBoard, runReminders, setSetting, stackOf, notifyComment, KPT_AXES } from '../lib/tools'

export const coach = new Hono<Env>()
coach.use('*', requireRole('coach'))
mountPush(coach, 'coach')
const own = (db: any, id: number) => one<any>(db, "SELECT * FROM users WHERE id=? AND role='client'", id)

coach.get('/home', async c => {
  const db = c.env.DB, u = c.get('user')
  const queue = await all(db, `SELECT a.id, a.title, a.minutes, a.place, a.scheduled_at, a.resched, a.done_at, u.id AS uid, u.name, u.plan, n.title AS node_title,
      s.id AS sub_id, s.text, s.url, (s.image IS NOT NULL) AS has_img
    FROM actions a JOIN users u ON u.id=a.user_id LEFT JOIN nodes n ON n.id=a.node_id
    JOIN submissions s ON s.id=(SELECT MAX(id) FROM submissions WHERE action_id=a.id)
    WHERE a.status='submitted' ORDER BY a.done_at`)
  const clients = await all<any>(db, `SELECT u.id, u.name, u.plan, u.goal, u.onboarded, u.last_seen_at, u.next_session_at,
      (SELECT COUNT(*) FROM actions a WHERE a.user_id=u.id AND a.status='approved') AS stars,
      (SELECT COUNT(*) FROM actions a WHERE a.user_id=u.id AND a.week_start=? ) AS week_total,
      (SELECT COUNT(*) FROM actions a WHERE a.user_id=u.id AND a.week_start=? AND a.status='approved') AS week_done,
      (SELECT COUNT(*) FROM actions a WHERE a.user_id=u.id AND a.status='submitted') AS waiting,
      (SELECT COUNT(*) FROM messages m WHERE m.user_id=u.id AND m.sender_role='client' AND m.is_read=0) AS unread
    FROM users u WHERE u.role='client' ORDER BY waiting DESC, u.last_seen_at DESC`, weekStartOf(todayJ()), weekStartOf(todayJ()))
  const apps = (await one<{ c: number }>(db, "SELECT COUNT(*) c FROM applications WHERE status='new'"))?.c || 0
  await runReminders(db, c.env)
  const month = monthOf(todayJ()); await ensurePayments(db, month)
  const [risk, unpaid, unread] = await Promise.all([riskBoard(db), one<{ c: number }>(db, "SELECT COUNT(*) c FROM payments WHERE month=? AND status='unpaid'", month), one<{ c: number }>(db, "SELECT COUNT(*) c FROM messages WHERE sender_role='client' AND is_read=0")])
  return c.json({ ok: true, me: { name: u.name }, queue, clients, newApps: apps, today: todayJ(), badges: { risk: risk.filter(r => r.level === 'high').length, watch: risk.filter(r => r.level === 'mid').length, unpaid: unpaid?.c || 0, unread: unread?.c || 0 } })
})

// 下書きの再作成（失敗したときの「もう一度作る」）
coach.post('/draft/:id', async c => {
  const id = Number(c.req.param('id'))
  const a = await one<any>(c.env.DB, "SELECT id FROM actions WHERE id=? AND status='submitted'", id)
  if (!a) return c.json({ ok: false, error: 'not_found' }, 404)
  if (!(await limit(c.env.DB, `draft:${c.get('user').id}`, 60, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const r = await makeDraft(c.env, id)
  return c.json(r.ok ? { ok: true, draft: { ok: true, decision: r.decision, comment: r.comment } } : { ok: false, error: r.error })
})
coach.get('/submissions/:id/image', async c => {
  const r = await one<{ image: string }>(c.env.DB, 'SELECT image FROM submissions WHERE id=?', Number(c.req.param('id')))
  return r?.image ? c.json({ ok: true, image: r.image }) : c.json({ ok: false }, 404)
})
coach.post('/review/:id', async c => {
  const db = c.env.DB, u = c.get('user'), id = Number(c.req.param('id')), b = await body(c)
  const decision = b.decision === 'approved' || b.decision === 'returned' ? b.decision : null
  if (!decision) return c.json({ ok: false, error: 'decision' }, 422)
  const a = await one<any>(db, "SELECT * FROM actions WHERE id=? AND status='submitted'", id)
  if (!a) return c.json({ ok: false, error: 'state' }, 409)
  const sub = await one<{ id: number }>(db, 'SELECT id FROM submissions WHERE action_id=? ORDER BY id DESC LIMIT 1', id)
  const comment = str(b.comment, 500) || null
  if (decision === 'returned' && !comment) return c.json({ ok: false, error: 'comment' }, 422)
  await db.batch([
    db.prepare('UPDATE actions SET status=? WHERE id=?').bind(decision, id),
    db.prepare('INSERT INTO reviews (submission_id,action_id,decision,comment,auto,coach_id) VALUES (?,?,?,?,0,?)').bind(sub!.id, id, decision, comment, u.id),
  ])
  await notifyComment(db, c.env, a.user_id, a.title, decision)
  return c.json({ ok: true })
})
coach.get('/clients/:id', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), cl = await own(db, id)
  if (!cl) return c.json({ ok: false, error: 'not_found' }, 404)
  const [nodes, acts, notes, streak, ma, chat, report] = await Promise.all([
    nodesWithStars(db, id),
    all(db, `SELECT a.id, a.node_id, a.title, a.minutes, a.place, a.scheduled_at, a.status, a.resched, a.done_at, a.week_start, n.title AS node_title,
        (SELECT comment FROM reviews r WHERE r.action_id=a.id ORDER BY r.id DESC LIMIT 1) AS review_comment,
        (SELECT text FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_text,
        (SELECT url FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_url,
        (SELECT CASE WHEN image IS NOT NULL THEN s.id END FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_img
      FROM actions a LEFT JOIN nodes n ON n.id=a.node_id WHERE a.user_id=? ORDER BY a.scheduled_at DESC LIMIT 60`, id),
    all(db, 'SELECT week_start, okr, keep, problem, try, next_actions, submitted_at, coach_comment FROM weekly_notes WHERE user_id=? AND submitted_at IS NOT NULL ORDER BY week_start DESC LIMIT 12', id),
    streakOf(db, cl), monthApproved(db, id),
    all(db, 'SELECT id, sender_role, body, created_at FROM messages WHERE user_id=? ORDER BY id DESC LIMIT 100', id),
    (async () => {
      const m = monthOf(todayJ())
      const a = await all<any>(db, 'SELECT status,resched,scheduled_at,minutes,place FROM actions WHERE user_id=? AND substr(scheduled_at,1,7)=?', id, m)
      const n = await all<any>(db, 'SELECT keep, problem FROM weekly_notes WHERE user_id=? AND substr(week_start,1,7)=? AND submitted_at IS NOT NULL', id, m)
      const saved = await one<{ coach_comment: string | null }>(db, 'SELECT coach_comment FROM monthly_reports WHERE user_id=? AND month=?', id, m)
      return { month: m, data: monthlyAnalysis(a, n), coach_comment: saved?.coach_comment || null }
    })(),
  ])
  await run(db, "UPDATE messages SET is_read=1 WHERE user_id=? AND sender_role='client' AND is_read=0", id)
  const { pass_hash, profile, google_sub, ...pub } = cl
  return c.json({ ok: true, client: { ...pub, google_linked: !!google_sub, profile: profile ? JSON.parse(profile) : null, planLabel: PLANS[cl.plan as keyof typeof PLANS].label, max: PLANS[cl.plan as keyof typeof PLANS].branches }, nodes, actions: acts, notes, streak, monthApproved: ma, chat, report })
})
coach.get('/clients/:id/log', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), cl = await own(db, id)
  if (!cl) return c.json({ ok: false, error: 'not_found' }, 404)
  return c.json({ ok: true, items: await composeLog(db, id, { memo: true, limit: 80 }), draft: await composeDraft(db, id, cl.name) })
})
coach.post('/clients/:id/journal', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c), u = c.get('user')
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  const kind = b.kind === 'memo' ? 'memo' : 'session', title = str(b.title, 60), text = str(b.body, 4000)
  const at = b.at ? (isLocal(b.at) ? b.at : null) : nowLocal()
  if (!at) return c.json({ ok: false, error: 'when' }, 422)
  if (!title || !text) return c.json({ ok: false, error: 'empty' }, 422)
  await run(db, 'INSERT INTO journal (user_id,kind,title,body,held_at,coach_id) VALUES (?,?,?,?,?,?)', id, kind, title, text, at, u.id)
  return c.json({ ok: true })
})
coach.delete('/clients/:id/journal/:jid', async c => {
  const db = c.env.DB, id = Number(c.req.param('id'))
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  await run(db, 'DELETE FROM journal WHERE id=? AND user_id=?', Number(c.req.param('jid')), id); return c.json({ ok: true })
})
coach.put('/clients/:id/tree', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), cl = await own(db, id), b = await body(c)
  if (!cl) return c.json({ ok: false, error: 'not_found' }, 404)
  const goal = str(b.goal, 60), br = cleanBranches(b.branches, cl.plan)
  if (goal.length < 2 || br.length < 2) return c.json({ ok: false, error: 'invalid' }, 422)
  await saveTree(db, id, cl.plan, goal, br)
  await run(db, 'UPDATE users SET onboarded=1 WHERE id=?', id)
  return c.json({ ok: true })
})
coach.put('/clients/:id/session', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  const at = b.at ? (isLocal(b.at) ? b.at : null) : null
  if (b.at && !at) return c.json({ ok: false, error: 'when' }, 422)
  const meet = str(b.meet, 300)
  if (meet && !/^https:\/\/[^\s]+$/i.test(meet)) return c.json({ ok: false, error: 'url' }, 422)
  await run(db, 'UPDATE users SET next_session_at=?, meet_url=?, session_note=? WHERE id=?', at, meet || null, str(b.note, 300) || null, id)
  return c.json({ ok: true })
})
// お客様の追加：名前・Googleのメールアドレスでコーチが登録。本人は「Googleでログイン」するだけで入れる
coach.post('/clients', async c => {
  const db = c.env.DB, u = c.get('user'), b = await body(c), name = str(b.name, 40), em = str(b.email, 254).toLowerCase()
  if (!name) return c.json({ ok: false, error: 'name' }, 422)
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(em)) return c.json({ ok: false, error: 'email' }, 422)
  if (!isPlan(b.plan)) return c.json({ ok: false, error: 'plan' }, 422)
  if (em === coachEmail(c.env) || await one(db, 'SELECT id FROM users WHERE lower(email)=? OR lower(contract_email)=?', em, em)) return c.json({ ok: false, error: 'exists' }, 409)
  if (!(await limit(db, 'client:add', 60, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  // パスワードは使わないので、誰にも分からない値を入れる
  const r = await run(db, "INSERT INTO users (role,email,name,pass_hash,plan,coach_id,handle,contract_email) VALUES ('client',?,?,?,?,?,?,?)", em, name, await hashPassword(crypto.randomUUID() + crypto.randomUUID()), b.plan, u.id, name, em)
  const id = Number(r.meta.last_row_id)
  await run(db, "INSERT INTO messages (user_id,sender_role,body,auto,is_read) VALUES (?,'coach',?,1,0)", id, `${name}さん、はじめまして。コーチの谷です。まずは、なりたい姿を一言で大丈夫なので教えてください。`)
  return c.json({ ok: true, id })
})
coach.put('/clients/:id/plan', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  if (!isPlan(b.plan)) return c.json({ ok: false, error: 'plan' }, 422)
  await run(db, 'UPDATE users SET plan=? WHERE id=?', b.plan, id); return c.json({ ok: true })
})
coach.put('/clients/:id/contract', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  const st = b.status === 'paused' ? 'paused' : 'active', em = str(b.email, 254).toLowerCase()
  if (em && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(em)) return c.json({ ok: false, error: 'email' }, 422)
  if (em && await one(db, "SELECT id FROM users WHERE id!=? AND (lower(contract_email)=? OR lower(email)=?)", id, em, em)) return c.json({ ok: false, error: 'exists' }, 409)
  // メールを変えたら、前の Google との紐づけを外し、前の人のログイン・通知・カレンダー購読も切る
  const cur = await own(db, id)
  const changed = String(cur.contract_email || cur.email).toLowerCase() !== (em || String(cur.email).toLowerCase())
  await run(db, 'UPDATE users SET contract_status=?, contract_email=? WHERE id=?', st, em || null, id)
  if (changed) {
    // pass_hash を作り直すと、発行済みのログインがすべて無効になる
    await run(db, 'UPDATE users SET google_sub=NULL, cal_token=NULL, pass_hash=? WHERE id=?', await hashPassword(crypto.randomUUID() + crypto.randomUUID()), id)
    await run(db, 'DELETE FROM push_subs WHERE user_id=?', id)
  }
  return c.json({ ok: true })
})
coach.put('/clients/:id/note-comment', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  if (!(await own(db, id)) || typeof b.week !== 'string') return c.json({ ok: false, error: 'not_found' }, 404)
  const r = await run(db, 'UPDATE weekly_notes SET coach_comment=? WHERE user_id=? AND week_start=?', str(b.comment, 600) || null, id, b.week)
  return r.meta.changes ? c.json({ ok: true }) : c.json({ ok: false, error: 'not_found' }, 404)
})
coach.put('/clients/:id/report-comment', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  if (!(await own(db, id)) || !/^\d{4}-\d{2}$/.test(String(b.month))) return c.json({ ok: false, error: 'invalid' }, 422)
  await run(db, `INSERT INTO monthly_reports (user_id,month,data,coach_comment) VALUES (?,?,'{}',?) ON CONFLICT(user_id,month) DO UPDATE SET coach_comment=excluded.coach_comment`, id, b.month, str(b.comment, 800) || null)
  return c.json({ ok: true })
})
coach.post('/clients/:id/chat', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c), text = str(b.body, 800), cid = /^[A-Za-z0-9_-]{8,40}$/.test(String(b.cid || '')) ? String(b.cid) : null
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  if (!text) return c.json({ ok: false, error: 'empty' }, 422)
  // 同じ送信IDの再送は、二重に入れない・二重に通知しない
  if (cid) { const dup = await one<{ id: number }>(db, 'SELECT id FROM messages WHERE user_id=? AND cid=?', id, cid); if (dup) return c.json({ ok: true, id: dup.id, dup: true }) }
  const r = await run(db, "INSERT INTO messages (user_id,sender_role,body,cid) VALUES (?,'coach',?,?)", id, text, cid)
  try { await pushTo(c.env, id, { title: 'コーチからメッセージ', body: text, url: '/#/chat', tag: 'chat' }) } catch { /* 通知失敗は無視 */ }
  return c.json({ ok: true, id: r.meta.last_row_id })
})
// 開いている会話の「新着だけ」。相手の新しいメッセージ・自分の送信の既読位置を返す（軽い）
coach.get('/clients/:id/poll', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), after = Math.max(0, Math.floor(Number(c.req.query('after'))) || 0)
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  const msgs = await all<any>(db, 'SELECT id, sender_role, body, auto, is_read, created_at, cid FROM messages WHERE user_id=? AND id>? ORDER BY id LIMIT 100', id, after)
  const readUpTo = (await one<{ m: number | null }>(db, "SELECT MAX(id) m FROM messages WHERE user_id=? AND sender_role='coach' AND is_read=1", id))?.m || 0
  if (msgs.some(m => m.sender_role === 'client')) await run(db, "UPDATE messages SET is_read=1 WHERE user_id=? AND sender_role='client' AND is_read=0", id)
  return c.json({ ok: true, messages: msgs, readUpTo })
})
// 本番の設定の確認（値そのものは返さない。入っているか・形式が合っているかだけ）
coach.get('/system', c => {
  const e = c.env, u = c.get('user'), ce = coachEmail(e), cron = String(e.CRON_SECRET || '').length >= 16
  const mask = ce ? ce.replace(/^(.)[^@]*(@.*)$/, '$1***$2') : ''
  return c.json({ ok: true,
    google: !!firebaseCfg(e), coachEmail: mask, coachLinked: !!u.google_sub, coachEmailMatch: !!ce && u.email === ce,
    demo: e.DEMO_MODE === '1', publicUrl: !!e.PUBLIC_URL, push: pushReady(e), cron, ai: geminiReady(e) })
})
// 画面のどこにいても、未読の件数だけを軽く確かめる
coach.get('/unread', async c => c.json({ ok: true, unread: (await one<{ c: number }>(c.env.DB, "SELECT COUNT(*) c FROM messages WHERE sender_role='client' AND is_read=0"))?.c || 0 }))

coach.get('/applications', async c => c.json({ ok: true, applications: await all(c.env.DB, 'SELECT * FROM applications ORDER BY id DESC LIMIT 200') }))
coach.put('/applications/:id', async c => {
  const b = await body(c)
  if (!['new', 'contacted', 'invited', 'closed'].includes(b.status)) return c.json({ ok: false, error: 'status' }, 422)
  await run(c.env.DB, 'UPDATE applications SET status=? WHERE id=?', b.status, Number(c.req.param('id'))); return c.json({ ok: true })
})

// ---------- コーチ業務ツール ----------
coach.get('/risk', async c => c.json({ ok: true, items: await riskBoard(c.env.DB) }))

coach.get('/stack', async c => c.json({ ok: true, items: await stackOf(c.env.DB) }))
// 下書きのコメントでまとめて承認する（コメントは画面で確認・編集したもの。下書きが無いものはコメントの入力が必要）
coach.post('/stack/run', async c => {
  const db = c.env.DB, u = c.get('user'), b = await body(c)
  const list = Array.isArray(b.items) ? b.items.slice(0, 50) : []
  if (!list.length) return c.json({ ok: false, error: 'empty' }, 422)
  const items = await stackOf(db), map = new Map(items.map(i => [i.id, i]))
  const ops: any[] = []; let ok = 0, ret = 0; const notify: [number, string, string][] = []
  for (const x of list) {
    const it = map.get(Number(x?.id)); if (!it) continue
    const decision = x.decision === 'returned' ? 'returned' : 'approved'
    const comment = str(x.comment, 500) || null
    if (decision === 'returned' && !comment) continue
    ops.push(stmt(db, 'UPDATE actions SET status=? WHERE id=? AND status=\'submitted\'', decision, it.id))
    ops.push(stmt(db, 'INSERT INTO reviews (submission_id,action_id,decision,comment,auto,coach_id) VALUES (?,?,?,?,0,?)', it.sub_id, it.id, decision, comment, u.id))
    notify.push([it.uid, it.title, decision])
    decision === 'approved' ? ok++ : ret++
  }
  if (!ops.length) return c.json({ ok: false, error: 'state' }, 409)
  await db.batch(ops)
  for (const [uid, t, d] of notify) await notifyComment(db, c.env, uid, t, d)
  return c.json({ ok: true, approved: ok, returned: ret })
})

coach.get('/clients/:id/prep', async c => {
  const p = await prepOf(c.env.DB, Number(c.req.param('id')))
  return p ? c.json({ ok: true, prep: p, text: prepText(p) }) : c.json({ ok: false, error: 'not_found' }, 404)
})
// アンケート：履歴と回答を見る／コーチが自由に送る
coach.get('/clients/:id/surveys', async c => c.json({ ok: true, surveys: await surveysOf(c.env.DB, Number(c.req.param('id'))) }))
coach.post('/clients/:id/surveys', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  const u = await one<any>(db, "SELECT id FROM users WHERE id=? AND role='client'", id)
  if (!u) return c.json({ ok: false, error: 'not_found' }, 404)
  const title = str(b.title, 40) || 'コーチからのアンケート'
  const raw: any[] = Array.isArray(b.questions) ? b.questions.slice(0, 6) : []
  const q = raw.map((x, i) => ({ id: 'q' + (i + 1), t: str(x && x.t, 80), type: x && x.type === 'scale' ? 'scale' as const : 'text' as const })).filter(x => x.t)
  if (!q.length) return c.json({ ok: false, error: 'invalid', message: '質問を1つ以上入れてください' }, 422)
  if (!(await limit(db, `sv:${c.get('user').id}`, 30, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  await createSurvey(db, id, 'ask', title, q, null)
  await note(db, c.env, id, `ask:${Date.now()}`, `【アンケート】コーチから「${title}」が届きました。ホームから答えてください。`)
  return c.json({ ok: true })
})
// 事前アンケートなどから「当日の流れ」の下書きをAIで作る（コーチが確認して使う）
coach.post('/clients/:id/agenda', async c => {
  const db = c.env.DB, id = Number(c.req.param('id'))
  if (!geminiReady(c.env)) return c.json({ ok: false, error: 'no_key' }, 503)
  if (!(await limit(db, `ai:${c.get('user').id}`, 30, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const p = await prepOf(db, id); if (!p) return c.json({ ok: false, error: 'not_found' }, 404)
  const pre = p.preSurvey ? p.preSurvey.rows.map((r: any) => `・${r.t} ${r.v ?? '（未記入）'}`).join('\n') : '（事前アンケートは未回答）'
  const prompt = `あなたはコーチの準備を手伝う助手です。次の情報から、60分セッションの「当日の流れ」を5項目以内で提案してください。各項目は 時間（分）・見出し・ねらいを短い日本語で。本人の「話したいこと」を最優先にし、断定や診断はしないこと。\n\n${prepText(p)}\n\n■ 事前アンケートの回答\n${pre}`
  const schema = { type: 'OBJECT', properties: { items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { min: { type: 'INTEGER' }, title: { type: 'STRING' }, aim: { type: 'STRING' } }, required: ['min', 'title', 'aim'] } } }, required: ['items'] }
  const r = await askJson<{ items: { min: number; title: string; aim: string }[] }>(c.env, prompt, schema, 900)
  return r.ok ? c.json({ ok: true, items: r.value.items.slice(0, 6) }) : c.json({ ok: false, error: r.error }, 502)
})
coach.get('/clients/:id/bundle', async c => {
  const b = await bundleOf(c.env.DB, Number(c.req.param('id')))
  return b ? c.json({ ok: true, ...b }) : c.json({ ok: false, error: 'not_found' }, 404)
})
coach.post('/clients/:id/ai', async c => {
  const db = c.env.DB, id = Number(c.req.param('id'))
  if (!geminiReady(c.env)) return c.json({ ok: false, error: 'no_key' }, 503)
  if (!(await limit(db, `ai:${c.get('user').id}`, 30, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const b = await bundleOf(db, id); if (!b) return c.json({ ok: false, error: 'not_found' }, 404)
  const r = await askGemini(c.env, b.text, { max: 1800 })
  return r.ok ? c.json({ ok: true, text: r.text }) : c.json({ ok: false, error: r.error }, 502)
})
coach.get('/ai/status', c => c.json({ ok: true, ready: geminiReady(c.env) }))
coach.get('/clients/:id/mindmap', async c => {
  const m = await mindmapOf(c.env.DB, Number(c.req.param('id')))
  return m ? c.json({ ok: true, ...m }) : c.json({ ok: false, error: 'not_found' }, 404)
})
coach.get('/clients/:id/karte', async c => {
  const k = await karteOf(c.env.DB, Number(c.req.param('id')))
  return k ? c.json({ ok: true, ...k }) : c.json({ ok: false, error: 'not_found' }, 404)
})
coach.put('/clients/:id/karte', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  if (!(await own(db, id))) return c.json({ ok: false, error: 'not_found' }, 404)
  const tags = Array.isArray(b.tags) ? b.tags.map((t: unknown) => str(t, 16)).filter(Boolean).slice(0, 8) : []
  await run(db, `INSERT INTO kartes (user_id,view,concern,next_step,tags,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET view=excluded.view, concern=excluded.concern, next_step=excluded.next_step, tags=excluded.tags, updated_at=excluded.updated_at`,
    id, str(b.view, 800), str(b.concern, 800), str(b.next_step, 400), JSON.stringify(tags), new Date().toISOString())
  return c.json({ ok: true })
})

// チャット受信箱
coach.get('/inbox', async c => {
  const rows = await all<any>(c.env.DB, `SELECT u.id, u.name, u.plan, u.last_seen_at,
      (SELECT body FROM messages m WHERE m.user_id=u.id ORDER BY m.id DESC LIMIT 1) AS last_body,
      (SELECT sender_role FROM messages m WHERE m.user_id=u.id ORDER BY m.id DESC LIMIT 1) AS last_role,
      (SELECT created_at FROM messages m WHERE m.user_id=u.id ORDER BY m.id DESC LIMIT 1) AS last_at,
      (SELECT COUNT(*) FROM messages m WHERE m.user_id=u.id AND m.sender_role='client' AND m.is_read=0) AS unread
    FROM users u WHERE u.role='client' ORDER BY (last_at IS NULL), unread DESC, last_at DESC`)
  return c.json({ ok: true, items: rows.map(r => ({ ...r, plan_chat: PLANS[r.plan as keyof typeof PLANS].chat })) })
})
coach.get('/clients/:id/messages', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), cl = await own(db, id)
  if (!cl) return c.json({ ok: false, error: 'not_found' }, 404)
  const msgs = await all(db, 'SELECT id, sender_role, body, auto, is_read, created_at, cid FROM messages WHERE user_id=? ORDER BY id DESC LIMIT 100', id)
  await run(db, "UPDATE messages SET is_read=1 WHERE user_id=? AND sender_role='client' AND is_read=0", id)
  const risk = (await riskBoard(db)).find(r => r.id === id)
  return c.json({ ok: true, name: cl.name, plan: cl.plan, planChat: PLANS[cl.plan as keyof typeof PLANS].chat, messages: msgs.reverse(), nudge: risk?.nudge || '' })
})

// 集金
coach.get('/payments', async c => {
  const db = c.env.DB, q = String(c.req.query('month') || ''), month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : monthOf(todayJ())
  await ensurePayments(db, month)
  const rows = await all<any>(db, `SELECT p.id, p.user_id, u.name, u.plan, p.amount, p.due, p.status, p.paid_at, p.method, p.memo, p.reminded_at FROM payments p JOIN users u ON u.id=p.user_id WHERE p.month=? ORDER BY CASE p.status WHEN 'unpaid' THEN 0 ELSE 1 END, p.due, u.name`, month)
  const today = todayJ()
  const items = rows.map(r => ({ ...r, overdue: r.status === 'unpaid' && r.due < today }))
  const sum = (f: (r: any) => boolean) => items.filter(f).reduce((n, r) => n + r.amount, 0)
  return c.json({ ok: true, month, items, payDay: Number(await getSetting(db, 'pay_day', '25')), totals: { all: sum(() => true), paid: sum(r => r.status === 'paid'), unpaid: sum(r => r.status === 'unpaid'), overdue: sum(r => r.overdue), waived: sum(r => r.status === 'waived') } })
})
coach.put('/payments/:id', async c => {
  const db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  const p = await one<any>(db, 'SELECT * FROM payments WHERE id=?', id); if (!p) return c.json({ ok: false, error: 'not_found' }, 404)
  if (!['unpaid', 'paid', 'waived'].includes(b.status)) return c.json({ ok: false, error: 'status' }, 422)
  const method = str(b.method, 20) || null, memo = str(b.memo, 100) || null
  const amount = Number.isInteger(b.amount) && b.amount >= 0 && b.amount <= 1_000_000 ? b.amount : p.amount
  await run(db, 'UPDATE payments SET status=?, paid_at=?, method=?, memo=?, amount=? WHERE id=?', b.status, b.status === 'paid' ? new Date().toISOString() : null, method, memo, amount, id)
  return c.json({ ok: true })
})
coach.post('/payments/:id/remind', async c => {
  const db = c.env.DB, id = Number(c.req.param('id'))
  const p = await one<any>(db, "SELECT p.*, u.name, u.plan FROM payments p JOIN users u ON u.id=p.user_id WHERE p.id=? AND p.status='unpaid'", id); if (!p) return c.json({ ok: false, error: 'state' }, 409)
  const first = p.name.split(/\s+/).pop(), d = `${+p.due.slice(5, 7)}/${+p.due.slice(8)}`
  const text = `${first}さん、${+p.month.slice(5)}月分のご利用料金（¥${p.amount.toLocaleString('ja-JP')}）のご案内です。お支払い期限は${d}です。すでにお済みの場合は行き違いですのでご放念ください。`
  await db.batch([stmt(db, "INSERT INTO messages (user_id,sender_role,body,auto) VALUES (?,'coach',?,1)", p.user_id, text), stmt(db, 'UPDATE payments SET reminded_at=? WHERE id=?', new Date().toISOString(), id)])
  return c.json({ ok: true, text })
})
coach.put('/settings/pay-day', async c => {
  const b = await body(c), d = Number(b.day)
  if (!Number.isInteger(d) || d < 1 || d > 28) return c.json({ ok: false, error: 'day' }, 422)
  await setSetting(c.env.DB, 'pay_day', String(d)); return c.json({ ok: true })
})

// 日程調整
coach.get('/schedule', async c => {
  const db = c.env.DB, now = nowLocal(); await runReminders(db, c.env)
  const slots = await all<any>(db, `SELECT s.id, s.start_at, s.minutes, s.booked_by, u.name FROM slots s LEFT JOIN users u ON u.id=s.booked_by WHERE s.start_at>=? ORDER BY s.start_at LIMIT 120`, addDays(todayJ(), -1) + 'T00:00')
  const sessions = await all<any>(db, "SELECT id, name, plan, next_session_at, meet_url, session_note FROM users WHERE role='client' AND next_session_at IS NOT NULL AND next_session_at>=? ORDER BY next_session_at", addDays(todayJ(), -1) + 'T00:00')
  const reminders = await all<any>(db, 'SELECT r.at, r.sent_at, u.name FROM reminders r JOIN users u ON u.id=r.user_id ORDER BY r.sent_at DESC LIMIT 10')
  const nobooking = await all<any>(db, "SELECT id, name, plan FROM users WHERE role='client' AND (next_session_at IS NULL OR next_session_at<?) AND PLAN_FILTER ORDER BY name".replace('PLAN_FILTER', "plan IN ('solo','standard','premium')"), now)
  return c.json({ ok: true, now, slots, sessions, reminders, nobooking })
})
coach.post('/slots', async c => {
  const db = c.env.DB, b = await body(c)
  const dates: string[] = Array.isArray(b.starts) ? b.starts.filter(isLocal).slice(0, 60) : []
  const minutes = [30, 45, 60, 90].includes(b.minutes) ? b.minutes : 60
  if (!dates.length) return c.json({ ok: false, error: 'when' }, 422)
  const now = nowLocal(); let n = 0
  for (const d of dates) { if (d <= now) continue; const r = await run(db, 'INSERT OR IGNORE INTO slots (start_at,minutes) VALUES (?,?)', d, minutes); n += r.meta.changes }
  return c.json({ ok: true, added: n })
})
coach.delete('/slots/:id', async c => {
  const r = await run(c.env.DB, 'DELETE FROM slots WHERE id=? AND booked_by IS NULL', Number(c.req.param('id')))
  return r.meta.changes ? c.json({ ok: true }) : c.json({ ok: false, error: 'state' }, 409)
})

// コーチ自身のKPT・品質カルテ
coach.get('/quality', async c => c.json({ ok: true, ...(await qualityOf(c.env.DB)), axesDef: KPT_AXES.map(([k, l]) => ({ key: k, label: l })) }))
coach.post('/kpt', async c => {
  const db = c.env.DB, b = await body(c), scores: Record<string, number> = {}
  for (const [k] of KPT_AXES) { const v = Number(b.scores?.[k]); if (!Number.isInteger(v) || v < 1 || v > 5) return c.json({ ok: false, error: 'scores' }, 422); scores[k] = v }
  const at = b.at ? (isLocal(b.at) ? b.at : null) : nowLocal(); if (!at) return c.json({ ok: false, error: 'when' }, 422)
  const uid = Number.isInteger(b.user_id) && (await own(db, b.user_id)) ? b.user_id : null
  const keep = str(b.keep, 800), problem = str(b.problem, 800), tr = str(b.try, 800)
  if (!keep && !problem && !tr) return c.json({ ok: false, error: 'empty' }, 422)
  await run(db, 'INSERT INTO coach_kpt (user_id,held_at,keep,problem,try,scores) VALUES (?,?,?,?,?,?)', uid, at, keep || null, problem || null, tr || null, JSON.stringify(scores))
  return c.json({ ok: true })
})
coach.delete('/kpt/:id', async c => { await run(c.env.DB, 'DELETE FROM coach_kpt WHERE id=?', Number(c.req.param('id'))); return c.json({ ok: true }) })

coach.get('/league', async c => c.json({ ok: true, ...(await leagueOf(c.env.DB)) }))
