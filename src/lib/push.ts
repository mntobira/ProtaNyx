// Web Push（ペイロードなし）。VAPID鍵（secret）が設定されている時だけ送信する。
// 鍵: VAPID_PUBLIC（base64url 生の公開鍵）, VAPID_PRIVATE_JWK（ES256 秘密鍵のJWK文字列）, VAPID_SUBJECT（mailto:…）
import { all, run } from './db'
const b64u = (b: ArrayBuffer | Uint8Array) => { const a = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; a.forEach(x => (s += String.fromCharCode(x))); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
export const pushReady = (env: any) => !!(env.VAPID_PUBLIC && env.VAPID_PRIVATE_JWK)
async function jwt(env: any, aud: string) {
  const head = b64u(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claim = b64u(new TextEncoder().encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'mailto:admin@example.com' })))
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${claim}`))
  return `${head}.${claim}.${b64u(sig)}`
}
export async function pushTo(env: any, userId: number) {
  if (!pushReady(env)) return 0
  const subs = await all<any>(env.DB, 'SELECT id,endpoint FROM push_subs WHERE user_id=?', userId)
  let n = 0
  for (const s of subs) {
    try {
      const aud = new URL(s.endpoint).origin
      const r = await fetch(s.endpoint, { method: 'POST', headers: { TTL: '3600', Urgency: 'normal', Authorization: `vapid t=${await jwt(env, aud)}, k=${env.VAPID_PUBLIC}`, 'Content-Length': '0' } })
      if (r.status === 404 || r.status === 410) await run(env.DB, 'DELETE FROM push_subs WHERE id=?', s.id)
      else if (r.ok) n++
    } catch { /* 無視 */ }
  }
  return n
}
