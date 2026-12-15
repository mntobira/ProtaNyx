// Google の ID トークン検証（ライブラリなし・Web Crypto のみ。Workers と Node 22 の両方で動く）
const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
const ISS = ['https://accounts.google.com', 'accounts.google.com']
let cache: { at: number; keys: any[] } | null = null

const unb64u = (s: string) => { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u }
const jsonOf = (s: string) => JSON.parse(new TextDecoder().decode(unb64u(s)))

async function keys(force = false) {
  if (!force && cache && Date.now() - cache.at < 3600_000) return cache.keys
  const r = await fetch(JWKS_URL); if (!r.ok) throw new Error('jwks')
  cache = { at: Date.now(), keys: ((await r.json()) as any).keys || [] }
  return cache.keys
}

export type GoogleId = { sub: string; email: string }
export type GoogleResult = { ok: true; id: GoogleId } | { ok: false; error: 'invalid' | 'expired' | 'aud' | 'nonce' | 'unverified' | 'unavailable' }

export async function verifyGoogleIdToken(token: string, clientId: string, nonce: string): Promise<GoogleResult> {
  try {
    const [h, p, sig] = String(token || '').split('.'); if (!h || !p || !sig) return { ok: false, error: 'invalid' }
    const head = jsonOf(h), pay = jsonOf(p)
    if (head.alg !== 'RS256') return { ok: false, error: 'invalid' }
    let jwk = (await keys()).find(k => k.kid === head.kid)
    if (!jwk) jwk = (await keys(true)).find(k => k.kid === head.kid)
    if (!jwk) return { ok: false, error: 'invalid' }
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    const okSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(sig), new TextEncoder().encode(h + '.' + p))
    if (!okSig) return { ok: false, error: 'invalid' }
    if (!ISS.includes(pay.iss)) return { ok: false, error: 'invalid' }
    if (pay.aud !== clientId) return { ok: false, error: 'aud' }
    if (!(pay.exp > Date.now() / 1000)) return { ok: false, error: 'expired' }
    if (!nonce || pay.nonce !== nonce) return { ok: false, error: 'nonce' }
    if (pay.email_verified !== true && pay.email_verified !== 'true') return { ok: false, error: 'unverified' }
    if (!pay.sub || !pay.email) return { ok: false, error: 'invalid' }
    return { ok: true, id: { sub: String(pay.sub), email: String(pay.email).toLowerCase() } }
  } catch { return { ok: false, error: 'unavailable' } }
}
export const _resetGoogleCache = () => { cache = null }
