export const all = async <T = any>(db: any, sql: string, ...b: any[]): Promise<T[]> => (await db.prepare(sql).bind(...b).all()).results as T[]
export const one = async <T = any>(db: any, sql: string, ...b: any[]): Promise<T | null> => (await db.prepare(sql).bind(...b).first()) as T | null
export const run = (db: any, sql: string, ...b: any[]) => db.prepare(sql).bind(...b).run()
export const stmt = (db: any, sql: string, ...b: any[]) => db.prepare(sql).bind(...b)
// 数えるのと判定を1つの SQL で行う（読んでから書くと、同時アクセスが上限をすり抜ける）
export async function limit(db: any, key: string, max: number, windowSec: number) {
  const now = Math.floor(Date.now() / 1000)
  const row = await one<{ n: number }>(db, `INSERT INTO rate_limits (k,n,reset_at) VALUES (?,1,?)
    ON CONFLICT(k) DO UPDATE SET n=CASE WHEN reset_at<? THEN 1 ELSE n+1 END, reset_at=CASE WHEN reset_at<? THEN excluded.reset_at ELSE reset_at END
    RETURNING n`, key, now + windowSec, now, now)
  return !!row && row.n <= max
}
