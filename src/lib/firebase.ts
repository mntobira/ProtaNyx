// Firebase Authentication の ID トークン検証（ライブラリなし・Web Crypto のみ。Workers と Node 22 の両方で動く）
// 画面側は Firebase の公式SDKで Google にログインし、得られた ID トークンをここで検証する。
// 検証: 署名(RS256・Googleの公開鍵) / iss / aud(=プロジェクトID) / exp / iat / auth_time / メール確認済み / Google経由のログインか
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
let cache: { at: number; keys: any[] } | null = null

const unb64u = (s: string) => { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u }
const jsonOf = (s: string) => JSON.parse(new TextDecoder().decode(unb64u(s)))

async function keys(force = false) {
  if (!force && cache && Date.now() - cache.at < 3600_000) return cache.keys
  const r = await fetch(JWKS_URL); if (!r.ok) throw new Error('jwks')
  cache = { at: Date.now(), keys: ((await r.json()) as any).keys || [] }
  return cache.keys
}

export type FirebaseId = { uid: string; email: string; name: string }
export type FirebaseResult = { ok: true; id: FirebaseId } | { ok: false; error: 'invalid' | 'expired' | 'aud' | 'unverified' | 'provider' | 'stale' | 'unavailable' }

/** ログインしてから何秒以内のトークンを受け付けるか（使い回し・盗用の窓を短くする） */
export const MAX_AUTH_AGE = 600

export async function verifyFirebaseIdToken(token: string, projectId: string): Promise<FirebaseResult> {
  try {
    if (!projectId) return { ok: false, error: 'invalid' }
    const [h, p, sig] = String(token || '').split('.'); if (!h || !p || !sig) return { ok: false, error: 'invalid' }
    let head: any, pay: any
    try { head = jsonOf(h); pay = jsonOf(p); unb64u(sig) } catch { return { ok: false, error: 'invalid' } }
    if (head.alg !== 'RS256' || !head.kid) return { ok: false, error: 'invalid' }
    let jwk = (await keys()).find(k => k.kid === head.kid)
    if (!jwk) jwk = (await keys(true)).find(k => k.kid === head.kid)
    if (!jwk) return { ok: false, error: 'invalid' }
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    const okSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(sig), new TextEncoder().encode(h + '.' + p))
    if (!okSig) return { ok: false, error: 'invalid' }
    const now = Date.now() / 1000
    if (pay.iss !== 'https://securetoken.google.com/' + projectId) return { ok: false, error: 'invalid' }
    if (pay.aud !== projectId) return { ok: false, error: 'aud' }
    if (!(pay.exp > now)) return { ok: false, error: 'expired' }
    if (typeof pay.iat !== 'number' || pay.iat > now + 300) return { ok: false, error: 'invalid' }
    if (typeof pay.auth_time !== 'number' || pay.auth_time > now + 300) return { ok: false, error: 'invalid' }
    if (now - pay.auth_time > MAX_AUTH_AGE) return { ok: false, error: 'stale' }
    if (typeof pay.sub !== 'string' || !pay.sub || pay.sub.length > 128) return { ok: false, error: 'invalid' }
    if (pay.firebase?.sign_in_provider !== 'google.com') return { ok: false, error: 'provider' }
    if (!pay.email) return { ok: false, error: 'invalid' }
    if (pay.email_verified !== true && pay.email_verified !== 'true') return { ok: false, error: 'unverified' }
    return { ok: true, id: { uid: pay.sub, email: String(pay.email).toLowerCase(), name: String(pay.name || '').trim().slice(0, 40) } }
  } catch { return { ok: false, error: 'unavailable' } }
}
export const _resetFirebaseCache = () => { cache = null }
