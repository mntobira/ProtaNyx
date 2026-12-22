// Vercel（Node.js 関数）用の入口。Cloudflare 版と同じ Hono アプリを、Turso の D1 互換アダプタで動かす。
import { createHmac } from 'node:crypto'
import { getRequestListener } from '@hono/node-server'
import { createClient } from '@libsql/client/web'
import app from '../index'
import { makeD1, noDb } from './d1-libsql'
// @ts-ignore 仮想モジュール（scripts/build-vercel.mjs が作る）
import MIGRATIONS from 'virtual:migrations'

// 体験用アカウントは、指定がなければ表示する（出したくないときは DEMO_MODE=0）
if (process.env.DEMO_MODE === undefined) process.env.DEMO_MODE = '1'

// SESSION_SECRET が未設定（16文字未満）のときは、サーバーだけが持つ Turso のトークンから作る。
// Turso のトークンを入れ替えると全員が一度ログアウトになる。SESSION_SECRET を設定すれば、そちらを使う
if (String(process.env.SESSION_SECRET || '').length < 16) {
  const t = process.env.TURSO_AUTH_TOKEN || process.env.LIBSQL_AUTH_TOKEN || ''
  if (t.length >= 16) process.env.SESSION_SECRET = createHmac('sha256', t).update('protanyx-session').digest('hex')
}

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
  // 公開先の状態の確認用。設定の有無だけを返す（値は返さない）
  if (p === '/api/health') {
    let db = false
    if (client) try { await setup(); db = true } catch (e) { console.error('db setup failed', e) }
    const session = String(process.env.SESSION_SECRET || '').length >= 16
    const note = !client ? 'TURSO_DATABASE_URL is not set' : !db ? 'database connection failed' : !session ? 'SESSION_SECRET is not set (16+ chars)' : undefined
    const google = !!(process.env.FIREBASE_API_KEY && process.env.FIREBASE_AUTH_DOMAIN && process.env.FIREBASE_PROJECT_ID)
    const coach = /@/.test(process.env.COACH_GOOGLE_EMAIL || '')
    const ai = !!process.env.GEMINI_API_KEY
    return Response.json({ ok: db && session, db, session, google, coach, ai, note }, { headers: { 'Cache-Control': 'no-store' } })
  }
  // 画面（HTML・SW・マニフェスト・設定の確認）はDBなしで返す。DBが要るパスだけ、準備（マイグレーション）を待つ
  const needsDb = (p.startsWith('/api/') && p !== '/api/config') || p.startsWith('/cal/')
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
