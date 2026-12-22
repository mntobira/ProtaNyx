const enc = new TextEncoder()
const b64u = (buf: ArrayBuffer | Uint8Array) => {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''
  for (const b of u) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const unb64u = (s: string) => {
  const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); const u = new Uint8Array(t.length)
  for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u
}
const safeEq = (a: string, b: string) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0 }

const ITER = 100000 // Workers の PBKDF2 上限
async function pbkdf2(pw: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits'])
  return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, key, 256))
}
export async function hashPassword(pw: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2$${ITER}$${b64u(salt)}$${await pbkdf2(pw, salt, ITER)}`
}
export async function verifyPassword(pw: string, stored: string) {
  const [alg, it, salt, hash] = stored.split('$'); if (alg !== 'pbkdf2') return false
  return safeEq(await pbkdf2(pw, unb64u(salt), Number(it)), hash)
}
async function hmac(data: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)))
}
export async function signToken(payload: Record<string, unknown>, secret: string) {
  const body = b64u(enc.encode(JSON.stringify(payload))); return `${body}.${await hmac(body, secret)}`
}
export async function verifyToken(tok: string, secret: string): Promise<any | null> {
  const [body, sig] = (tok || '').split('.'); if (!body || !sig) return null
  if (!safeEq(await hmac(body, secret), sig)) return null
  try { const p = JSON.parse(new TextDecoder().decode(unb64u(body))); return p.exp > Date.now() / 1000 ? p : null } catch { return null }
}
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function randomCode(len = 8) {
  const u = crypto.getRandomValues(new Uint8Array(len)); let s = ''
  for (const b of u) s += ALPHA[b % ALPHA.length]; return s.slice(0, 4) + '-' + s.slice(4)
}
