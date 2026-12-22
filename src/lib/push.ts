// Web Push（本文の暗号化つき）。VAPID鍵（secret）が設定されているときだけ送信する。
// 鍵: VAPID_PUBLIC（base64url・生の公開鍵65バイト）, VAPID_PRIVATE_JWK（ES256 秘密鍵のJWK文字列）, VAPID_SUBJECT（mailto:… か https://…）
// 本文の暗号化は RFC 8291（aes128gcm）。Web Crypto だけで動く（Cloudflare・Vercel どちらでも同じ）。
import { all, run } from './db'

export type PushMsg = { title?: string; body?: string; url?: string; tag?: string }
export type PushResult = { host: string; status: number; ok: boolean; removed?: boolean; error?: string }

const enc = new TextEncoder()
export const b64u = (b: ArrayBuffer | Uint8Array) => { const a = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; a.forEach(x => (s += String.fromCharCode(x))); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
export const unb64u = (s: string) => { const p = '='.repeat((4 - (s.length % 4)) % 4), r = atob(s.replace(/-/g, '+').replace(/_/g, '/') + p); return Uint8Array.from(r, c => c.charCodeAt(0)) }
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o }

export const pushReady = (env: any) => !!(env.VAPID_PUBLIC && env.VAPID_PRIVATE_JWK)

// 送信先は、主要なブラウザの配信サービスだけに限る（任意のURLへサーバーから送らせないため）
const ENDPOINT_OK = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)(:443)?\/[\x21-\x7e]*$/i
export const endpointOk = (ep: unknown): ep is string => typeof ep === 'string' && ep.length <= 700 && ENDPOINT_OK.test(ep)
// 購読の鍵の形（公開鍵は 0x04 で始まる65バイト、authは16バイト）
export function keysOk(p256dh: unknown, auth: unknown) {
  try { return typeof p256dh === 'string' && typeof auth === 'string' && unb64u(p256dh).length === 65 && unb64u(p256dh)[0] === 4 && unb64u(auth).length === 16 } catch { return false }
}

const subjectOf = (env: any) => {
  const s = String(env.VAPID_SUBJECT || '').trim()
  if (/^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/[^\s]+)$/.test(s)) return s
  const u = String(env.PUBLIC_URL || '').trim().replace(/\/+$/, '')
  return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u) ? u : 'mailto:admin@example.com'
}
async function vapidJwt(env: any, aud: string) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claim = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subjectOf(env) })))
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claim}`))
  return `${head}.${claim}.${b64u(sig)}`
}

const hkdf = async (ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, bits: number) =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']), bits))

// RFC 8291 の暗号化。as/salt はテスト（RFC付録Aの例）のときだけ差し込む
export async function encryptPayload(p256dh: string, auth: string, plain: Uint8Array, fixed?: { asPriv: JsonWebKey; asPub: Uint8Array; salt: Uint8Array }) {
  const ua = unb64u(p256dh), authSecret = unb64u(auth)
  let asPriv: CryptoKey, asPub: Uint8Array
  if (fixed) { asPriv = await crypto.subtle.importKey('jwk', fixed.asPriv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); asPub = fixed.asPub }
  else { const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); asPriv = kp.privateKey; asPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)) }
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPriv, 256))
  const ikm = await hkdf(secret, authSecret, cat(enc.encode('WebPush: info\0'), ua, asPub), 256)
  const salt = fixed ? fixed.salt : crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 128)
  const nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 96)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(plain, new Uint8Array([2]))))
  const rs = new Uint8Array([0, 0, 0x10, 0]) // 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct)
}

const clip = (s: unknown, n: number) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t }
const safeUrl = (u: unknown) => (typeof u === 'string' && /^\/[^/\\]/.test(u) || u === '/' ? String(u) : '/')

// 1人ぶん（その人の全端末）に送る。端末ごとの結果を返す。404/410（解約・期限切れ）の端末は自動で消す
export async function pushDeliver(env: any, userId: number, msg?: PushMsg): Promise<PushResult[]> {
  if (!pushReady(env)) return []
  const subs = await all<any>(env.DB, "SELECT s.id, s.endpoint, s.p256dh, s.auth FROM push_subs s JOIN users u ON u.id=s.user_id WHERE s.user_id=? AND u.contract_status IS NOT 'paused'", userId)
  const payload = msg ? enc.encode(JSON.stringify({ title: clip(msg.title || 'ProtaNyx', 40), body: clip(msg.body, 120), url: safeUrl(msg.url), tag: msg.tag ? clip(msg.tag, 40) : undefined })) : null
  return Promise.all(subs.map(async (s: any): Promise<PushResult> => {
    let host = ''
    try {
      const u = new URL(s.endpoint); host = u.host
      if (!endpointOk(s.endpoint)) { await run(env.DB, 'DELETE FROM push_subs WHERE id=?', s.id); return { host, status: 0, ok: false, removed: true, error: 'endpoint' } }
      const headers: Record<string, string> = { TTL: '3600', Urgency: 'normal', Authorization: `vapid t=${await vapidJwt(env, u.origin)}, k=${env.VAPID_PUBLIC}` }
      let bodyBytes: Uint8Array | undefined
      if (payload && keysOk(s.p256dh, s.auth)) { bodyBytes = await encryptPayload(s.p256dh, s.auth, payload); headers['Content-Encoding'] = 'aes128gcm'; headers['Content-Type'] = 'application/octet-stream' }
      else headers['Content-Length'] = '0'
      const r = await fetch(s.endpoint, { method: 'POST', headers, body: bodyBytes as any, signal: AbortSignal.timeout(8000) })
      if (r.status === 404 || r.status === 410) { await run(env.DB, 'DELETE FROM push_subs WHERE id=?', s.id); return { host, status: r.status, ok: false, removed: true } }
      return { host, status: r.status, ok: r.ok }
    } catch (e: any) { return { host, status: 0, ok: false, error: String(e?.name || 'error').slice(0, 40) } }
  }))
}
export async function pushTo(env: any, userId: number, msg?: PushMsg) {
  return (await pushDeliver(env, userId, msg)).filter(r => r.ok).length
}
