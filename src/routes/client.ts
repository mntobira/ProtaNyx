import { publicBase } from '../lib/url'
import { Hono } from 'hono'
import type { Env, Plan } from '../types'
import { body, requireRole, str } from '../lib/guard'
import { all, limit, one, run, stmt } from '../lib/db'
import { PLANS } from '../lib/plans'
import { addDays, dow, isLocal, isYmd, localPlus, monthOf, nowLocal, todayJ, weekStartOf } from '../lib/dates'
import { DOMAINS, draftNote, firstActionHints, judge, monthlyAnalysis, suggestTree } from '../lib/ai'
import { monthApproved, nodesWithStars, streakOf } from '../lib/stats'
import { buildIcs } from '../lib/ics'
import { cleanBranches, ownsNode, saveTree } from '../lib/tree'
import { hashPassword, verifyPassword } from '../lib/crypto'
import { firebaseCfg, publicUser } from './auth'
import { composeLog } from '../lib/journal'
import { answerSurvey, askWhens, leagueOf, pendingSurveys, runReminders } from '../lib/tools'
const MIN_PEERS = 5
import { TASTE, cleanTaste, tasteOf } from '../lib/taste'
import { pushReady, pushTo } from '../lib/push'
import { mountPush } from '../lib/pushroutes'
import { addItem, hierarchyOf, removeItem, saveVision, seedFromOnboarding, updateItem } from '../lib/hierarchy'
import { makeDraft } from '../lib/drafts'
import { concretize, hasPass } from '../lib/concretize'

export const client = new Hono<Env>()
client.use('*', requireRole('client'))
client.use('*', async (c, next) => {
  const u = c.get('user')
  if (!PLANS[u.plan].app && !c.req.path.endsWith('/home') && !/\/(chat(\/(unread|poll))?|push\/[a-z]+)$/.test(c.req.path)) return c.json({ ok: false, error: 'plan_no_app' }, 403)
  await next()
})

const ACT_SQL = `SELECT a.id, a.node_id, a.week_start, a.title, a.minutes, a.place, a.scheduled_at, a.status, a.resched, a.done_at, a.goal_id, n.title AS node_title,
  (SELECT comment FROM reviews r WHERE r.action_id=a.id ORDER BY r.id DESC LIMIT 1) AS review_comment,
  (SELECT decision FROM reviews r WHERE r.action_id=a.id ORDER BY r.id DESC LIMIT 1) AS review_decision,
  (SELECT text FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_text,
  (SELECT url FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_url,
  (SELECT CASE WHEN image IS NOT NULL THEN s.id END FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_img
  FROM actions a LEFT JOIN nodes n ON n.id=a.node_id`

const chatInfo = async (db: any, u: any) => {
  const p = PLANS[u.plan as Plan]
  const used = (await one<{ c: number }>(db, "SELECT COUNT(*) c FROM messages WHERE user_id=? AND sender_role='client' AND substr(created_at,1,7)=?", u.id, new Date().toISOString().slice(0, 7)))?.c || 0
  const unread = (await one<{ c: number }>(db, "SELECT COUNT(*) c FROM messages WHERE user_id=? AND sender_role='coach' AND is_read=0", u.id))?.c || 0
  return { mode: p.chat, limit: p.chatLimit, used, left: p.chat === 'limited' ? Math.max(0, p.chatLimit - used) : null, unread }
}

const pendingSurvey = async (db: any, uid: number) => one<any>(db, `SELECT j.id, j.title, j.held_at FROM journal j WHERE j.user_id=? AND j.kind='session' AND j.held_at<=? AND substr(j.held_at,1,10)>=?
  AND NOT EXISTS (SELECT 1 FROM surveys s WHERE s.user_id=j.user_id AND s.journal_id=j.id) ORDER BY j.held_at DESC LIMIT 1`, uid, nowLocal(), addDays(todayJ(), -21))

client.get('/home', async c => {
  const u = c.get('user'), db = c.env.DB, p = PLANS[u.plan]
  if (p.app) await runReminders(db, c.env)
  const base = { user: publicUser(u), plan: { key: u.plan, ...p } }
  if (!p.app) return c.json({ ok: true, ...base, locked: true, chat: await chatInfo(db, u), session: { at: u.next_session_at, meet: u.meet_url, note: u.session_note } })
  const today = todayJ(), cur = weekStartOf(today), next = addDays(cur, 7)
  const [nodes, acts, streak, mApproved, note, reviewed, chat, nextWeekCount] = await Promise.all([
    nodesWithStars(db, u.id),
    all(db, `${ACT_SQL} WHERE a.user_id=? AND a.week_start IN (?,?) ORDER BY a.scheduled_at`, u.id, cur, next),
    streakOf(db, u), monthApproved(db, u.id),
    one(db, 'SELECT submitted_at FROM weekly_notes WHERE user_id=? AND week_start=?', u.id, cur),
    one(db, `SELECT a.id, a.title, r.comment, r.created_at, r.decision FROM reviews r JOIN actions a ON a.id=r.action_id WHERE a.user_id=? AND r.comment IS NOT NULL ORDER BY r.id DESC LIMIT 1`, u.id),
    chatInfo(db, u),
    one<{ c: number }>(db, 'SELECT COUNT(*) c FROM actions WHERE user_id=? AND week_start=?', u.id, next),
  ])
  const week = (acts as any[]).filter(a => a.week_start === cur)
  const stars = (nodes as any[]).find(n => n.kind === 'goal')?.stars || 0
  return c.json({
    ok: true, ...base, goal: u.goal, nodes, today, now: nowLocal(), dow: dow(today), weekStart: cur, weekEnd: addDays(cur, 6), nextWeek: next,
    actions: acts, weekDone: week.filter(a => a.status === 'approved').length, weekTotal: week.length, stars,
    month: { approved: mApproved, target: 4, label: monthOf(today) }, streak, noteDone: !!note?.submitted_at, lastReview: reviewed,
    session: { at: u.next_session_at, meet: u.meet_url, note: u.session_note }, chat, nextWeekCount: nextWeekCount?.c || 0, survey: await pendingSurvey(db, u.id), surveys: await pendingSurveys(db, u.id), league: u.league === 1, share: u.share_goal === 1, shareAsked: u.share_asked === 1, goalDue: u.goal_due || null, taste: tasteOf(u.profile).answered, pushReady: pushReady(c.env), googleOn: !!firebaseCfg(c.env),
  })
})

// ---------- 目標の階層 ----------
const reply = (c: any, r: any) => (r.ok ? c.json({ ok: true, id: r.id }) : c.json({ ok: false, error: r.error, message: r.message }, 422))
client.get('/hierarchy', async c => c.json({ ok: true, ...(await hierarchyOf(c.env.DB, c.get('user'))) }))
client.put('/vision', async c => reply(c, await saveVision(c.env.DB, c.get('user'), await body(c))))
client.post('/goals', async c => reply(c, await addItem(c.env.DB, c.get('user'), await body(c))))
client.put('/goals/:id', async c => reply(c, await updateItem(c.env.DB, c.get('user'), Number(c.req.param('id')), await body(c))))
client.delete('/goals/:id', async c => reply(c, await removeItem(c.env.DB, c.get('user'), Number(c.req.param('id')))))

client.get('/goals/:id/detail', async c => {
  const u = c.get('user'), db = c.env.DB, id = Number(c.req.param('id'))
  const g = await one<any>(db, 'SELECT id,level,title,due,parent_id,period FROM goal_items WHERE id=? AND user_id=?', id, u.id)
  if (!g) return c.json({ ok: false, error: 'not_found' }, 404)
  const items = await all<any>(db, 'SELECT id,parent_id,title,level FROM goal_items WHERE user_id=?', u.id)
  const ids = new Set<number>([id]); let grow = true
  while (grow) { grow = false; for (const i of items) if (i.parent_id && ids.has(i.parent_id) && !ids.has(i.id)) { ids.add(i.id); grow = true } }
  const list = [...ids], ph = list.map(() => '?').join(',')
  const acts = await all<any>(db, `${ACT_SQL} WHERE a.user_id=? AND a.goal_id IN (${ph}) ORDER BY a.scheduled_at DESC LIMIT 30`, u.id, ...list)
  const parent = g.parent_id ? items.find(i => i.id === g.parent_id) : null
  return c.json({ ok: true, item: g, parent: parent ? { id: parent.id, title: parent.title, level: parent.level } : null, children: items.filter(i => i.parent_id === id), actions: acts })
})

// ---------- 好み・進め方アンケート ----------
client.get('/taste', c => c.json({ ok: true, questions: TASTE.map(t => ({ id: t.id, q: t.q, a: t.a })), answers: cleanTaste((() => { try { return JSON.parse(c.get('user').profile || '{}').taste } catch { return {} } })()) }))
client.put('/taste', async c => {
  const u = c.get('user'), b = await body(c)
  let p: any = {}; try { p = u.profile ? JSON.parse(u.profile) : {} } catch { p = {} }
  p.taste = cleanTaste(b.answers)
  await run(c.env.DB, 'UPDATE users SET profile=? WHERE id=?', JSON.stringify(p), u.id)
  return c.json({ ok: true, taste: tasteOf(JSON.stringify(p)) })
})

// ---------- 進捗の公開同意 ----------
client.put('/share', async c => {
  const u = c.get('user'), b = await body(c)
  await run(c.env.DB, 'UPDATE users SET share_goal=?, share_asked=1 WHERE id=?', b.share ? 1 : 0, u.id)
  return c.json({ ok: true, share: !!b.share })
})

// ---------- カレンダー購読 / 通知 ----------
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
const calUrl = (c: any, t: string) => { const o = publicBase(c); return { https: `${o.origin}/cal/${t}.ics`, webcal: `webcal://${o.host}/cal/${t}.ics`, temp: o.temp } }
client.get('/calendar/link', async c => {
  const u = c.get('user'); let t = u.cal_token
  if (!t) { t = newToken(); await run(c.env.DB, 'UPDATE users SET cal_token=? WHERE id=?', t, u.id) }
  const l = calUrl(c, t)
  return c.json({ ok: true, ...l, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(l.webcal)}` })
})
client.post('/calendar/link', async c => {
  const u = c.get('user'), t = newToken()
  await run(c.env.DB, 'UPDATE users SET cal_token=? WHERE id=?', t, u.id)
  const l = calUrl(c, t)
  return c.json({ ok: true, ...l, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(l.webcal)}` })
})
mountPush(client, 'client')

// ---------- ツリー ----------
client.post('/tree/suggest', async c => {
  const u = c.get('user'), b = await body(c)
  const domain = typeof b.domain === 'string' && b.domain in DOMAINS ? b.domain : 'life'
  return c.json({ ok: true, branches: suggestTree(domain, str(b.blocker, 24)).slice(0, PLANS[u.plan].branches), max: PLANS[u.plan].branches, domains: Object.entries(DOMAINS).map(([k, v]) => ({ key: k, label: v.label })) })
})
client.get('/tree/domains', c => c.json({ ok: true, domains: Object.entries(DOMAINS).map(([k, v]) => ({ key: k, label: v.label })), max: PLANS[c.get('user').plan].branches }))
client.post('/onboard', async c => {
  const u = c.get('user'), b = await body(c), db = c.env.DB
  const goal = str(b.goal, 60); if (goal.length < 2) return c.json({ ok: false, error: 'goal' }, 422)
  const br = cleanBranches(b.branches, u.plan); if (br.length < 2) return c.json({ ok: false, error: 'branches' }, 422)
  await saveTree(db, u.id, u.plan, goal, br)
  await run(db, 'UPDATE users SET onboarded=1, profile=? WHERE id=?', JSON.stringify({ domain: str(b.domain, 20), blocker: str(b.blocker, 60), taste: cleanTaste(b.taste) }), u.id)
  if (b.vision_due) await saveVision(db, { ...u, goal }, { due: b.vision_due })
  if (b.hier && typeof b.hier === 'object') await seedFromOnboarding(db, { ...u, goal, goal_due: b.vision_due || null }, { ...b.hier, vision_due: undefined })
  return c.json({ ok: true })
})
client.put('/tree', async c => {
  const u = c.get('user'), b = await body(c)
  const goal = str(b.goal, 60); if (goal.length < 2) return c.json({ ok: false, error: 'goal' }, 422)
  const br = cleanBranches(b.branches, u.plan); if (br.length < 2) return c.json({ ok: false, error: 'branches' }, 422)
  await saveTree(c.env.DB, u.id, u.plan, goal, br); return c.json({ ok: true })
})
client.get('/map', async c => {
  const u = c.get('user'), db = c.env.DB
  const nodes = await nodesWithStars(db, u.id)
  const recent = await all(db, `SELECT a.id, a.node_id, a.title, a.minutes, a.done_at,
    (SELECT text FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_text,
    (SELECT url FROM submissions s WHERE s.action_id=a.id ORDER BY s.id DESC LIMIT 1) AS sub_url,
    (SELECT comment FROM reviews r WHERE r.action_id=a.id ORDER BY r.id DESC LIMIT 1) AS comment
    FROM actions a WHERE a.user_id=? AND a.status='approved' ORDER BY a.done_at DESC LIMIT 60`, u.id)
  return c.json({ ok: true, goal: u.goal, nodes, recent, max: PLANS[u.plan].branches })
})

// ---------- アクション ----------
const ctxOf = async (db: any, uid: number, goalId: any, nodeId: any) => {
  const g = goalId ? await one<any>(db, 'SELECT title FROM goal_items WHERE id=? AND user_id=?', Number(goalId), uid) : null
  const n = nodeId ? await one<any>(db, 'SELECT title FROM nodes WHERE id=? AND user_id=?', Number(nodeId), uid) : null
  return { goal: g?.title || null, theme: n?.title || null }
}
client.post('/judge', async c => { const b = await body(c); return c.json({ ok: true, ...judge(str(b.text, 120), await ctxOf(c.env.DB, c.get('user').id, b.goal_id, b.node_id)) }) })
client.get('/hints/:nodeId', async c => {
  const n = await one<{ title: string }>(c.env.DB, 'SELECT title FROM nodes WHERE id=? AND user_id=?', Number(c.req.param('nodeId')), c.get('user').id)
  return c.json({ ok: true, hints: n ? firstActionHints(n.title) : [] })
})
client.post('/actions', async c => {
  const u = c.get('user'), b = await body(c), db = c.env.DB
  const title = str(b.title, 80), place = str(b.place, 40), minutes = Number(b.minutes), at = b.scheduled_at
  if (title.length < 4) return c.json({ ok: false, error: 'title' }, 422)
  const j = judge(title, await ctxOf(db, u.id, b.goal_id, b.node_id)); if (j.level === 'vague') return c.json({ ok: false, error: 'vague', judge: j }, 422)
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 240) return c.json({ ok: false, error: 'minutes' }, 422)
  if (!place) return c.json({ ok: false, error: 'place' }, 422)
  if (!isLocal(at) || at.slice(0, 10) < todayJ() || at.slice(0, 10) > addDays(todayJ(), 14)) return c.json({ ok: false, error: 'when' }, 422)
  if (b.node_id != null && !(await ownsNode(db, u.id, b.node_id))) return c.json({ ok: false, error: 'node' }, 422)
  let goalId: number | null = null
  if (b.goal_id != null && b.goal_id !== '') { const g = await one<any>(db, 'SELECT id FROM goal_items WHERE id=? AND user_id=?', Number(b.goal_id), u.id); if (!g) return c.json({ ok: false, error: 'goal' }, 422); goalId = g.id }
  const week = weekStartOf(at.slice(0, 10))
  const n = (await one<{ c: number }>(db, 'SELECT COUNT(*) c FROM actions WHERE user_id=? AND week_start=?', u.id, week))?.c || 0
  if (n >= 7) return c.json({ ok: false, error: 'too_many' }, 422)
  // ルールを通っても、AIが抽象的と判定したらはじいて、具体的な案を返す（AIが使えないときはルールだけ）
  if (!(await hasPass(c.env.SESSION_SECRET!, u.id, title, b.pass))) {
    const ai = await concretize(c.env, u.id, title, 'task')
    if (ai.by === 'ai' && ai.kind === 'vague' && ai.suggestions.length) return c.json({ ok: false, error: 'vague', judge: { level: 'vague', reason: ai.reason, suggestion: null, suggestions: ai.suggestions } }, 422)
  }
  const r = await run(db, 'INSERT INTO actions (user_id,node_id,week_start,title,minutes,place,scheduled_at,goal_id) VALUES (?,?,?,?,?,?,?,?)', u.id, b.node_id ?? null, week, title, minutes, place, at, goalId)
  return c.json({ ok: true, id: r.meta.last_row_id, judge: j })
})
const mine = (db: any, id: number, uid: number) => one<any>(db, 'SELECT * FROM actions WHERE id=? AND user_id=?', id, uid)
client.post('/actions/:id/resched', async c => {
  const u = c.get('user'), id = Number(c.req.param('id')), b = await body(c), db = c.env.DB
  const a = await mine(db, id, u.id); if (!a) return c.json({ ok: false, error: 'not_found' }, 404)
  if (a.status !== 'planned' && a.status !== 'returned') return c.json({ ok: false, error: 'state' }, 409)
  const today = todayJ(), now = nowLocal()
  let at: string
  if (b.mode === 'tonight') { at = `${today}T22:00`; if (at <= now) return c.json({ ok: false, error: 'late' }, 422) }
  else if (b.mode === 'tomorrow') at = `${addDays(today, 1)}T08:00`
  else if (b.mode === 'custom' && isLocal(b.at) && b.at > now && b.at.slice(0, 10) <= addDays(today, 14)) at = b.at
  else return c.json({ ok: false, error: 'when' }, 422)
  await run(db, 'UPDATE actions SET scheduled_at=?, week_start=?, resched=resched+1 WHERE id=?', at, weekStartOf(at.slice(0, 10)), id)
  return c.json({ ok: true, scheduled_at: at })
})
client.delete('/actions/:id', async c => {
  const u = c.get('user'), id = Number(c.req.param('id')), a = await mine(c.env.DB, id, u.id)
  if (!a) return c.json({ ok: false, error: 'not_found' }, 404)
  if (a.status !== 'planned') return c.json({ ok: false, error: 'state' }, 409)
  await run(c.env.DB, 'DELETE FROM actions WHERE id=?', id); return c.json({ ok: true })
})
const IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/
client.post('/actions/:id/submit', async c => {
  const u = c.get('user'), id = Number(c.req.param('id')), b = await body(c), db = c.env.DB
  if (!(await limit(db, `sub:${u.id}`, 40, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const a = await mine(db, id, u.id); if (!a) return c.json({ ok: false, error: 'not_found' }, 404)
  if (a.status !== 'planned' && a.status !== 'returned') return c.json({ ok: false, error: 'state' }, 409)
  const text = str(b.text, 600), url = str(b.url, 400), image = typeof b.image === 'string' ? b.image : ''
  if (url && !/^https?:\/\/[^\s]+$/i.test(url)) return c.json({ ok: false, error: 'url' }, 422)
  if (image && (image.length > 700_000 || !IMG.test(image))) return c.json({ ok: false, error: 'image' }, 422)
  if (!text && !url && !image) return c.json({ ok: false, error: 'empty' }, 422)
  const now = new Date().toISOString()
  await run(db, 'INSERT INTO submissions (action_id,user_id,text,url,image) VALUES (?,?,?,?,?)', id, u.id, text || null, url || null, image || null)
  await run(db, "UPDATE actions SET status='submitted', done_at=? WHERE id=?", now, id)
  // AI下書きの作成（承認はコーチ。失敗しても提出は成功。下書きなしとして記録する）
  const job = makeDraft(c.env, id).catch(() => null)
  try { c.executionCtx.waitUntil(job) } catch { await job }
  const to = u.coach_id || (await one<{ id: number }>(db, "SELECT id FROM users WHERE role='coach' ORDER BY id LIMIT 1"))?.id
  if (to) { try { await pushTo(c.env, to, { title: `${u.name}さんが行動を提出`, body: `「${a.title}」の確認をお願いします。`, url: '/coach#/queue', tag: 'sub' }) } catch { /* 通知失敗は無視 */ } }
  return c.json({ ok: true, status: 'submitted' })
})
client.get('/submissions/:id/image', async c => {
  const u = c.get('user')
  const r = await one<{ image: string }>(c.env.DB, 'SELECT s.image FROM submissions s JOIN actions a ON a.id=s.action_id WHERE s.id=? AND s.user_id=?', Number(c.req.param('id')), u.id)
  return r?.image ? c.json({ ok: true, image: r.image }) : c.json({ ok: false }, 404)
})
client.get('/calendar.ics', async c => {
  const u = c.get('user'), db = c.env.DB
  const items = await all<any>(db, "SELECT id,title,minutes,place,scheduled_at FROM actions WHERE user_id=? AND status IN ('planned','returned') AND scheduled_at>=? ORDER BY scheduled_at", u.id, `${addDays(todayJ(), -1)}T00:00`)
  return new Response(buildIcs(items, publicBase(c).origin), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="quest-week.ics"', 'Cache-Control': 'no-store' } })
})
client.get('/actions/:id/ics', async c => {
  const a = await mine(c.env.DB, Number(c.req.param('id')), c.get('user').id)
  if (!a) return c.json({ ok: false }, 404)
  return new Response(buildIcs([a], publicBase(c).origin), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="quest-action.ics"', 'Cache-Control': 'no-store' } })
})

// ---------- 週報 ----------
client.get('/notes', async c => {
  const rows = await all(c.env.DB, 'SELECT week_start, okr, keep, problem, try, next_actions, submitted_at, coach_comment FROM weekly_notes WHERE user_id=? AND submitted_at IS NOT NULL ORDER BY week_start DESC LIMIT 60', c.get('user').id)
  return c.json({ ok: true, notes: rows })
})
client.get('/notes/:week', async c => {
  const u = c.get('user'), db = c.env.DB, week = c.req.param('week')
  if (!isYmd(week) || weekStartOf(week) !== week) return c.json({ ok: false, error: 'week' }, 422)
  const saved = await one<any>(db, 'SELECT * FROM weekly_notes WHERE user_id=? AND week_start=?', u.id, week)
  const acts = await all<any>(db, `${ACT_SQL} WHERE a.user_id=? AND a.week_start=? ORDER BY a.scheduled_at`, u.id, week)
  if (saved) return c.json({ ok: true, note: saved, actions: acts, draft: false })
  const prev = await one<{ okr: string }>(db, 'SELECT okr FROM weekly_notes WHERE user_id=? AND week_start<? ORDER BY week_start DESC LIMIT 1', u.id, week)
  const nodes = await nodesWithStars(db, u.id)
  const d = draftNote({ goal: u.goal, prevOkr: prev?.okr, acts, branches: (nodes as any[]).filter(n => n.kind === 'branch') })
  return c.json({ ok: true, note: { week_start: week, ...d, submitted_at: null, coach_comment: null }, actions: acts, draft: true })
})
client.put('/notes/:week', async c => {
  const u = c.get('user'), db = c.env.DB, week = c.req.param('week'), b = await body(c)
  if (!isYmd(week) || weekStartOf(week) !== week || week > weekStartOf(todayJ())) return c.json({ ok: false, error: 'week' }, 422)
  const f = { okr: str(b.okr, 300), keep: str(b.keep, 1200), problem: str(b.problem, 1200), try: str(b.try, 1200), next_actions: str(b.next_actions, 1200) }
  const submit = b.submit === true
  if (submit && (!f.okr || !f.keep || !f.try)) return c.json({ ok: false, error: 'empty' }, 422)
  await run(db, `INSERT INTO weekly_notes (user_id,week_start,okr,keep,problem,try,next_actions,submitted_at) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id,week_start) DO UPDATE SET okr=excluded.okr, keep=excluded.keep, problem=excluded.problem, try=excluded.try, next_actions=excluded.next_actions,
    submitted_at=COALESCE(excluded.submitted_at, weekly_notes.submitted_at)`, u.id, week, f.okr, f.keep, f.problem, f.try, f.next_actions, submit ? new Date().toISOString() : null)
  return c.json({ ok: true, submitted: submit })
})

// ---------- ストリーク ----------
client.post('/rescue', async c => {
  const u = c.get('user'), db = c.env.DB
  const s = await streakOf(db, u)
  if (!s.rescue.available || !s.rescue.target) return c.json({ ok: false, error: 'unavailable' }, 409)
  await run(db, 'INSERT OR IGNORE INTO rescues (user_id,week_start) VALUES (?,?)', u.id, s.rescue.target)
  return c.json({ ok: true })
})

// ---------- みんな ----------
client.get('/together', async c => {
  const u = c.get('user'), db = c.env.DB, cur = weekStartOf(todayJ())
  const cnt = await one<{ n: number }>(db, "SELECT COUNT(*) n FROM users WHERE role='client' AND plan!='solo' AND share_goal=1 AND handle IS NOT NULL")
  const participants = cnt?.n || 0, enough = participants >= MIN_PEERS
  // 今週に行動した人の合計。誰かを特定できない数だけを公開の設定に関係なく返す（利用者が少ない間は返さない）
  const pop = await one<{ n: number }>(db, "SELECT COUNT(*) n FROM users WHERE role='client' AND plan!='solo'")
  const act = await one<{ n: number }>(db, "SELECT COUNT(DISTINCT a.user_id) n FROM actions a JOIN users x ON x.id=a.user_id WHERE a.status='approved' AND a.week_start=? AND x.role='client' AND x.plan!='solo'", cur)
  const total = (pop?.n || 0) >= MIN_PEERS ? act?.n || 0 : null
  const base = { ok: true, me: u.handle, share: u.share_goal === 1, asked: u.share_asked === 1, participants, need: MIN_PEERS, total }
  // 同意していない人、または参加者が少ない間は他の人の情報を返さない
  if (u.share_goal !== 1 || !enough) return c.json({ ...base, enough, members: [], feed: [], week: null, cheersForMe: 0 })
  const feed = await all(db, `SELECT a.id, a.minutes, a.done_at, u.handle, n.title AS node_title,
      (SELECT COUNT(*) FROM cheers c WHERE c.action_id=a.id) AS cheers,
      EXISTS(SELECT 1 FROM cheers c WHERE c.action_id=a.id AND c.from_user=?) AS cheered
    FROM actions a JOIN users u ON u.id=a.user_id LEFT JOIN nodes n ON n.id=a.node_id
    WHERE a.status='approved' AND u.role='client' AND u.plan!='solo' AND u.share_goal=1 AND u.id!=? ORDER BY a.done_at DESC LIMIT 20`, u.id, u.id)
  const w = await one<{ lit: number; people: number }>(db, `SELECT COUNT(*) lit, COUNT(DISTINCT a.user_id) people FROM actions a JOIN users u ON u.id=a.user_id WHERE a.status='approved' AND a.week_start=? AND u.plan!='solo' AND u.share_goal=1`, cur)
  const mine = await one<{ c: number }>(db, "SELECT COUNT(*) c FROM cheers ch JOIN actions a ON a.id=ch.action_id WHERE a.user_id=? AND substr(ch.created_at,1,10)>=?", u.id, addDays(todayJ(), -7))
  // 公開するのはニックネーム・抽象的な目標・今週のテーマのみ。回数や順位は出さない
  const mem = await all<any>(db, `SELECT u.id, u.handle, u.goal,
      (SELECT title FROM goal_items g WHERE g.user_id=u.id AND g.level='week' AND g.period=? ORDER BY g.pos LIMIT 1) AS week_goal
    FROM users u WHERE u.role='client' AND u.plan!='solo' AND u.share_goal=1 AND u.id!=? AND u.handle IS NOT NULL ORDER BY u.handle`, cur, u.id)
  const members = mem.map(m => ({ handle: m.handle, goal: m.goal ? String(m.goal).slice(0, 30) : null, theme: m.week_goal || null }))
  return c.json({ ...base, enough, feed, members, week: { lit: w?.lit || 0, people: w?.people || 0 }, cheersForMe: mine?.c || 0 })
})
client.post('/cheer/:id', async c => {
  const u = c.get('user'), db = c.env.DB, id = Number(c.req.param('id'))
  if (!(await limit(db, `cheer:${u.id}`, 60, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const a = await one<any>(db, "SELECT a.id FROM actions a JOIN users x ON x.id=a.user_id WHERE a.id=? AND a.status='approved' AND a.user_id!=? AND x.plan!='solo'", id, u.id)
  if (!a) return c.json({ ok: false, error: 'not_found' }, 404)
  await run(db, 'INSERT OR IGNORE INTO cheers (action_id,from_user) VALUES (?,?)', id, u.id)
  return c.json({ ok: true })
})

// ---------- 月次 ----------
client.get('/report/:month', async c => {
  const u = c.get('user'), db = c.env.DB, month = c.req.param('month')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return c.json({ ok: false, error: 'month' }, 422)
  const acts = await all<any>(db, 'SELECT status,resched,scheduled_at,minutes,place FROM actions WHERE user_id=? AND substr(scheduled_at,1,7)=?', u.id, month)
  const notes = await all<any>(db, 'SELECT keep, problem FROM weekly_notes WHERE user_id=? AND substr(week_start,1,7)=? AND submitted_at IS NOT NULL', u.id, month)
  const data = monthlyAnalysis(acts, notes)
  await run(db, 'INSERT INTO monthly_reports (user_id,month,data) VALUES (?,?,?) ON CONFLICT(user_id,month) DO UPDATE SET data=excluded.data', u.id, month, JSON.stringify(data))
  const saved = await one<{ coach_comment: string | null }>(db, 'SELECT coach_comment FROM monthly_reports WHERE user_id=? AND month=?', u.id, month)
  return c.json({ ok: true, month, data, coach_comment: saved?.coach_comment || null })
})

// ---------- 記録 ----------
client.get('/log', async c => {
  const u = c.get('user'), db = c.env.DB
  const items = await composeLog(db, u.id, { memo: false, limit: 60 })
  const n = await one<{ s: number; k: number }>(db, "SELECT (SELECT COUNT(*) FROM submissions WHERE user_id=?) s, (SELECT COUNT(*) FROM journal WHERE user_id=? AND kind='session') k", u.id, u.id)
  const fb = items.filter(i => i.kind === 'action' && i.comment).length
  return c.json({ ok: true, items, count: { submissions: n?.s || 0, sessions: n?.k || 0, feedback: fb } })
})

// ---------- チャット ----------
client.get('/chat/unread', async c => c.json({ ok: true, info: await chatInfo(c.env.DB, c.get('user')) }))
client.get('/chat', async c => {
  const u = c.get('user'), db = c.env.DB, info = await chatInfo(db, u)
  if (PLANS[u.plan].app) await runReminders(db, c.env)
  const rows = await all<any>(db, 'SELECT id, sender_role, body, auto, is_read, created_at, kind, choices, answered, answer, cid FROM messages WHERE user_id=? ORDER BY id DESC LIMIT 100', u.id)
  const msgs = rows.map(m => { const { choices, ...r } = m; if (r.kind === 'ask' && !r.answered) { try { return { ...r, choices: JSON.parse(choices || '[]').map((x: any) => ({ t: x.t, m: x.m, p: x.p })) } } catch { /* 壊れた選択肢は出さない */ } } return r })
  await run(db, "UPDATE messages SET is_read=1 WHERE user_id=? AND sender_role='coach' AND is_read=0", u.id)
  const coach = await one<{ name: string }>(db, "SELECT name FROM users WHERE role='coach' AND (id=? OR ? IS NULL) ORDER BY id LIMIT 1", u.coach_id, u.coach_id)
  return c.json({ ok: true, messages: msgs.reverse(), info: { ...info, unread: 0 }, coach: coach?.name || '', whens: askWhens().map(w => ({ k: w.k, label: w.label })) })
})
// 「次の行動を決める質問」への答え。選んだ行動を、選んだ時刻で予定に入れる（本人の端末から勝手な文言・日時は送れない）
client.post('/chat/:id/pick', async c => {
  const u = c.get('user'), db = c.env.DB, id = Number(c.req.param('id')), b = await body(c)
  const m = await one<any>(db, "SELECT * FROM messages WHERE id=? AND user_id=? AND kind='ask' AND sender_role='coach'", id, u.id)
  if (!m) return c.json({ ok: false, error: 'not_found' }, 404)
  if (m.answered) return c.json({ ok: false, error: 'done' }, 409)
  const to = u.coach_id || (await one<{ id: number }>(db, "SELECT id FROM users WHERE role='coach' ORDER BY id LIMIT 1"))?.id
  if (b.rest === true) {
    if (!(await run(db, 'UPDATE messages SET answered=1, answer=? WHERE id=? AND answered=0', 'rest', id)).meta.changes) return c.json({ ok: false, error: 'done' }, 409)
    await run(db, "INSERT INTO messages (user_id,sender_role,body,is_read) VALUES (?,'client',?,0)", u.id, '今週は少し休みます。また声をかけてください。')
    if (to) { try { await pushTo(c.env, to, { title: `${u.name}さんから返事`, body: '今週は少し休みます。', url: `/coach#/chat/${u.id}`, tag: `chat${u.id}` }) } catch { /* 無視 */ } }
    return c.json({ ok: true, rest: true })
  }
  let ch: any[] = []; try { ch = JSON.parse(m.choices || '[]') } catch { /* 空 */ }
  const pick = ch[Number(b.i)], w = askWhens().find(x => x.k === b.when)
  if (!pick || !w) return c.json({ ok: false, error: 'invalid' }, 422)
  const node = pick.node && (await ownsNode(db, u.id, pick.node)) ? pick.node : null
  const week = weekStartOf(w.at.slice(0, 10))
  if (((await one<{ c: number }>(db, 'SELECT COUNT(*) c FROM actions WHERE user_id=? AND week_start=?', u.id, week))?.c || 0) >= 7) return c.json({ ok: false, error: 'too_many' }, 422)
  // 先に「回答済み」にして、二重タップで二重に作られないようにする
  if (!(await run(db, 'UPDATE messages SET answered=1, answer=? WHERE id=? AND answered=0', String(pick.t).slice(0, 80), id)).meta.changes) return c.json({ ok: false, error: 'done' }, 409)
  const r = await run(db, 'INSERT INTO actions (user_id,node_id,week_start,title,minutes,place,scheduled_at) VALUES (?,?,?,?,?,?,?)', u.id, node, week, String(pick.t).slice(0, 80), Number(pick.m) || 15, String(pick.p || '自宅').slice(0, 40), w.at)
  await run(db, "INSERT INTO messages (user_id,sender_role,body,is_read) VALUES (?,'client',?,0)", u.id, `「${pick.t}」を ${w.label} にやります。`)
  if (to) { try { await pushTo(c.env, to, { title: `${u.name}さんが予定を決めました`, body: `「${pick.t}」を ${w.label} にやります。`, url: `/coach#/chat/${u.id}`, tag: `chat${u.id}` }) } catch { /* 無視 */ } }
  return c.json({ ok: true, id: r.meta.last_row_id, at: w.at, title: pick.t })
})
// 画面を開いている間の「新着だけ」の取得。新しいメッセージ、自分の送信が既読になった位置、未読数だけを返す（軽い）
client.get('/chat/poll', async c => {
  const u = c.get('user'), db = c.env.DB, after = Math.max(0, Math.floor(Number(c.req.query('after'))) || 0)
  const rows = await all<any>(db, 'SELECT id, sender_role, body, auto, is_read, created_at, kind, choices, answered, answer, cid FROM messages WHERE user_id=? AND id>? ORDER BY id LIMIT 100', u.id, after)
  const msgs = rows.map(m => { const { choices, ...r } = m; if (r.kind === 'ask' && !r.answered) { try { return { ...r, choices: JSON.parse(choices || '[]').map((x: any) => ({ t: x.t, m: x.m, p: x.p })) } } catch { /* 壊れた選択肢は出さない */ } } return r })
  const readUpTo = (await one<{ m: number | null }>(db, "SELECT MAX(id) m FROM messages WHERE user_id=? AND sender_role='client' AND is_read=1", u.id))?.m || 0
  if (msgs.some(m => m.sender_role === 'coach')) await run(db, "UPDATE messages SET is_read=1 WHERE user_id=? AND sender_role='coach' AND is_read=0", u.id)
  return c.json({ ok: true, messages: msgs, readUpTo })
})
client.post('/chat', async c => {
  const u = c.get('user'), db = c.env.DB, b = await body(c), text = str(b.body, 800), cid = /^[A-Za-z0-9_-]{8,40}$/.test(String(b.cid || '')) ? String(b.cid) : null
  if (!text) return c.json({ ok: false, error: 'empty' }, 422)
  // 同じ送信IDがすでに入っていれば、再送とみなして、同じ結果を返す（二重に入れない・二重に通知しない）
  if (cid) { const dup = await one<{ id: number }>(db, 'SELECT id FROM messages WHERE user_id=? AND cid=?', u.id, cid); if (dup) return c.json({ ok: true, id: dup.id, dup: true }) }
  if (!(await limit(db, `chat:${u.id}`, 60, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const r = await run(db, "INSERT INTO messages (user_id,sender_role,body,cid) VALUES (?,'client',?,?)", u.id, text, cid)
  const to = u.coach_id || (await one<{ id: number }>(db, "SELECT id FROM users WHERE role='coach' ORDER BY id LIMIT 1"))?.id
  if (to) { try { await pushTo(c.env, to, { title: `${u.name}さんからメッセージ`, body: text, url: `/coach#/chat/${u.id}`, tag: `chat${u.id}` }) } catch { /* 通知失敗は無視 */ } }
  return c.json({ ok: true, id: r.meta.last_row_id })
})

// ---------- 設定 ----------
client.post('/password', async c => {
  const u = c.get('user'), b = await body(c), db = c.env.DB
  if (!(await limit(db, `pw:${u.id}`, 5, 900))) return c.json({ ok: false, error: 'too_many' }, 429)
  const cur = typeof b.current === 'string' ? b.current : '', nw = typeof b.next === 'string' ? b.next.slice(0, 200) : ''
  if (nw.length < 8) return c.json({ ok: false, error: 'short' }, 422)
  if (!(await verifyPassword(cur, u.pass_hash))) return c.json({ ok: false, error: 'invalid' }, 401)
  await run(db, 'UPDATE users SET pass_hash=? WHERE id=?', await hashPassword(nw), u.id)
  return c.json({ ok: true, relogin: true })
})

// ---------- セッション後アンケート ----------
client.post('/survey', async c => {
  const u = c.get('user'), db = c.env.DB, b = await body(c), jid = Number(b.journal_id)
  const j = await one<any>(db, "SELECT id FROM journal WHERE id=? AND user_id=? AND kind='session'", jid, u.id)
  if (!j) return c.json({ ok: false, error: 'not_found' }, 404)
  const n = (v: any) => { const x = Math.round(Number(v)); return x >= 1 && x <= 5 ? x : null }
  const rating = n(b.rating), confidence = n(b.confidence)
  if (!rating || !confidence) return c.json({ ok: false, error: 'invalid' }, 422)
  await run(db, 'INSERT OR REPLACE INTO surveys (user_id,journal_id,rating,confidence,gain,wish) VALUES (?,?,?,?,?,?)', u.id, jid, rating, confidence, str(b.gain, 200), str(b.wish, 200))
  return c.json({ ok: true })
})

// 事前・事後・コーチから届いたアンケートへの回答
client.post('/sv/:id', async c => {
  const u = c.get('user'), r = await answerSurvey(c.env.DB, u.id, Number(c.req.param('id')), await body(c))
  return r.ok ? c.json({ ok: true }) : c.json({ ok: false, error: r.error }, r.status as any)
})

// ---------- 日程の予約 ----------
client.get('/slots', async c => {
  const u = c.get('user'), db = c.env.DB
  await runReminders(db, c.env)
  const slots = await all(db, 'SELECT id, start_at, minutes FROM slots WHERE booked_by IS NULL AND start_at>? ORDER BY start_at LIMIT 40', nowLocal())
  return c.json({ ok: true, slots, current: u.next_session_at })
})
client.post('/slots/:id/book', async c => {
  const u = c.get('user'), db = c.env.DB, id = Number(c.req.param('id'))
  const s = await one<any>(db, 'SELECT * FROM slots WHERE id=? AND booked_by IS NULL AND start_at>?', id, nowLocal())
  if (!s) return c.json({ ok: false, error: 'taken' }, 409)
  const r: any = await run(db, 'UPDATE slots SET booked_by=?, booked_at=? WHERE id=? AND booked_by IS NULL', u.id, new Date().toISOString(), id)
  if (r?.meta && r.meta.changes === 0) return c.json({ ok: false, error: 'taken' }, 409)
  await run(db, 'UPDATE slots SET booked_by=NULL, booked_at=NULL WHERE booked_by=? AND id!=? AND start_at=?', u.id, id, u.next_session_at || '')
  await run(db, 'UPDATE users SET next_session_at=? WHERE id=?', s.start_at, u.id)
  await run(db, "INSERT INTO messages (user_id,sender_role,body,auto,is_read) VALUES (?,'coach',?,1,0)", u.id, `セッションの日程を確定しました:${s.start_at.replace('T', ' ')}`)
  return c.json({ ok: true, at: s.start_at })
})

// ---------- 仲間の習慣(匿名) ----------
client.get('/league', async c => {
  const u = c.get('user'), db = c.env.DB
  return c.json({ ok: true, joined: u.league === 1, ...(await leagueOf(db, u.id)) })
})
client.put('/league', async c => {
  const u = c.get('user'), b = await body(c)
  await run(c.env.DB, 'UPDATE users SET league=? WHERE id=?', b.joined ? 1 : 0, u.id)
  return c.json({ ok: true })
})
client.post('/league/cheer', async c => {
  const u = c.get('user'), db = c.env.DB, b = await body(c), cur = weekStartOf(todayJ())
  if (!(await limit(db, `lc:${u.id}`, 40, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const t = await one<any>(db, "SELECT id FROM users WHERE handle=? AND role='client' AND league=1 AND id!=?", str(b.handle, 40), u.id)
  if (!t) return c.json({ ok: false, error: 'not_found' }, 404)
  await run(db, 'INSERT OR IGNORE INTO league_cheers (week_start,from_user,to_user) VALUES (?,?,?)', cur, u.id, t.id)
  return c.json({ ok: true })
})
