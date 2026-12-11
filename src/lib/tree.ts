import { all, one, stmt } from './db'
import { PLANS } from './plans'
import type { Plan } from '../types'

export type BranchIn = { id?: number; title: string; hint?: string }
export const cleanBranches = (v: unknown, plan: Plan): BranchIn[] => {
  if (!Array.isArray(v)) return []
  const out: BranchIn[] = []
  for (const x of v.slice(0, 8)) {
    const title = typeof x?.title === 'string' ? x.title.trim().slice(0, 24) : ''
    if (!title) continue
    out.push({ id: Number.isInteger(x?.id) ? x.id : undefined, title, hint: typeof x?.hint === 'string' ? x.hint.trim().slice(0, 30) : '' })
  }
  return out.slice(0, PLANS[plan].branches)
}
export async function saveTree(db: any, userId: number, plan: Plan, goal: string, branches: BranchIn[]) {
  const have = await all<{ id: number; kind: string }>(db, 'SELECT id, kind FROM nodes WHERE user_id=?', userId)
  const goalNode = have.find(n => n.kind === 'goal')
  const ids = new Set(have.filter(n => n.kind === 'branch').map(n => n.id))
  const ops: any[] = [stmt(db, 'UPDATE users SET goal=? WHERE id=?', goal, userId)]
  if (goalNode) ops.push(stmt(db, 'UPDATE nodes SET title=? WHERE id=?', goal, goalNode.id))
  else ops.push(stmt(db, "INSERT INTO nodes (user_id,kind,title,pos) VALUES (?,'goal',?,0)", userId, goal))
  const keep = new Set<number>()
  branches.forEach((b, i) => {
    if (b.id && ids.has(b.id)) { keep.add(b.id); ops.push(stmt(db, 'UPDATE nodes SET title=?, hint=?, pos=? WHERE id=? AND user_id=?', b.title, b.hint || '', i, b.id, userId)) }
    else ops.push(stmt(db, "INSERT INTO nodes (user_id,kind,title,hint,pos) VALUES (?,'branch',?,?,?)", userId, b.title, b.hint || '', i))
  })
  for (const id of ids) if (!keep.has(id)) ops.push(stmt(db, 'DELETE FROM nodes WHERE id=? AND user_id=?', id, userId))
  await db.batch(ops)
}
export const ownsNode = async (db: any, userId: number, nodeId: unknown) =>
  Number.isInteger(nodeId) ? !!(await one(db, "SELECT id FROM nodes WHERE id=? AND user_id=? AND kind='branch'", nodeId, userId)) : false
