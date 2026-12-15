// Vercel（Node.js 関数）用の入口。Cloudflare 版と同じ Hono アプリを、Turso の D1 互換アダプタで動かす。
import { getRequestListener } from '@hono/node-server'
import { createClient } from '@libsql/client/web'
import app from '../index'
import { makeD1, noDb } from './d1-libsql'
// @ts-ignore 仮想モジュール（scripts/build-vercel.mjs が作る）
import MIGRATIONS from 'virtual:migrations'

// 体験用アカウントは、指定がなければ表示する（出したくないときは DEMO_MODE=0）
if (process.env.DEMO_MODE === undefined) process.env.DEMO_MODE = '1'

const url = (process.env.TURSO_DATABASE_URL || process.env.LIBSQL_URL || '').trim().replace(/^libsql:\/\//, 'https://')
const token = process.env.TURSO_AUTH_TOKEN || process.env.LIBSQL_AUTH_TOKEN || undefined
const client: any = url ? createClient({ url, authToken: token }) : null
const DB: any = client ? makeD1(client) : noDb()

// 初回アクセス時に、未適用のマイグレーションを自動で流す（1インスタンスにつき1回）
let ready: Promise<void> | null = null
const setup = () => (ready ||= (async () => {
  if (!client) return
  await client.execute({ sql: 'CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, at TEXT)', args: [] })
  const done = new Set((await client.execute({ sql: 'SELECT name FROM _migrations', args: [] })).rows.map((r: any) => String(r[0])))
  for (const [name, sql] of Object.entries(MIGRATIONS as Record<string, string>)) {
    if (done.has(name)) continue
    // 既存DBに手で流した場合でも止まらないよう、すでにある表・列のエラーだけは記録して先へ進む
    try { await client.executeMultiple(sql) } catch (e: any) { if (!/already exists|duplicate column/i.test(String(e?.message))) throw e }
    await client.execute({ sql: 'INSERT OR IGNORE INTO _migrations (name,at) VALUES (?,?)', args: [name, new Date().toISOString()] })
  }
  // 体験用アカウントは DEMO_MODE=1 で、ユーザーが1人もいないときだけ入れる
  if (process.env.DEMO_MODE === '1') {
    const n = Number((await client.execute({ sql: 'SELECT COUNT(*) FROM users', args: [] })).rows[0][0])
    if (n === 0) { const seed: any = await import('virtual:seed'); await client.executeMultiple(seed.default()) }
  }
})().catch(e => { ready = null; throw e }))

const waitUntilOf = (): ((p: Promise<unknown>) => void) | null => {
  try { const ctx = (globalThis as any)[Symbol.for('@vercel/request-context')]?.get?.(); return ctx?.waitUntil ? ctx.waitUntil.bind(ctx) : null } catch { return null }
}

const listener = getRequestListener(async (req: Request) => {
  // Vercel の入口は https。Node 側では http に見えるため、転送ヘッダで直す（Cookie の Secure 判定に必要）
  const proto = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim()
  let r = req
  if (proto === 'https') { const u = new URL(req.url); if (u.protocol !== 'https:') { u.protocol = 'https:'; r = new Request(u, req) } }
  const p = new URL(r.url).pathname
  if (p === '/api/health' && !client) return Response.json({ ok: true, db: false, note: 'TURSO_DATABASE_URL is not set' })
  // 画面（HTML・SW・マニフェスト・設定の確認）はDBなしで返す。DBが要るパスだけ、準備（マイグレーション）を待つ
  const needsDb = (p.startsWith('/api/') && p !== '/api/health' && p !== '/api/config') || p.startsWith('/cal/')
  if (needsDb) try { await setup() } catch (e) { console.error('db setup failed', e); return Response.json({ ok: false, error: 'db_setup' }, { status: 503 }) }
  const wu = waitUntilOf()
  const env = { ...process.env, DB }
  try {
    return await app.fetch(r, env, wu ? ({ waitUntil: wu, passThroughOnException() {} } as any) : undefined)
  } catch (e: any) {
    if (e?.code === 'DB_NOT_CONFIGURED') return Response.json({ ok: false, error: 'db_not_configured' }, { status: 503 })
    throw e
  }
})
export default listener
