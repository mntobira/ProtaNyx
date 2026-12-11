import { all } from './db'
import { addDays, monthOf, todayJ } from './dates'
import { monthlyAnalysis } from './ai'

export type LogItem = {
  id?: number; kind: 'action' | 'note' | 'report' | 'session' | 'memo'; ts: string; title: string; body?: string | null; url?: string | null
  node?: string | null; decision?: string | null; comment?: string | null; auto?: number | null; img?: number | null; minutes?: number | null
}
const jstToUtc = (s: string) => new Date(new Date(s.length === 16 ? s + ':00Z' : s).getTime() - 9 * 3600e3).toISOString()

/** 提出物＋フィードバック＋ノート＋月次コメント＋セッション議事録を時系列の1本の日誌に束ねる */
export async function composeLog(db: any, userId: number, opts: { memo: boolean; limit?: number }): Promise<LogItem[]> {
  const lim = opts.limit || 60
  const [subs, notes, reps, js] = await Promise.all([
    all<any>(db, `SELECT s.id, s.created_at, s.text, s.url, (s.image IS NOT NULL) AS has_img, a.title, a.minutes, n.title AS node,
        (SELECT decision FROM reviews r WHERE r.submission_id=s.id ORDER BY r.id DESC LIMIT 1) AS decision,
        (SELECT comment FROM reviews r WHERE r.submission_id=s.id ORDER BY r.id DESC LIMIT 1) AS comment,
        (SELECT auto FROM reviews r WHERE r.submission_id=s.id ORDER BY r.id DESC LIMIT 1) AS auto
      FROM submissions s JOIN actions a ON a.id=s.action_id LEFT JOIN nodes n ON n.id=a.node_id WHERE s.user_id=? ORDER BY s.id DESC LIMIT ?`, userId, lim),
    all<any>(db, 'SELECT week_start, keep, problem, try, coach_comment, submitted_at FROM weekly_notes WHERE user_id=? AND submitted_at IS NOT NULL ORDER BY week_start DESC LIMIT 12', userId),
    all<any>(db, "SELECT month, coach_comment, created_at FROM monthly_reports WHERE user_id=? AND coach_comment IS NOT NULL ORDER BY month DESC LIMIT 6", userId),
    all<any>(db, `SELECT id, kind, title, body, held_at FROM journal WHERE user_id=? ${opts.memo ? '' : "AND kind='session'"} ORDER BY held_at DESC LIMIT 40`, userId),
  ])
  const out: LogItem[] = []
  for (const s of subs) out.push({ kind: 'action', ts: s.created_at, title: s.title, body: s.text, url: s.url, img: s.has_img ? s.id : null, node: s.node, decision: s.decision, comment: s.comment, auto: s.auto, minutes: s.minutes })
  for (const n of notes) out.push({ kind: 'note', ts: n.submitted_at, title: n.week_start, body: [n.keep && 'Keep　' + n.keep, n.problem && 'Problem　' + n.problem, n.try && 'Try　' + n.try].filter(Boolean).join('\n'), comment: n.coach_comment })
  for (const r of reps) out.push({ kind: 'report', ts: r.created_at, title: r.month, comment: r.coach_comment })
  for (const j of js) out.push({ id: j.id, kind: j.kind, ts: jstToUtc(j.held_at), title: j.title, body: j.body })
  return out.sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, lim)
}

/** セッション議事録の下書き（直近の動きから自動生成。コーチが整えて保存する） */
export async function composeDraft(db: any, userId: number, name: string): Promise<string> {
  const since = addDays(todayJ(), -21), m = monthOf(todayJ())
  const [done, notes, acts, nn] = await Promise.all([
    all<any>(db, "SELECT a.title, n.title AS node FROM actions a LEFT JOIN nodes n ON n.id=a.node_id WHERE a.user_id=? AND a.status='approved' AND substr(a.scheduled_at,1,10)>=? ORDER BY a.scheduled_at DESC LIMIT 8", userId, since),
    all<any>(db, 'SELECT keep, problem, try FROM weekly_notes WHERE user_id=? AND submitted_at IS NOT NULL AND week_start>=? ORDER BY week_start DESC LIMIT 3', userId, addDays(since, -7)),
    all<any>(db, 'SELECT status,resched,scheduled_at,minutes,place FROM actions WHERE user_id=? AND substr(scheduled_at,1,7)=?', userId, m),
    all<any>(db, 'SELECT keep, problem FROM weekly_notes WHERE user_id=? AND substr(week_start,1,7)=? AND submitted_at IS NOT NULL', userId, m),
  ])
  const an = monthlyAnalysis(acts, nn)
  const L: string[] = [`【${name}さん　セッションの記録】`, '', `■ ここ3週間の行動`, done.length ? done.map(d => `・${d.node ? d.node + '：' : ''}${d.title}`).join('\n') : '・（承認された行動はまだありません）']
  const probs = notes.map(n => n.problem).filter(Boolean), tries = notes.map(n => n.try).filter(Boolean)
  if (probs.length) L.push('', '■ 本人が感じている詰まり', ...probs.slice(0, 2).map(p => '・' + String(p).split('\n')[0]))
  if (an.principles && an.principles.length) L.push('', '■ 見えてきた行動原理', ...an.principles.slice(0, 3).map((p: any) => `・${p.kind === 'go' ? '[GO] ' : '[STOP] '}${p.text}`))
  L.push('', '■ 今日の対話で決まったこと', '・', '', '■ 次にやること（来週の最初の一歩）', tries.length ? '・' + String(tries[0]).split('\n')[0] : '・')
  return L.join('\n')
}
