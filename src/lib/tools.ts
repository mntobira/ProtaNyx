// コーチ業務ツールの計算ロジック（すべて既存データからの算出。LLMを繋ぐ場合は bundleOf のテキストをそのまま渡せる）
import { tasteOf } from './taste'
import { pushTo } from './push'
import { all, one, run } from './db'
import { addDays, localPlus, monthOf, nowLocal, todayJ, weekStartOf } from './dates'
import { PLANS } from './plans'
import { DOMAINS, firstActionHints, monthlyAnalysis } from './ai'
import { ERR_TEXT } from './drafts'
import { composeLog } from './journal'
import { nodesWithStars, streakOf } from './stats'
import type { Plan } from '../types'

const daysBetween = (isoA: string, isoB: string) => Math.floor((new Date(isoB).getTime() - new Date(isoA).getTime()) / 86400e3)
const nowIso = () => new Date().toISOString()
const utc = (s: string) => (/Z$/.test(s) ? s : s.replace(' ', 'T') + 'Z')

/* ---------- 離脱・挫折リスク ---------- */
export type Risk = { id: number; name: string; plan: Plan; goal: string | null; score: number; level: 'high' | 'mid' | 'low'; reasons: string[]; nudge: string; signals: Record<string, number | null>; lastSeenDays: number | null }
export async function riskBoard(db: any): Promise<Risk[]> {
  const today = todayJ(), cur = weekStartOf(today), prev = addDays(cur, -7), m = monthOf(today), now = nowLocal(), t = nowIso()
  const clients = await all<any>(db, "SELECT id,name,plan,goal,last_seen_at,created_at,onboarded FROM users WHERE role='client'")
  const agg = await all<any>(db, `SELECT user_id,
      MAX(CASE WHEN status='approved' THEN done_at END) last_ok,
      SUM(CASE WHEN week_start=? AND status IN ('planned','returned') AND scheduled_at<? THEN 1 ELSE 0 END) overdue,
      SUM(CASE WHEN week_start=? AND status='approved' THEN 1 ELSE 0 END) prev_ok,
      SUM(CASE WHEN week_start=? THEN 1 ELSE 0 END) prev_total,
      SUM(CASE WHEN substr(scheduled_at,1,7)=? THEN 1 ELSE 0 END) m_total,
      SUM(CASE WHEN substr(scheduled_at,1,7)=? AND resched>0 THEN 1 ELSE 0 END) m_re,
      SUM(CASE WHEN week_start=? THEN 1 ELSE 0 END) cur_total,
      SUM(CASE WHEN week_start=? AND resched>=2 THEN 1 ELSE 0 END) re2
    FROM actions GROUP BY user_id`, cur, now, prev, prev, m, m, cur, cur)
  const A = new Map(agg.map(r => [r.user_id, r]))
  const lastMsg = new Map((await all<any>(db, 'SELECT m.user_id, m.created_at, m.sender_role FROM messages m WHERE m.id=(SELECT MAX(id) FROM messages WHERE user_id=m.user_id)')).map(r => [r.user_id, r]))
  const sv = new Map((await all<any>(db, 'SELECT s.user_id, s.confidence, s.rating FROM surveys s WHERE s.id=(SELECT MAX(id) FROM surveys WHERE user_id=s.user_id)')).map(r => [r.user_id, r]))
  const dowToday = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7
  const out: Risk[] = []
  for (const c of clients) {
    const a = A.get(c.id) || {}, plan = c.plan as Plan, useApp = PLANS[plan].app
    const reasons: string[] = [], sig: Record<string, number | null> = {}
    let score = 0
    const seenDays = c.last_seen_at ? daysBetween(c.last_seen_at, t) : daysBetween(c.created_at, t)
    const okDays = a.last_ok ? daysBetween(a.last_ok, t) : daysBetween(c.created_at, t)
    sig.seenDays = useApp ? seenDays : null; sig.okDays = useApp ? okDays : null; sig.overdue = a.overdue ?? 0
    if (useApp) {
      if (!c.onboarded && daysBetween(c.created_at, t) >= 3) { score += 15; reasons.push('目標がまだ設定されていません') }
      if (seenDays >= 7) { score += 30; reasons.push(`${seenDays}日間、ログインがありません`) } else if (seenDays >= 4) { score += 15; reasons.push(`${seenDays}日間、ログインがありません`) }
      if (c.onboarded) {
        if (okDays >= 14) { score += 30; reasons.push(`${okDays}日間、完了した行動がありません`) } else if (okDays >= 7) { score += 18; reasons.push(`${okDays}日間、完了した行動がありません`) }
        if ((a.overdue || 0) >= 2) { score += 15; reasons.push(`今週の予定が${a.overdue}件、時間を過ぎています`) } else if (a.overdue === 1) { score += 6; reasons.push('今週の予定が1件、時間を過ぎています') }
        if ((a.prev_total || 0) > 0 && (a.prev_ok || 0) === 0) { score += 20; reasons.push('先週は完了が0件でした') }
        else if (!(a.prev_total || 0) && daysBetween(c.created_at, t) > 10) { score += 12; reasons.push('先週は行動の予定がありません') }
        if ((a.m_total || 0) >= 3 && (a.m_re || 0) / a.m_total >= 0.4) { score += 12; reasons.push(`今月の日程変更率が${Math.round((a.m_re / a.m_total) * 100)}%です`) }
        if ((a.re2 || 0) >= 1) { score += 15; reasons.push(`日程を2回以上変更した予定が${a.re2}件あります`) }
        if (!(a.cur_total || 0) && dowToday >= 2) { score += 8; reasons.push('今週の予定がまだ入っていません') }
      }
    }
    const lm = lastMsg.get(c.id)
    if (lm && lm.sender_role === 'client') { const d = daysBetween(utc(lm.created_at), t); sig.unanswered = d; if (d >= 2) { score += 12; reasons.push(`相談への返信が${d}日止まっています`) } }
    const s = sv.get(c.id)
    if (s) { sig.confidence = s.confidence; if (s.confidence <= 2) { score += 20; reasons.push(`直近のアンケートで自信度が${s.confidence}/5です`) } if (s.rating <= 2) { score += 10; reasons.push(`直近のセッション満足度が${s.rating}/5です`) } }
    score = Math.min(100, score)
    const level = score >= 45 ? 'high' : score >= 22 ? 'mid' : 'low'
    const first = c.name.split(/\s+/).pop()
    const nudge = level === 'low' ? `${first}さん、今週もお疲れさまです。順調そうで何よりです。気になることがあれば、いつでもどうぞ。`
      : (okDays >= 7 && useApp) ? `${first}さん、お元気ですか？しばらく動きが止まっているようなので、連絡しました。責める気持ちは全くありません。5分でできる、いちばん小さな行動をひとつだけ一緒に決めませんか？`
      : `${first}さん、今週の調子はいかがですか？予定が重たく感じていたら、数を減らして大丈夫です。いま一番ひっかかっていることをひとことだけ教えてください。`
    out.push({ id: c.id, name: c.name, plan, goal: c.goal, score, level, reasons, nudge, signals: sig, lastSeenDays: useApp ? seenDays : null })
  }
  return out.sort((x, y) => y.score - x.score)
}

/* ---------- 承認待ち（AI下書き付き。下書きが無いときは「下書き未作成」として返す） ---------- */
export async function stackOf(db: any) {
  const rows = await all<any>(db, `SELECT a.id, a.title, a.minutes, a.place, a.scheduled_at, a.resched, a.done_at, u.id AS uid, u.name, u.plan, n.title AS node_title,
      s.id AS sub_id, s.text, s.url, (s.image IS NOT NULL) AS has_img,
      d.body AS d_body, d.decision AS d_decision, d.error AS d_error
    FROM actions a JOIN users u ON u.id=a.user_id LEFT JOIN nodes n ON n.id=a.node_id
    JOIN submissions s ON s.id=(SELECT MAX(id) FROM submissions WHERE action_id=a.id)
    LEFT JOIN ai_drafts d ON d.kind='action' AND d.ref_id=a.id
    WHERE a.status='submitted' ORDER BY a.done_at`)
  return rows.map(({ d_body, d_decision, d_error, ...a }) => ({
    ...a,
    draft: d_body ? { ok: true as const, decision: d_decision as string, comment: d_body as string } : { ok: false as const, reason: d_error ? ERR_TEXT[d_error] || '下書きを作れませんでした' : '下書きが作られていません' },
  }))
}

/* ---------- アンケート（セッション前後の自動配信・コーチが送るもの） ---------- */
export type SQ = { id: string; t: string; type: 'scale' | 'text' }
export const SURVEY_TPL: Record<'pre' | 'post', { title: string; q: SQ[] }> = {
  pre: { title: 'セッション前アンケート', q: [
    { id: 'mood', t: 'いまの調子はどうですか？', type: 'scale' },
    { id: 'done', t: '前回から、できたことは？', type: 'text' },
    { id: 'stuck', t: '困っていること・止まっていることは？', type: 'text' },
    { id: 'talk', t: '今回、話したいことは？', type: 'text' },
  ] },
  post: { title: 'セッション後アンケート', q: [
    { id: 'rating', t: '今日のセッションの満足度は？', type: 'scale' },
    { id: 'conf', t: '次の行動への自信は？', type: 'scale' },
    { id: 'gain', t: '得られたことは？', type: 'text' },
    { id: 'wish', t: '次回、扱いたいことは？', type: 'text' },
  ] },
}
const parseQ = (j: string): SQ[] => { try { const a = JSON.parse(j); return Array.isArray(a) ? a : [] } catch { return [] } }
export async function createSurvey(db: any, uid: number, kind: 'pre' | 'post' | 'ask', title: string, q: SQ[], sessionAt: string | null) {
  const r = await run(db, 'INSERT INTO sent_surveys (user_id,kind,title,questions,session_at) VALUES (?,?,?,?,?)', uid, kind, title, JSON.stringify(q), sessionAt)
  return r.meta.last_row_id as number
}
// 未回答のアンケート（事前は当日まで。事後は14日まで）
export async function pendingSurveys(db: any, uid: number) {
  const old = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 19) + 'Z'
  const rows = await all<any>(db, "SELECT id,kind,title,questions,session_at FROM sent_surveys WHERE user_id=? AND answered_at IS NULL AND ((kind='pre' AND session_at>?) OR (kind!='pre' AND created_at>?)) ORDER BY id DESC LIMIT 3", uid, localPlus(nowLocal(), -60), old)
  return rows.map(r => ({ id: r.id, kind: r.kind, title: r.title, session_at: r.session_at, questions: parseQ(r.questions) }))
}
export async function answerSurvey(db: any, uid: number, id: number, raw: any) {
  const s = await one<any>(db, 'SELECT id,questions,answered_at FROM sent_surveys WHERE id=? AND user_id=?', id, uid)
  if (!s) return { ok: false as const, status: 404, error: 'not_found' }
  if (s.answered_at) return { ok: false as const, status: 409, error: 'done' }
  const out: Record<string, string | number> = {}
  for (const q of parseQ(s.questions)) {
    const v = raw && typeof raw === 'object' ? raw[q.id] : undefined
    if (q.type === 'scale') { const x = Math.round(Number(v)); if (!(x >= 1 && x <= 5)) return { ok: false as const, status: 422, error: 'invalid' }; out[q.id] = x }
    else if (typeof v === 'string' && v.trim()) out[q.id] = v.trim().slice(0, 300)
  }
  await run(db, "UPDATE sent_surveys SET answers=?, answered_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=? AND answered_at IS NULL", JSON.stringify(out), id)
  return { ok: true as const }
}
export async function surveysOf(db: any, uid: number) {
  const rows = await all<any>(db, 'SELECT id,kind,title,questions,answers,session_at,created_at,answered_at FROM sent_surveys WHERE user_id=? ORDER BY id DESC LIMIT 20', uid)
  return rows.map(r => { const q = parseQ(r.questions), a = r.answers ? JSON.parse(r.answers) : null; return { id: r.id, kind: r.kind, title: r.title, session_at: r.session_at, created_at: r.created_at, answered_at: r.answered_at, rows: a ? q.map(x => ({ t: x.t, type: x.type, v: a[x.id] ?? null })) : null } })
}
async function latestPre(db: any, uid: number) {
  const r = await one<any>(db, "SELECT questions,answers,answered_at,session_at FROM sent_surveys WHERE user_id=? AND kind='pre' AND answered_at IS NOT NULL ORDER BY id DESC LIMIT 1", uid)
  if (!r || !r.answers) return null
  const q = parseQ(r.questions), a = JSON.parse(r.answers)
  return { byId: a as Record<string, any>, answered_at: r.answered_at as string, session_at: r.session_at as string, rows: q.map(x => ({ t: x.t, type: x.type, v: a[x.id] ?? null })) }
}

/* ---------- 次回セッションの準備シート ---------- */
export async function prepOf(db: any, id: number) {
  const cl = await one<any>(db, "SELECT * FROM users WHERE id=? AND role='client'", id)
  if (!cl) return null
  const today = todayJ(), m = monthOf(today), cur = weekStartOf(today)
  const lastSess = await one<any>(db, "SELECT id,title,body,held_at FROM journal WHERE user_id=? AND kind='session' ORDER BY held_at DESC LIMIT 1", id)
  const since = lastSess ? lastSess.held_at.slice(0, 10) : addDays(today, -28)
  const preSv = await latestPre(db, id)
  const [acts, notes, svs, nodes, streak, monthActs, monthNotes, unans, pend] = await Promise.all([
    all<any>(db, `SELECT a.title, a.status, a.resched, a.scheduled_at, n.title AS node FROM actions a LEFT JOIN nodes n ON n.id=a.node_id WHERE a.user_id=? AND substr(a.scheduled_at,1,10)>=? ORDER BY a.scheduled_at`, id, since),
    all<any>(db, 'SELECT week_start,keep,problem,try FROM weekly_notes WHERE user_id=? AND submitted_at IS NOT NULL AND week_start>=? ORDER BY week_start DESC LIMIT 4', id, addDays(since, -7)),
    all<any>(db, 'SELECT rating,confidence,gain,wish,created_at FROM surveys WHERE user_id=? ORDER BY id DESC LIMIT 3', id),
    nodesWithStars(db, id), streakOf(db, cl),
    all<any>(db, 'SELECT status,resched,scheduled_at,minutes,place FROM actions WHERE user_id=? AND substr(scheduled_at,1,7)=?', id, m),
    all<any>(db, 'SELECT keep, problem FROM weekly_notes WHERE user_id=? AND substr(week_start,1,7)=? AND submitted_at IS NOT NULL', id, m),
    one<any>(db, "SELECT body,created_at FROM messages m WHERE user_id=? AND sender_role='client' AND id>(SELECT COALESCE(MAX(id),0) FROM messages WHERE user_id=? AND sender_role='coach') ORDER BY id DESC LIMIT 1", id, id),
    all<any>(db, "SELECT a.title, a.done_at FROM actions a WHERE a.user_id=? AND a.status='submitted'", id),
  ])
  const taste = tasteOf(cl.profile), hier = await all<any>(db, "SELECT level,title,due FROM goal_items WHERE user_id=? AND ((level='month' AND period=?) OR (level='week' AND period=?) OR (level='year' AND period=?) OR level='mid') ORDER BY pos,id", id, m, cur, today.slice(0, 4))
  const done = acts.filter(a => a.status === 'approved'), missed = acts.filter(a => a.status === 'planned' || a.status === 'returned').filter(a => a.scheduled_at.slice(0, 10) <= today)
  const an = monthlyAnalysis(monthActs, monthNotes)
  const branches = nodes.filter((n: any) => n.kind === 'branch'), quiet = [...branches].sort((a: any, b: any) => a.stars - b.stars)[0] as any
  const probs = notes.map(n => (n.problem || '').split('\n')[0]).filter(Boolean)
  const tries = notes.map(n => (n.try || '').split('\n')[0]).filter(Boolean)
  const facts = [
    `前回のセッション：${lastSess ? lastSess.held_at.slice(0, 10).replace(/-/g, '/') + '「' + lastSess.title + '」' : 'まだ記録がありません'}`,
    `それ以降の行動：${acts.length}件の予定のうち、${done.length}件を完了（${acts.length ? Math.round((done.length / acts.length) * 100) : 0}%）`,
    `連続${streak.weeks}週・今月の完了${monthActs.filter(a => a.status === 'approved').length}件`,
  ]
  if (svs[0]) facts.push(`直近アンケート：満足度${svs[0].rating}/5・自信度${svs[0].confidence}/5`)
  if (pend.length) facts.push(`承認待ち${pend.length}件（先にフィードバックを返しておく）`)
  const hm = hier.find(x => x.level === 'month'), hw = hier.find(x => x.level === 'week')
  if (hm) facts.push(`今月の姿：${hm.title}`)
  if (hw) facts.push(`今週の目標：${hw.title}`)
  if (taste.answered) facts.push(`進め方の希望：${taste.rows.slice(0, 3).map(r => r.pick).join('・')} ほか（初回アンケート）`)
  const pa = preSv ? preSv.byId : null, mood = pa && Number(pa.mood) ? Number(pa.mood) : 0
  if (pa) facts.push(`事前アンケート（${(preSv!.answered_at || '').slice(5, 10).replace('-', '/')}）：調子${mood || '-'}/5${pa.talk ? '・話したいこと「' + String(pa.talk).slice(0, 30) + '」' : ''}`)
  const agenda: { t: string; note: string }[] = [
    { t: '1. チェックイン（3分）', note: mood && mood <= 2 ? `事前アンケートの調子は${mood}/5。最初に今の気持ちをゆっくり聞く` : svs[0] && svs[0].confidence <= 3 ? '自信度が低めです。最初に今の気持ちを聞く' : '今の調子をひとことで' },
    { t: '2. 前回からの行動をふり返る（10分）', note: done.length ? `できたこと：${done.slice(-3).map(d => d.title).join(' / ')}` : '完了した行動がまだありません。「できなかった理由」より「できそうな最小」を探す' },
  ]
  if (missed.length) agenda.push({ t: '3. 止まった行動を扱う（10分）', note: `止まっている：${missed.slice(0, 3).map(d => d.title).join(' / ')}` })
  else agenda.push({ t: '3. うまくいった要因を言語化する（10分）', note: an.principles.filter((p: any) => p.kind === 'go').map((p: any) => p.text)[0] || 'うまくいった時間帯・場所を確認する' })
  if (pa && pa.talk) agenda.splice(1, 0, { t: '本人が話したいこと（10分）', note: `事前アンケート：「${String(pa.talk).slice(0, 80)}」。先に扱う` })
  agenda.push({ t: '4. 次の1か月の方向を決める（15分）', note: quiet ? `${quiet.title}はまだ動きが少ない分野です（${quiet.stars}件）。扱うかどうか、確認する` : '目標との距離を確認する' })
  if (taste.rows.length) { const co = taste.rows.find(r => r.id === 'coach'), st = taste.rows.find(r => r.id === 'stuck'); agenda[0].note += co ? `（希望：${co.pick}。${co.note}）` : ''; if (st && missed.length) agenda[2].note += `（本人の傾向：${st.pick}。${st.note}）` }
  agenda.push({ t: '5. 次の行動を決める（7分）', note: tries[0] ? `本人の「Try」：${tries[0]}` : '1週間で動かせる、いちばん小さな行動を2つ' })
  agenda.forEach((a, i) => { a.t = `${i + 1}. ` + a.t.replace(/^\d+\.\s*/, '') })
  const questions = [
    pa && pa.stuck ? `事前アンケートに「${String(pa.stuck).slice(0, 40)}」とありました。いま一番、何が引っかかっていますか？` : probs[0] ? `「${probs[0].slice(0, 40)}」と書かれていました。そのとき、何が一番引っかかっていましたか？` : '今週、一番うれしかった出来事は何ですか？',
    an.principles.find((p: any) => p.kind === 'stop') ? `${(an.principles.find((p: any) => p.kind === 'stop') as any).text} これは自分の感覚と合っていますか？` : 'いま、予定を入れるときに無理をしているところはありますか？',
    svs[0] && svs[0].wish ? `アンケートに「${svs[0].wish.slice(0, 40)}」とありました。それを今日扱うなら、どこから始めたいですか？` : '今日の時間が終わったとき、何が決まっていたら「よかった」と言えますか？',
  ]
  return { client: { id, name: cl.name, plan: cl.plan, goal: cl.goal }, taste, hier, facts, agenda, questions, done: done.slice(-6).map(d => d.title), missed: missed.slice(0, 6).map(d => d.title), problems: probs.slice(0, 3), tries: tries.slice(0, 3), pending: pend.length, unanswered: unans ? unans.body : null, preSurvey: preSv ? { at: preSv.answered_at, session_at: preSv.session_at, rows: preSv.rows } : null, lastSession: lastSess ? { title: lastSess.title, held_at: lastSess.held_at, body: lastSess.body } : null }
}
export function prepText(p: any) {
  const L = [`【セッション準備：${p.client.name}さん】`, p.client.goal ? `目標：${p.client.goal}` : '', '', '■ 現状', ...p.facts.map((f: string) => '・' + f), '', '■ 進行案', ...p.agenda.map((a: any) => `${a.t}\n　${a.note}`), '', '■ 聞いてみたい問い', ...p.questions.map((q: string) => '・' + q)]
  if (p.taste && p.taste.rows.length) L.push('', '■ 本人の好み・進め方（初回アンケート）', ...p.taste.rows.map((r: any) => `・${r.q} ${r.pick} → ${r.note}`))
  if (p.unanswered) L.push('', '■ 未返信の相談', '・' + p.unanswered)
  return L.filter((x, i) => x !== '' || L[i - 1] !== '').join('\n')
}

/* ---------- AIに渡す一括データ（PDCAノート・アンケート・ログ・チャット・行動） ---------- */
export async function bundleOf(db: any, id: number) {
  const cl = await one<any>(db, "SELECT * FROM users WHERE id=? AND role='client'", id)
  if (!cl) return null
  const m = monthOf(todayJ())
  const [nodes, notes, svs, sess, acts, chat, streak, mActs, mNotes] = await Promise.all([
    nodesWithStars(db, id),
    all<any>(db, 'SELECT week_start,okr,keep,problem,try,next_actions,coach_comment FROM weekly_notes WHERE user_id=? AND submitted_at IS NOT NULL ORDER BY week_start DESC LIMIT 12', id),
    all<any>(db, 'SELECT rating,confidence,gain,wish,created_at FROM surveys WHERE user_id=? ORDER BY id DESC LIMIT 10', id),
    all<any>(db, "SELECT kind,title,body,held_at FROM journal WHERE user_id=? ORDER BY held_at DESC LIMIT 10", id),
    all<any>(db, `SELECT a.title,a.status,a.resched,a.scheduled_at,a.minutes,n.title AS node FROM actions a LEFT JOIN nodes n ON n.id=a.node_id WHERE a.user_id=? ORDER BY a.scheduled_at DESC LIMIT 40`, id),
    all<any>(db, 'SELECT sender_role,body,created_at FROM messages WHERE user_id=? AND auto=0 ORDER BY id DESC LIMIT 30', id),
    streakOf(db, cl),
    all<any>(db, 'SELECT status,resched,scheduled_at,minutes,place FROM actions WHERE user_id=? AND substr(scheduled_at,1,7)=?', id, m),
    all<any>(db, 'SELECT keep, problem FROM weekly_notes WHERE user_id=? AND substr(week_start,1,7)=? AND submitted_at IS NOT NULL', id, m),
  ])
  const an = monthlyAnalysis(mActs, mNotes), g = nodes.find((n: any) => n.kind === 'goal') as any
  const D = (s: string) => s.slice(0, 10).replace(/-/g, '/')
  const L: string[] = []
  L.push('# 基本情報', `名前：${cl.name}`, `プラン：${PLANS[cl.plan as Plan].label}`, `目標：${cl.goal || '未設定'}`, `累計の完了行動：${g ? g.stars : 0}件 / 連続${streak.weeks}週`, '')
  L.push('# 目標の構造（分野ごとの完了数）', ...nodes.filter((n: any) => n.kind === 'branch').map((n: any) => `- ${n.title}：${n.stars}件`), '')
  L.push('# 今月の行動データ', `完了率${an.stats.rate}%（${an.stats.approved}/${an.stats.total}）・日程変更率${an.stats.reschedRate}%`, ...an.principles.map((p: any) => `- [${p.kind === 'go' ? '強み' : '注意'}] ${p.text}`), '')
  L.push('# 週次PDCAノート（新しい順）')
  if (!notes.length) L.push('（提出なし）')
  for (const n of notes) L.push(`## ${D(n.week_start)}の週`, `目標：${n.okr || ''}`, `Keep：${n.keep || ''}`, `Problem：${n.problem || ''}`, `Try：${n.try || ''}`, n.coach_comment ? `コーチのコメント：${n.coach_comment}` : '', '')
  L.push('# セッション後アンケート（新しい順）')
  if (!svs.length) L.push('（回答なし）')
  for (const s of svs) L.push(`- ${D(utc(s.created_at))}　満足度${s.rating}/5・自信度${s.confidence}/5｜得たこと：${s.gain || '-'}｜次に扱いたいこと：${s.wish || '-'}`)
  L.push('', '# セッション記録・メモ')
  if (!sess.length) L.push('（記録なし）')
  for (const j of sess) L.push(`## ${D(j.held_at)} ${j.title}（${j.kind === 'memo' ? 'コーチ非公開メモ' : 'セッション'}）`, j.body, '')
  L.push('# 直近の行動（新しい順）', ...acts.map(a => `- ${a.scheduled_at.slice(5, 10).replace('-', '/')} ${a.node ? '[' + a.node + '] ' : ''}${a.title}（${({ approved: '完了', submitted: '確認待ち', planned: '未実施', returned: '差し戻し' } as any)[a.status]}${a.resched ? '・日程変更' + a.resched : ''}）`), '')
  L.push('# チャットの要点（新しい順）', ...chat.map(c => `- ${c.sender_role === 'coach' ? 'コーチ' : '本人'}：${c.body.slice(0, 120)}`))
  const data = L.filter((x, i) => !(x === '' && L[i - 1] === '')).join('\n')
  const prompt = `あなたは経験豊富なコーチングのスーパーバイザーです。以下は1人のクライアントに関する記録です。\n次の4点を日本語で簡潔に出力してください。\n1. 行動と感情の傾向（根拠となる記述を引用して）\n2. 本人がまだ言葉にしていない課題や、思い込みの仮説（3つまで）\n3. 次回セッションで聞くとよい問い（3つ）\n4. 本人に送る、あたたかく具体的なフィードバック文案（200字程度）\n※推測は推測と明記し、医療・診断に踏み込まないこと。\n\n--- 記録ここから ---\n`
  // ルールベースの所見（LLM未接続でもその場で見られる）
  const insights: { kind: 'good' | 'watch' | 'info'; text: string }[] = []
  for (const p of an.principles.slice(0, 4)) insights.push({ kind: p.kind === 'go' ? 'good' : 'watch', text: p.text })
  if (svs.length >= 2) { const d = svs[0].confidence - svs[svs.length - 1].confidence; insights.push({ kind: d >= 0 ? 'good' : 'watch', text: `自信度は${svs[svs.length - 1].confidence}→${svs[0].confidence}（直近${svs.length}回）。${d > 0 ? '上向いています。' : d < 0 ? '下がっています。次回、最初に聞きたい点です。' : '横ばいです。'}` }) }
  const wc = new Map<string, number>()
  for (const n of notes) for (const w of (n.problem || '').match(/[\u30A0-\u30FF]{3,}|[\u4E00-\u9FFF]{2,4}/g) || []) if (!['今週', '来週', 'こと', 'できた', '予定', '行動'].includes(w)) wc.set(w, (wc.get(w) || 0) + 1)
  const rep = [...wc.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3)
  if (rep.length) insights.push({ kind: 'watch', text: `Problemに繰り返し出る言葉：${rep.map(([w, n]) => `「${w}」×${n}`).join('、')}` })
  const quiet = nodes.filter((n: any) => n.kind === 'branch').sort((a: any, b: any) => a.stars - b.stars)[0] as any
  if (quiet && quiet.stars === 0) insights.push({ kind: 'info', text: `「${quiet.title}」はまだ1件も動いていません。扱うか、外すか、決めどきです。` })
  if (!insights.length) insights.push({ kind: 'info', text: '記録がまだ少ないため、所見は出せません。ノートとアンケートが貯まると精度が上がります。' })
  return { name: cl.name, chars: data.length, data, prompt, text: prompt + data + '\n--- 記録ここまで ---', insights, counts: { notes: notes.length, surveys: svs.length, sessions: sess.length, actions: acts.length, chat: chat.length } }
}

/* ---------- マインドマップ（思考可視化シート） ---------- */
export async function mindmapOf(db: any, id: number) {
  const cl = await one<any>(db, "SELECT * FROM users WHERE id=? AND role='client'", id)
  if (!cl) return null
  const [nodes, acts, notes, svs] = await Promise.all([
    nodesWithStars(db, id),
    all<any>(db, `SELECT a.title, a.status, a.node_id FROM actions a WHERE a.user_id=? ORDER BY a.scheduled_at DESC LIMIT 60`, id),
    all<any>(db, 'SELECT keep,problem,try FROM weekly_notes WHERE user_id=? AND submitted_at IS NOT NULL ORDER BY week_start DESC LIMIT 3', id),
    all<any>(db, 'SELECT gain,wish FROM surveys WHERE user_id=? ORDER BY id DESC LIMIT 2', id),
  ])
  const short = (s: string, n = 16) => (s.length > n ? s.slice(0, n) + '…' : s)
  const lines = (arr: (string | null)[]) => arr.flatMap(x => (x || '').split('\n')).map(x => x.replace(/^[・\-\s]+/, '').trim()).filter(Boolean)
  const groups: any[] = nodes.filter((n: any) => n.kind === 'branch').map((n: any) => ({ id: n.id, label: n.title, kind: 'theme', stars: n.stars, items: [...new Map(acts.filter(a => a.node_id === n.id).map(a => [a.title, a])).values()].slice(0, 4).map(a => ({ t: short(a.title), s: a.status })) }))
  const keep = lines(notes.map(n => n.keep)).slice(0, 3), prob = lines(notes.map(n => n.problem)).slice(0, 3), tr = lines(notes.map(n => n.try)).slice(0, 3)
  if (keep.length) groups.push({ label: 'うまくいったこと', kind: 'keep', items: keep.map(t => ({ t: short(t, 20), s: 'approved' })) })
  if (prob.length) groups.push({ label: '詰まっていること', kind: 'problem', items: prob.map(t => ({ t: short(t, 20), s: 'returned' })) })
  if (tr.length) groups.push({ label: 'これから試すこと', kind: 'try', items: tr.map(t => ({ t: short(t, 20), s: 'planned' })) })
  const wish = lines(svs.map(s => s.wish)).slice(0, 2)
  if (wish.length) groups.push({ label: '本人が扱いたいこと', kind: 'wish', items: wish.map(t => ({ t: short(t, 20), s: 'planned' })) })
  const center = cl.goal || '目標未設定'
  const md = [`# ${center}`, ...groups.flatMap(g => [`## ${g.label}${g.stars != null ? `（${g.stars}件）` : ''}`, ...g.items.map((i: any) => `- ${i.t}`)])].join('\n')
  return { name: cl.name, center, groups, markdown: md }
}

/* ---------- カルテ ---------- */
export async function karteOf(db: any, id: number) {
  const cl = await one<any>(db, "SELECT * FROM users WHERE id=? AND role='client'", id)
  if (!cl) return null
  const m = monthOf(todayJ())
  const [k, risk, sv, pay, streak, nodes, lastSess, stat] = await Promise.all([
    one<any>(db, 'SELECT view,concern,next_step,tags,updated_at FROM kartes WHERE user_id=?', id),
    riskBoard(db).then(r => r.find(x => x.id === id) || null),
    all<any>(db, 'SELECT rating,confidence,created_at FROM surveys WHERE user_id=? ORDER BY id DESC LIMIT 6', id),
    one<any>(db, 'SELECT amount,due,status,paid_at FROM payments WHERE user_id=? AND month=?', id, m),
    streakOf(db, cl), nodesWithStars(db, id),
    one<any>(db, "SELECT title,held_at FROM journal WHERE user_id=? AND kind='session' ORDER BY held_at DESC LIMIT 1", id),
    one<any>(db, `SELECT COUNT(*) total, SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) ok FROM actions WHERE user_id=? AND substr(scheduled_at,1,7)=?`, id, m),
  ])
  const g = nodes.find((n: any) => n.kind === 'goal') as any
  return {
    client: { id, name: cl.name, email: cl.email, plan: cl.plan, planLabel: PLANS[cl.plan as Plan].label, goal: cl.goal, profile: cl.profile ? JSON.parse(cl.profile) : null, taste: tasteOf(cl.profile), domainLabel: (() => { try { return DOMAINS[JSON.parse(cl.profile || '{}').domain]?.label || null } catch { return null } })(), since: cl.created_at.slice(0, 10), next_session_at: cl.next_session_at },
    manual: { view: k?.view || '', concern: k?.concern || '', next_step: k?.next_step || '', tags: k?.tags ? JSON.parse(k.tags) : [], updated_at: k?.updated_at || null },
    auto: {
      risk, total: g ? g.stars : 0, streak: streak.weeks, month: { total: stat?.total || 0, ok: stat?.ok || 0 }, survey: sv, lastSession: lastSess, pay,
      themes: nodes.filter((n: any) => n.kind === 'branch').map((n: any) => ({ title: n.title, stars: n.stars })),
    },
  }
}

/* ---------- 集金 ---------- */
export const getSetting = async (db: any, k: string, d = '') => (await one<{ v: string }>(db, 'SELECT v FROM settings WHERE k=?', k))?.v ?? d
export const setSetting = (db: any, k: string, v: string) => run(db, 'INSERT INTO settings (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v)
export async function ensurePayments(db: any, month: string) {
  const day = Math.min(28, Math.max(1, Number(await getSetting(db, 'pay_day', '25')) || 25)), due = `${month}-${String(day).padStart(2, '0')}`
  const cl = await all<any>(db, "SELECT u.id, u.plan FROM users u WHERE u.role='client' AND substr(u.created_at,1,7)<=? AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.user_id=u.id AND p.month=?)", month, month)
  for (const c of cl) await run(db, 'INSERT OR IGNORE INTO payments (user_id,month,amount,due) VALUES (?,?,?,?)', c.id, month, PLANS[c.plan as Plan].price, due)
}

/* ---------- 自動通知（リクエスト時に遅延実行。cronは使わない）----------
   セッション前日・1時間前、行動の30分前、週報の提出期限（日曜）をチャットに自動投稿し、可能ならプッシュも送る。 */
const WD = ['月', '火', '水', '木', '金', '土', '日']
const dayLabel = (d: string) => (d === todayJ() ? '今日' : d === addDays(todayJ(), 1) ? '明日' : `${+d.slice(5, 7)}/${+d.slice(8)}(${WD[(new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7]})`)
export const note = async (db: any, env: any, uid: number, key: string, text: string, extra?: { kind: string; choices: unknown }) => {
  const r = await run(db, 'INSERT OR IGNORE INTO notices (user_id,k) VALUES (?,?)', uid, key)
  if (!r.meta.changes) return 0
  if (extra) await run(db, "INSERT INTO messages (user_id,sender_role,body,auto,is_read,kind,choices) VALUES (?,'coach',?,1,0,?,?)", uid, text, extra.kind, JSON.stringify(extra.choices))
  else await run(db, "INSERT INTO messages (user_id,sender_role,body,auto,is_read) VALUES (?,'coach',?,1,0)", uid, text)
  if (env) { try { await pushTo(env, uid, { title: /【アンケート】/.test(text) ? 'アンケートが届きました' : /次の一歩|最初の一歩/.test(text) ? '次の一歩を決めましょう' : 'ProtaNyx からのお知らせ', body: text.replace(/^【[^】]*】/, ''), url: '/#/chat', tag: 'n' }) } catch { /* 通知失敗は無視 */ } }
  return 1
}
// 「次の行動を決める質問」。候補は本人のテーマから作る（最大3つ）。押すと、その行動が予定に入る
export const ASK_REST = 'rest'
export async function askChoices(db: any, uid: number) {
  const nodes = await all<any>(db, "SELECT id,title,kind FROM nodes WHERE user_id=? ORDER BY CASE kind WHEN 'branch' THEN 0 ELSE 1 END, pos, id LIMIT 12", uid)
  const recent = new Set((await all<any>(db, 'SELECT title FROM actions WHERE user_id=? ORDER BY id DESC LIMIT 20', uid)).map(a => a.title))
  const wk = Math.floor(Date.parse(todayJ()) / (7 * 86400_000)), out: { t: string; m: number; p: string; node: number | null }[] = []
  // 週ごとに、取り上げるテーマをずらす
  const order = nodes.map((_, i) => nodes[(i + wk) % nodes.length])
  for (const nd of order) {
    if (out.length >= 3) break
    const hints = firstActionHints(nd.title).filter(t => !recent.has(t) && t.length <= 60)
    if (hints.length) out.push({ t: hints[(wk + out.length) % hints.length], m: 15, p: '自宅', node: nd.id })
  }
  if (!out.length) out.push({ t: '今週やりたいことを3行メモに書く', m: 10, p: '自宅', node: null })
  return out
}
// 「いつやるか」の選択肢（日本時間）。サーバーで作り直して照合するので、画面から勝手な日時は送れない
export function askWhens() {
  const now = nowLocal(), today = todayJ(), out: { k: string; label: string; at: string }[] = []
  if (now.slice(11, 16) < '18:30') out.push({ k: 'eve', label: '今夜 20:00', at: `${today}T20:00` })
  const tm = addDays(today, 1)
  out.push({ k: 'am', label: '明日の朝 8:00', at: `${tm}T08:00` }, { k: 'pm', label: '明日の夜 20:00', at: `${tm}T20:00` })
  const dowN = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7 // 月=0
  const sat = addDays(today, dowN <= 5 ? 5 - dowN : 6), satAt = `${sat}T10:00`
  if (sat > tm && satAt > now) out.push({ k: 'sat', label: `週末 ${dayLabel(sat)} 10:00`, at: satAt })
  return out.slice(0, 4)
}
export async function askNext(db: any, env: any, uid: number, key: string) {
  const choices = await askChoices(db, uid)
  return note(db, env, uid, key, '今週の最初の一歩を、ここで決めましょう。どれならできそうですか？ 押すだけで予定に入ります。', { kind: 'ask', choices })
}
export async function runReminders(db: any, env?: any) {
  const now = nowLocal(), today = todayJ(); let n = 0
  // セッション：前日（26時間以内）と1時間前
  const ses = await all<any>(db, "SELECT id,next_session_at,meet_url FROM users WHERE role='client' AND next_session_at IS NOT NULL AND next_session_at>? AND next_session_at<=?", now, localPlus(now, 26 * 60))
  for (const u of ses) {
    const at: string = u.next_session_at, link = u.meet_url ? `接続URL：${u.meet_url}` : '接続URLはホーム画面に表示されます。'
    if (at <= localPlus(now, 65)) n += await note(db, env, u.id, `ses1h:${at}`, `【通知】${at.slice(11, 16)} からセッションです（約1時間後）。${link}`)
    else n += await note(db, env, u.id, `ses1d:${at}`, `【通知】${dayLabel(at.slice(0, 10))} ${at.slice(11, 16)} からセッションです。事前に相談したいことを1つ決めておいてください。${link}`)
  }
  // アンケート：セッションの3日前に事前、終了後に事後を自動で配信する
  const pre = await all<any>(db, "SELECT u.id,u.next_session_at FROM users u WHERE u.role='client' AND u.next_session_at>? AND u.next_session_at<=?", now, localPlus(now, 72 * 60))
  for (const u of pre) if (await note(db, env, u.id, `pre:${u.next_session_at}`, '【アンケート】次のセッションの事前アンケート（約1分）が届きました。ホームから答えると、当日の時間を有効に使えます。')) { n++; await createSurvey(db, u.id, 'pre', SURVEY_TPL.pre.title, SURVEY_TPL.pre.q, u.next_session_at) }
  const post = await all<any>(db, "SELECT u.id,u.next_session_at FROM users u WHERE u.role='client' AND u.next_session_at<=? AND u.next_session_at>?", localPlus(now, -60), localPlus(now, -48 * 60))
  for (const u of post) if (await note(db, env, u.id, `post:${u.next_session_at}`, '【アンケート】今日のセッションのふり返りアンケート（約1分）が届きました。ホームから答えてください。')) { n++; await createSurvey(db, u.id, 'post', SURVEY_TPL.post.title, SURVEY_TPL.post.q, u.next_session_at) }
  // 次の行動を決める質問：これからの予定が1件もない人に、週に1回、チャットで選択肢つきで聞く
  const upc = await all<any>(db, "SELECT u.id FROM users u WHERE u.role='client' AND u.onboarded=1 AND u.plan!='solo' AND u.contract_status IS NOT 'paused' AND EXISTS (SELECT 1 FROM nodes n WHERE n.user_id=u.id) AND NOT EXISTS (SELECT 1 FROM actions a WHERE a.user_id=u.id AND a.status IN ('planned','returned','submitted') AND a.scheduled_at>?) AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.user_id=u.id AND m.kind='ask' AND m.answered=0 AND m.created_at>?)", now, new Date(Date.now() - 3 * 86400_000).toISOString())
  for (const u of upc) n += await askNext(db, env, u.id, `nq:${weekStartOf(today)}`)
  // 行動：30分前
  const acts = await all<any>(db, "SELECT a.id,a.user_id,a.title,a.scheduled_at FROM actions a JOIN users u ON u.id=a.user_id WHERE a.status IN ('planned','returned') AND a.scheduled_at>? AND a.scheduled_at<=? AND u.role='client'", now, localPlus(now, 35))
  for (const a of acts) n += await note(db, env, a.user_id, `act:${a.id}:${a.scheduled_at}`, `【通知】${a.scheduled_at.slice(11, 16)} から「${a.title}」の予定です（約30分後）。`)
  // 週報：日曜の提出期限
  if (new Date(today + 'T00:00:00Z').getUTCDay() === 0) {
    const wk = weekStartOf(today)
    const us = await all<any>(db, "SELECT id FROM users WHERE role='client' AND onboarded=1 AND plan!='solo' AND NOT EXISTS (SELECT 1 FROM weekly_notes w WHERE w.user_id=users.id AND w.week_start=? AND w.submitted_at IS NOT NULL)", wk)
    for (const u of us) n += await note(db, env, u.id, `note:${wk}`, '【通知】今日は今週のふり返りノートの提出期限です。「ノート」から、書いて提出してください。')
  }
  return n
}
// コーチのコメントが届いたとき
export async function notifyComment(db: any, env: any, uid: number, title: string, decision: string) {
  if (env) { try { await pushTo(env, uid, { title: decision === 'approved' ? '行動が承認されました' : '行動が差し戻されました', body: `「${title.length > 30 ? title.slice(0, 30) + '…' : title}」にコーチから連絡が届きました。`, url: '/', tag: 'review' }) } catch { /* 無視 */ } }
  await run(db, "INSERT INTO messages (user_id,sender_role,body,auto,is_read) VALUES (?,'coach',?,1,0)", uid, `【通知】「${title.length > 30 ? title.slice(0, 30) + '…' : title}」にコーチから${decision === 'approved' ? '承認' : '差し戻し'}の連絡が届きました。ホームで確認できます。`)
}

/* ---------- コーチ自身の品質カルテ ---------- */
export const KPT_AXES = [['listen', '傾聴'], ['ask', '問いの質'], ['clear', '整理・言語化'], ['commit', '行動への落とし込み'], ['safe', '場の安心感']] as const
const HINT: Record<string, string> = {
  listen: '次回は相手が話し終えてから3秒待つ。要約を返してから質問する。',
  ask: '「なぜ」より「どんなとき」「何があれば」で聞く。1回の問いは1つに絞る。',
  clear: '終了5分前に決まったことを3行で声に出して確認する。',
  commit: '最後の行動は「いつ・どこで・何分」まで決めてもらう。',
  safe: '冒頭にうまくいっていることを1つ聞く。沈黙を急いで埋めない。',
}
export async function qualityOf(db: any) {
  const t90 = addDays(todayJ(), -90) + 'T00:00', t180 = addDays(todayJ(), -180) + 'T00:00', t30 = addDays(todayJ(), -30) + 'T00:00'
  const kpts = await all<any>(db, 'SELECT k.*, u.name FROM coach_kpt k LEFT JOIN users u ON u.id=k.user_id ORDER BY k.held_at DESC LIMIT 60')
  const avg = (list: any[]) => Object.fromEntries(KPT_AXES.map(([k]) => { const v = list.map(x => JSON.parse(x.scores)[k]).filter(Number.isFinite); return [k, v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : null] }))
  const now = kpts.filter(k => k.held_at >= t90), before = kpts.filter(k => k.held_at < t90 && k.held_at >= t180)
  const cur = avg(now), prev = avg(before)
  const svAll = await all<any>(db, "SELECT rating,confidence,created_at FROM surveys WHERE created_at>=? ORDER BY id DESC", new Date(Date.now() - 90 * 86400e3).toISOString())
  const mean = (a: number[]) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null)
  const msgs = await all<any>(db, 'SELECT user_id,sender_role,created_at FROM messages WHERE auto=0 AND created_at>=? ORDER BY user_id,id', new Date(Date.now() - 60 * 86400e3).toISOString())
  const waits: number[] = []; const pend = new Map<number, string>()
  for (const x of msgs) { if (x.sender_role === 'client') { if (!pend.has(x.user_id)) pend.set(x.user_id, x.created_at) } else if (pend.has(x.user_id)) { waits.push((new Date(utc(x.created_at)).getTime() - new Date(utc(pend.get(x.user_id)!)).getTime()) / 3600e3); pend.delete(x.user_id) } }
  waits.sort((a, b) => a - b)
  const rv = await all<any>(db, "SELECT r.created_at rc, a.done_at FROM reviews r JOIN actions a ON a.id=r.action_id WHERE r.auto=0 AND a.done_at IS NOT NULL AND r.created_at>=?", new Date(Date.now() - 60 * 86400e3).toISOString())
  const rt = rv.map(x => (new Date(utc(x.rc)).getTime() - new Date(x.done_at).getTime()) / 3600e3).filter(h => h >= 0 && h < 24 * 14)
  const sessions30 = (await one<{ c: number }>(db, "SELECT COUNT(*) c FROM journal WHERE kind='session' AND held_at>=?", t30))?.c || 0
  const filled = Object.entries(cur).filter(([, v]) => v != null) as [string, number][]
  const weak = filled.sort((a, b) => a[1] - b[1])[0]
  const probWords = new Map<string, number>()
  for (const k of kpts) for (const w of (k.problem || '').match(/[\u30A0-\u30FF]{3,}|[\u4E00-\u9FFF]{2,4}/g) || []) probWords.set(w, (probWords.get(w) || 0) + 1)
  return {
    axes: KPT_AXES.map(([k, l]) => ({ key: k, label: l, cur: cur[k], prev: prev[k] })),
    count: now.length, sessions30,
    client: { rating: mean(svAll.map(s => s.rating)), confidence: mean(svAll.map(s => s.confidence)), n: svAll.length },
    reply: { medianHours: waits.length ? +waits[Math.floor(waits.length / 2)].toFixed(1) : null, n: waits.length },
    review: { avgHours: rt.length ? +(rt.reduce((a, b) => a + b, 0) / rt.length).toFixed(1) : null, n: rt.length },
    focus: weak ? { key: weak[0], label: (KPT_AXES.find(a => a[0] === weak[0]) as any)[1], score: weak[1], hint: HINT[weak[0]] } : null,
    words: [...probWords.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w, n]) => ({ w, n })),
    items: kpts.slice(0, 20).map(k => ({ id: k.id, held_at: k.held_at, name: k.name, keep: k.keep, problem: k.problem, try: k.try, scores: JSON.parse(k.scores) })),
  }
}

/* ---------- サイレントリーグ（習慣化ボード。全員分が見えるのはコーチだけ。お客様には本人の分だけ返す） ---------- */
export async function leagueOf(db: any, viewer?: number) {
  const cur = weekStartOf(todayJ())
  const members = await all<any>(db, `SELECT id, name AS handle FROM users WHERE role='client' AND plan!='solo' AND league=1${viewer ? ' AND id=' + Number(viewer) : ''}`)
  const wk = await all<any>(db, "SELECT user_id u, week_start w, COUNT(*) n FROM actions WHERE status='approved' AND week_start>=? GROUP BY user_id, week_start", addDays(cur, -7 * 11))
  const by = new Map<number, Map<string, number>>()
  for (const r of wk) { if (!by.has(r.u)) by.set(r.u, new Map()); by.get(r.u)!.set(r.w, r.n) }
  const cheers = new Map((await all<any>(db, 'SELECT to_user u, COUNT(*) n FROM league_cheers WHERE week_start=? GROUP BY to_user', cur)).map(r => [r.u, r.n]))
  const mine = new Set(viewer ? (await all<any>(db, 'SELECT to_user u FROM league_cheers WHERE week_start=? AND from_user=?', cur, viewer)).map(r => r.u) : [])
  const rows = members.map(m => {
    const w = by.get(m.id) || new Map<string, number>(); let streak = 0, wk0 = w.has(cur) ? cur : addDays(cur, -7)
    while (w.has(wk0) && streak < 12) { streak++; wk0 = addDays(wk0, -7) }
    return { handle: m.handle as string, week: w.get(cur) || 0, streak, cheers: cheers.get(m.id) || 0, me: m.id === viewer, cheered: mine.has(m.id), trail: Array.from({ length: 8 }, (_, i) => (w.get(addDays(cur, -7 * (7 - i))) || 0) > 0) }
  }).sort((a, b) => a.handle.localeCompare(b.handle, 'ja'))
  return { week: cur, rows, stats: { members: members.length, active: rows.filter(r => r.week > 0).length, total: rows.reduce((n, r) => n + r.week, 0), quiet: rows.filter(r => r.week === 0).length } }
}
