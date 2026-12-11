// 目標の階層：最終（users.goal / goal_due）→ 中長期 → 今年 → 今月 → 今週 → やること（actions.goal_id）
// 各階層に複数の項目を置ける（goal_items）。項目は上位の項目に紐づく。期限は「下位 ≦ 上位」を守る。
import { all, one, run, stmt } from './db'
import { addDays, isYmd, monthOf, todayJ, weekStartOf } from './dates'

export const LEVELS = [
  { key: 'vision', label: '最終的な姿', hint: '最終的に目指す姿とその期限', max: 60 },
  { key: 'mid', label: '中長期の姿', hint: '最終的な姿の手前で通過する姿', max: 80 },
  { key: 'year', label: '今年の姿', hint: '今年の終わりの姿', max: 80 },
  { key: 'month', label: '今月の姿', hint: '今月の終わりの姿', max: 80 },
  { key: 'week', label: '今週の目標', hint: '今週進めること', max: 80 },
] as const
export type Key = (typeof LEVELS)[number]['key']
type Item = { id: number; level: Exclude<Key, 'vision'>; period: string; title: string; due: string | null; parent_id: number | null; pos: number }
const ORDER: Record<string, number> = { vision: 0, mid: 1, year: 2, month: 3, week: 4 }
const MAX_PER_LEVEL = 5

export const periodOf = (k: Key, today = todayJ()) => (k === 'year' ? today.slice(0, 4) : k === 'month' ? monthOf(today) : k === 'week' ? weekStartOf(today) : 'all')
const periodEnd = (level: string, period: string): string | null => {
  if (level === 'year') return `${period}-12-31`
  if (level === 'month') { const [y, m] = period.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }
  if (level === 'week') return addDays(period, 6)
  return null
}
export const dueOf = (i: { level: string; period: string; due: string | null }) => i.due || periodEnd(i.level, i.period)

// 期限の前後チェック。問題があれば、本人向けの短い文を返す
// 並びは「最終的な姿 ＞ 中長期 ＞ 今年 ＞ 今月 ＞ 今週」。下位の期限は上位の期限と同じか、それより前にする
// 中長期だけは最終的な姿より前（同じ日は不可）にする
export function orderError(vision: { title: string; due: string | null }, items: Item[]): string | null {
  const byId = new Map(items.map(i => [i.id, i]))
  const name = (l: string) => (LEVELS.find(x => x.key === l) as any).label
  const f = (d: string) => d.replace(/-/g, '/')
  for (const i of items) {
    const d = dueOf(i); if (!d) continue
    const p = i.parent_id ? byId.get(i.parent_id) : null
    const pd = p ? dueOf(p) : i.level === 'mid' ? vision.due : null
    if (p && ORDER[p.level] >= ORDER[i.level]) return `「${i.title}」の上位は${name(i.level)}より上の階層にしてください。`
    if (!pd) continue
    const pn = p ? `上位の「${p.title}」` : '最終的な姿'
    if (i.level === 'mid' && !p && i.due && i.due >= pd) return `中長期の期限（${f(i.due)}）は最終的な姿の期限（${f(pd)}）より前の日にしてください。`
    // 今月・今週の期限を空欄にしたとき、月をまたぐ週は上位の期限を超えることがあるため、確認しない
    if (!i.due && (i.level === 'month' || i.level === 'week')) continue
    if (d > pd) return `「${i.title}」の期限（${f(d)}）が${pn}の期限（${f(pd)}）より後になっています。上位の期限より前の日にしてください。`
  }
  return null
}

async function loadItems(db: any, uid: number) {
  return all<Item>(db, 'SELECT id,level,period,title,due,parent_id,pos FROM goal_items WHERE user_id=? ORDER BY pos,id', uid)
}

export async function hierarchyOf(db: any, u: { id: number; goal: string | null; goal_due?: string | null }) {
  const today = todayJ(), week = weekStartOf(today), month = monthOf(today), year = today.slice(0, 4)
  const all0 = await loadItems(db, u.id)
  // 今の期間の項目だけを表示対象にする（過去の期間は履歴として残す）
  const cur = (i: Item) => i.level === 'mid' || i.period === (i.level === 'year' ? year : i.level === 'month' ? month : week)
  const items = all0.filter(cur)
  const cnt = await all<any>(db, "SELECT goal_id, COUNT(*) t, SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) o FROM actions WHERE user_id=? AND goal_id IS NOT NULL GROUP BY goal_id", u.id)
  const own = new Map(cnt.map(r => [r.goal_id, { t: r.t, o: r.o || 0 }]))
  const kids = new Map<number, Item[]>()
  for (const i of items) if (i.parent_id) kids.set(i.parent_id, [...(kids.get(i.parent_id) || []), i])
  const sum = (id: number, seen = new Set<number>()): { t: number; o: number } => {
    if (seen.has(id)) return { t: 0, o: 0 }; seen.add(id)
    const s = { ...(own.get(id) || { t: 0, o: 0 }) }
    for (const k of kids.get(id) || []) { const r = sum(k.id, seen); s.t += r.t; s.o += r.o }
    return s
  }
  const out = items.map(i => ({ ...i, due_eff: dueOf(i), progress: sum(i.id) }))
  const vt = { t: 0, o: 0 }; for (const i of out) if (i.level === 'mid' && !i.parent_id) { vt.t += i.progress.t; vt.o += i.progress.o }
  const totalA = await one<any>(db, "SELECT COUNT(*) t, SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) o FROM actions WHERE user_id=?", u.id)
  const acts = await all<any>(db, `SELECT a.id, a.title, a.status, a.scheduled_at, a.minutes, a.goal_id, n.id AS node_id, n.title AS node_title FROM actions a LEFT JOIN nodes n ON n.id=a.node_id WHERE a.user_id=? AND a.week_start=? ORDER BY a.scheduled_at`, u.id, week)
  const themes = await all<any>(db, "SELECT id,title FROM nodes WHERE user_id=? AND kind='branch' ORDER BY pos", u.id)
  return {
    vision: { title: u.goal || '', due: u.goal_due || null, progress: { t: totalA?.t || 0, o: totalA?.o || 0 } },
    levels: LEVELS.map(l => ({ key: l.key, label: l.label, hint: l.hint, max: l.max, period: periodOf(l.key, today) })),
    items: out, actions: acts, themes, week, month, year, maxPerLevel: MAX_PER_LEVEL,
    prevMonth: addDays(month + '-01', -1).slice(0, 7),
  }
}

export type Res = { ok: true; id?: number } | { ok: false; error: string; message?: string }
const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '')

async function checkAfter(db: any, u: { id: number; goal: string | null; goal_due?: string | null }, vision?: { title: string; due: string | null }) {
  const items = await loadItems(db, u.id)
  return orderError(vision || { title: u.goal || '', due: u.goal_due || null }, items)
}

export async function addItem(db: any, u: any, b: any): Promise<Res> {
  const level = b.level as Key
  if (!(level in ORDER) || level === 'vision') return { ok: false, error: 'level' }
  const title = clean(b.title, 80); if (title.length < 2) return { ok: false, error: 'title', message: '2文字以上で入力してください。' }
  const due = b.due ? (isYmd(b.due) ? b.due : null) : null; if (b.due && !due) return { ok: false, error: 'due', message: '期限の日付が正しくありません。' }
  const period = periodOf(level)
  const n = (await one<any>(db, 'SELECT COUNT(*) c FROM goal_items WHERE user_id=? AND level=? AND period=?', u.id, level, period))?.c || 0
  if (n >= MAX_PER_LEVEL) return { ok: false, error: 'max', message: `1つの階層に置けるのは${MAX_PER_LEVEL}件までです。` }
  let parent: number | null = null
  if (b.parent_id != null && b.parent_id !== '') {
    const p = await one<any>(db, 'SELECT id,level FROM goal_items WHERE id=? AND user_id=?', Number(b.parent_id), u.id)
    if (!p) return { ok: false, error: 'parent' }
    parent = p.id
  }
  const r = await run(db, 'INSERT INTO goal_items (user_id,level,period,title,due,parent_id,pos) VALUES (?,?,?,?,?,?,?)', u.id, level, period, title, due, parent, n)
  const id = r.meta.last_row_id
  const err = await checkAfter(db, u)
  if (err) { await run(db, 'DELETE FROM goal_items WHERE id=?', id); return { ok: false, error: 'order', message: err } }
  return { ok: true, id }
}

export async function updateItem(db: any, u: any, id: number, b: any): Promise<Res> {
  const it = await one<any>(db, 'SELECT * FROM goal_items WHERE id=? AND user_id=?', id, u.id)
  if (!it) return { ok: false, error: 'not_found' }
  const title = b.title !== undefined ? clean(b.title, 80) : it.title; if (title.length < 2) return { ok: false, error: 'title', message: '2文字以上で入力してください。' }
  let due = it.due
  if (b.due !== undefined) { due = b.due ? (isYmd(b.due) ? b.due : 'bad') : null; if (due === 'bad') return { ok: false, error: 'due', message: '期限の日付が正しくありません。' } }
  let parent = it.parent_id
  if (b.parent_id !== undefined) {
    if (b.parent_id === null || b.parent_id === '') parent = null
    else { const p = await one<any>(db, 'SELECT id FROM goal_items WHERE id=? AND user_id=? AND id!=?', Number(b.parent_id), u.id, id); if (!p) return { ok: false, error: 'parent' }; parent = p.id }
  }
  await run(db, 'UPDATE goal_items SET title=?, due=?, parent_id=? WHERE id=?', title, due, parent, id)
  const err = await checkAfter(db, u)
  if (err) { await run(db, 'UPDATE goal_items SET title=?, due=?, parent_id=? WHERE id=?', it.title, it.due, it.parent_id, id); return { ok: false, error: 'order', message: err } }
  return { ok: true, id }
}

export async function removeItem(db: any, u: any, id: number): Promise<Res> {
  const it = await one<any>(db, 'SELECT id FROM goal_items WHERE id=? AND user_id=?', id, u.id)
  if (!it) return { ok: false, error: 'not_found' }
  await db.batch([stmt(db, 'UPDATE actions SET goal_id=NULL WHERE goal_id=? AND user_id=?', id, u.id), stmt(db, 'UPDATE goal_items SET parent_id=NULL WHERE parent_id=? AND user_id=?', id, u.id), stmt(db, 'DELETE FROM goal_items WHERE id=?', id)])
  return { ok: true }
}

export async function saveVision(db: any, u: any, b: any): Promise<Res> {
  const title = b.title !== undefined ? clean(b.title, 60) : u.goal || ''
  if (b.title !== undefined && title.length < 2) return { ok: false, error: 'title', message: '2文字以上で入力してください。' }
  let due = u.goal_due || null
  if (b.due !== undefined) { due = b.due ? (isYmd(b.due) ? b.due : 'bad') : null; if (due === 'bad') return { ok: false, error: 'due', message: '期限の日付が正しくありません。' } }
  if (due && due < todayJ()) return { ok: false, error: 'due', message: '期限は今日より後の日付にしてください。' }
  const err = await checkAfter(db, u, { title, due })
  if (err) return { ok: false, error: 'order', message: err }
  await db.batch([stmt(db, 'UPDATE users SET goal=?, goal_due=? WHERE id=?', title, due, u.id), stmt(db, "UPDATE nodes SET title=? WHERE user_id=? AND kind='goal'", title, u.id)])
  return { ok: true }
}

// 初回設定用：各階層に1件ずつ、上位に紐づけて作る（既に項目がある階層は触らない）
export async function seedFromOnboarding(db: any, u: any, b: any) {
  if (!b || typeof b !== 'object') return
  let parent: number | null = null
  for (const k of ['mid', 'year', 'month', 'week'] as const) {
    const t = clean(b[k], 80); if (t.length < 2) continue
    const r = await addItem(db, u, { level: k, title: t, parent_id: parent, due: k === 'mid' ? b.mid_due : undefined })
    if (r.ok) parent = r.id ?? null
  }
  if (typeof b.vision_due === 'string' && isYmd(b.vision_due)) await saveVision(db, u, { due: b.vision_due })
}
