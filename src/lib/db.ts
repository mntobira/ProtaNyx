export const all = async <T = any>(db: any, sql: string, ...b: any[]): Promise<T[]> => (await db.prepare(sql).bind(...b).all()).results as T[]
export const one = async <T = any>(db: any, sql: string, ...b: any[]): Promise<T | null> => (await db.prepare(sql).bind(...b).first()) as T | null
export const run = (db: any, sql: string, ...b: any[]) => db.prepare(sql).bind(...b).run()
export const stmt = (db: any, sql: string, ...b: any[]) => db.prepare(sql).bind(...b)
export async function limit(db: any, key: string, max: number, windowSec: number) {
  const now = Math.floor(Date.now() / 1000)
  const row = await one<{ n: number; reset_at: number }>(db, 'SELECT n, reset_at FROM rate_limits WHERE k=?', key)
  if (!row || row.reset_at < now) { await run(db, 'INSERT OR REPLACE INTO rate_limits (k,n,reset_at) VALUES (?,?,?)', key, 1, now + windowSec); return true }
  if (row.n >= max) return false
  await run(db, 'UPDATE rate_limits SET n=n+1 WHERE k=?', key); return true
}
