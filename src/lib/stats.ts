import { all, one } from './db'
import { addDays, monthOf, todayJ, weekStartOf } from './dates'

export const nodesWithStars = (db: any, userId: number) =>
  all(db, `SELECT n.id, n.kind, n.title, n.hint, n.pos,
     CASE n.kind WHEN 'goal' THEN (SELECT COUNT(*) FROM actions a WHERE a.user_id=n.user_id AND a.status='approved')
     ELSE (SELECT COUNT(*) FROM actions a WHERE a.node_id=n.id AND a.status='approved') END AS stars
     FROM nodes n WHERE n.user_id=? ORDER BY CASE n.kind WHEN 'goal' THEN 0 ELSE 1 END, n.pos, n.id`, userId)

export async function streakOf(db: any, user: { id: number; created_at: string }) {
  const rows = await all<{ w: string }>(db, `SELECT DISTINCT week_start w FROM actions WHERE user_id=? AND status='approved' UNION SELECT week_start FROM rescues WHERE user_id=?`, user.id, user.id)
  const set = new Set(rows.map(r => r.w))
  const cur = weekStartOf(todayJ())
  const strip = [] as { w: string; lit: boolean; cur: boolean }[]
  for (let i = 7; i >= 0; i--) { const w = addDays(cur, -7 * i); strip.push({ w, lit: set.has(w), cur: i === 0 }) }
  let n = 0, w = set.has(cur) ? cur : addDays(cur, -7)
  while (set.has(w)) { n++; w = addDays(w, -7) }
  const prev = addDays(cur, -7)
  const m = monthOf(todayJ())
  const used = await one<{ c: number }>(db, `SELECT COUNT(*) c FROM rescues WHERE user_id=? AND substr(created_at,1,7)=?`, user.id, m)
  const existed = user.created_at.slice(0, 10) <= addDays(prev, 6)
  const target = !set.has(prev) && existed ? prev : null
  return { weeks: n, strip, rescue: { available: !used?.c && !!target, used: !!used?.c, target } }
}

export const monthApproved = async (db: any, userId: number, month = monthOf(todayJ())) =>
  (await one<{ c: number }>(db, `SELECT COUNT(*) c FROM actions WHERE user_id=? AND status='approved' AND substr(done_at,1,7)=?`, userId, month))?.c || 0
