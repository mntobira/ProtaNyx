import type { Context, Next } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { signToken, verifyToken } from './crypto'
import { one, run } from './db'
import type { Env, User } from '../types'

const COOKIE = 'qc_s'
const DAYS = 30
export const secretOf = (c: Context<Env>) => {
  const s = c.env.SESSION_SECRET
  if (!s || s.length < 16) throw new Error('SESSION_SECRET is not configured')
  return s
}
export const isSecure = (c: Context) => new URL(c.req.url).protocol === 'https:'
export async function startSession(c: Context<Env>, u: User) {
  const tok = await signToken({ uid: u.id, pv: u.pass_hash.slice(-8), exp: Math.floor(Date.now() / 1000) + DAYS * 86400 }, secretOf(c))
  setCookie(c, COOKIE, tok, { httpOnly: true, sameSite: 'Lax', secure: isSecure(c), path: '/', maxAge: DAYS * 86400 })
}
export const endSession = (c: Context) => deleteCookie(c, COOKIE, { path: '/' })
export async function currentUser(c: Context<Env>): Promise<User | null> {
  const tok = getCookie(c, COOKIE); if (!tok) return null
  const p = await verifyToken(tok, secretOf(c)); if (!p) return null
  const u = await one<User>(c.env.DB, 'SELECT * FROM users WHERE id=?', p.uid)
  if (!u || u.pass_hash.slice(-8) !== p.pv) return null
  if (u.role === 'client' && u.contract_status && u.contract_status !== 'active') return null // 契約が止まっている間は入れない
  return u
}
const touch = (c: Context<Env>, u: User) => {
  const now = new Date().toISOString()
  if (!u.last_seen_at || now.slice(0, 13) !== u.last_seen_at.slice(0, 13)) return run(c.env.DB, 'UPDATE users SET last_seen_at=? WHERE id=?', now, u.id)
}
export const requireRole = (role: 'coach' | 'client') => async (c: Context<Env>, next: Next) => {
  const u = await currentUser(c)
  if (!u) return c.json({ ok: false, error: 'unauthorized' }, 401)
  if (u.role !== role) return c.json({ ok: false, error: 'forbidden' }, 403)
  c.set('user', u); await touch(c, u); await next()
}
// CSRF: 書き込みは独自ヘッダ必須（クロスサイトはプリフライトで弾かれる）＋Origin一致
export const csrf = async (c: Context<Env>, next: Next) => {
  const m = c.req.method
  if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') {
    if (c.req.header('x-qc') !== '1') return c.json({ ok: false, error: 'bad_request' }, 400)
    const o = c.req.header('origin')
    if (o) { try { if (new URL(o).host !== new URL(c.req.url).host) return c.json({ ok: false, error: 'bad_origin' }, 403) } catch { return c.json({ ok: false, error: 'bad_origin' }, 403) } }
  }
  await next()
}
export const secureHeaders = async (c: Context, next: Next) => {
  await next()
  const h = c.res.headers
  h.set('X-Content-Type-Options', 'nosniff'); h.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  h.set('X-Frame-Options', 'DENY'); h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  const p = new URL(c.req.url).pathname
  if (p.startsWith('/api/')) { h.set('Cache-Control', 'no-store') }
  if (['/', '/coach', '/talk'].includes(p)) {
    h.set('Cache-Control', 'no-store')
    // Firebaseログインを設定したときだけ、Firebase公式SDKのポップアップ用に最小限を足す（/ のみ。未設定なら従来どおり）
    //   script-src: apis.google.com（ポップアップ用の公式スクリプト） / frame-src: 認証ドメインとGoogle
    //   connect-src: Firebase認証のAPI3つ。画像・フォント・style・inline script の許可は増やさない
    const e = c.env as any, g = p === '/' && e?.FIREBASE_API_KEY && e?.FIREBASE_AUTH_DOMAIN && e?.FIREBASE_PROJECT_ID
    const ad = g ? String(e.FIREBASE_AUTH_DOMAIN).replace(/[^a-zA-Z0-9.\-]/g, '') : ''
    h.set('Content-Security-Policy', `default-src 'self'; script-src 'self'${g ? ' https://apis.google.com' : ''}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'${g ? ' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com' : ''}${g ? `; frame-src https://${ad} https://accounts.google.com` : ''}; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`)
  }
}
export const ipOf = (c: Context) => c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'local'
export async function body<T = any>(c: Context): Promise<T> {
  const ct = c.req.header('content-type') || ''
  if (!ct.includes('application/json')) return {} as T
  const len = Number(c.req.header('content-length') || 0)
  if (len > 900_000) return {} as T
  return (await c.req.json().catch(() => ({}))) as T
}
export const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
