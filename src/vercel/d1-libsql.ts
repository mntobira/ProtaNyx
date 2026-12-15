// D1 互換アダプタ: Vercel など Cloudflare 以外で、同じ SQL コードを Turso(libSQL) 上で動かす。
// アプリ側が使う範囲（prepare/bind/all/first/run/batch）だけを D1 と同じ形で返す。
type Arg = string | number | null | boolean | Uint8Array | undefined
type Client = {
  execute: (s: { sql: string; args: any[] }) => Promise<any>
  batch: (s: { sql: string; args: any[] }[], mode?: any) => Promise<any[]>
}
const norm = (a: Arg): any => (a === undefined ? null : typeof a === 'boolean' ? (a ? 1 : 0) : a)
const toRows = (rs: any) => (rs.rows || []).map((r: any) => { const o: Record<string, unknown> = {}; (rs.columns || []).forEach((c: string, i: number) => { const v = r[i]; o[c] = typeof v === 'bigint' ? Number(v) : v }); return o })
const meta = (rs: any) => ({ last_row_id: rs.lastInsertRowid == null ? 0 : Number(rs.lastInsertRowid), changes: rs.rowsAffected ?? 0 })

export class Stmt {
  args: any[] = []
  constructor(private cl: Client, public sql: string) {}
  bind(...a: Arg[]) { this.args = a.map(norm); return this }
  async all() { const rs = await this.cl.execute({ sql: this.sql, args: this.args }); return { results: toRows(rs), success: true, meta: meta(rs) } }
  async first() { const rs = await this.cl.execute({ sql: this.sql, args: this.args }); return toRows(rs)[0] ?? null }
  async run() { const rs = await this.cl.execute({ sql: this.sql, args: this.args }); return { success: true, results: [], meta: meta(rs) } }
}
export function makeD1(cl: Client) {
  return {
    prepare: (sql: string) => new Stmt(cl, sql),
    async batch(list: Stmt[]) {
      const out = await cl.batch(list.map(s => ({ sql: s.sql, args: s.args })), 'write')
      return out.map(rs => ({ results: toRows(rs), success: true, meta: meta(rs) }))
    },
  }
}
// 未設定のときの代わり。体験版（ブラウザ内）は動くが、ログインやAPIは分かりやすいエラーにする
export const noDb = () => new Proxy({}, { get: () => () => { throw Object.assign(new Error('DB_NOT_CONFIGURED'), { code: 'DB_NOT_CONFIGURED' }) } })
