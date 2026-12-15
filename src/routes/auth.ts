import { Hono } from 'hono'
import type { Env, User } from '../types'
import { body, endSession, ipOf, startSession, str, currentUser } from '../lib/guard'
import { hashPassword, verifyPassword } from '../lib/crypto'
import { limit, one, run } from '../lib/db'
import { nickname } from '../lib/names'
import { PLANS } from '../lib/plans'
import { verifyGoogleIdToken } from '../lib/google'
import { signToken, verifyToken } from '../lib/crypto'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { isSecure, secretOf } from '../lib/guard'

export const auth = new Hono<Env>()
const emailOk = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) && e.length <= 254
export const publicUser = (u: User) => ({ id: u.id, role: u.role, name: u.name, email: u.email, plan: u.plan, planLabel: PLANS[u.plan].label, handle: u.handle, onboarded: !!u.onboarded })

auth.get('/config', c => c.json({ ok: true, demo: c.env.DEMO_MODE === '1', google: c.env.GOOGLE_CLIENT_ID || null }))
auth.get('/me', async c => { const u = await currentUser(c); return u ? c.json({ ok: true, user: publicUser(u) }) : c.json({ ok: false, error: 'unauthorized' }, 401) })

auth.post('/auth/login', async c => {
  const b = await body(c), email = str(b.email, 254).toLowerCase(), pw = typeof b.password === 'string' ? b.password.slice(0, 200) : ''
  const db = c.env.DB
  if (!(await limit(db, `login:ip:${ipOf(c)}`, 20, 600)) || !(await limit(db, `login:em:${email}`, 8, 600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const u = await one<User>(db, 'SELECT * FROM users WHERE email=?', email)
  // ユーザーの有無でタイミングが変わらないよう、常に検証を行う
  const dummy = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
  const ok = await verifyPassword(pw, u ? u.pass_hash : dummy)
  if (!u || !ok) return c.json({ ok: false, error: 'invalid' }, 401)
  if (u.role === 'client' && u.contract_status && u.contract_status !== 'active') return c.json({ ok: false, error: 'contract' }, 403)
  await startSession(c, u)
  return c.json({ ok: true, user: publicUser(u) })
})

auth.post('/auth/register', async c => {
  const b = await body(c), db = c.env.DB
  const code = str(b.code, 20).toUpperCase(), name = str(b.name, 40), email = str(b.email, 254).toLowerCase(), pw = typeof b.password === 'string' ? b.password.slice(0, 200) : ''
  if (!(await limit(db, `reg:ip:${ipOf(c)}`, 10, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  if (!name) return c.json({ ok: false, error: 'name' }, 422)
  if (!emailOk(email)) return c.json({ ok: false, error: 'email' }, 422)
  if (pw.length < 8) return c.json({ ok: false, error: 'password' }, 422)
  const inv = await one<any>(db, 'SELECT * FROM invites WHERE code=?', code)
  if (!inv || inv.used_by) return c.json({ ok: false, error: 'code' }, 422)
  if (await one(db, 'SELECT id FROM users WHERE email=?', email)) return c.json({ ok: false, error: 'exists' }, 409)
  const coach = await one<{ id: number }>(db, "SELECT id FROM users WHERE role='coach' ORDER BY id LIMIT 1")
  const r = await run(db, 'INSERT INTO users (role,email,name,pass_hash,plan,coach_id,handle) VALUES (?,?,?,?,?,?,?)', 'client', email, name, await hashPassword(pw), inv.plan, coach?.id ?? null, null)
  const id = r.meta.last_row_id
  await run(db, 'UPDATE users SET handle=? WHERE id=?', nickname(id), id)
  if (coach) await run(db, "INSERT INTO messages (user_id,sender_role,body,auto,is_read) VALUES (?,'coach',?,1,0)", id, `${name}さん、はじめまして。コーチの谷です。ここから、いつでも気軽にメッセージを送ってください。まずは「どんな自分になりたいか」を、ひとことで教えてもらえるとうれしいです。`)
  const claimed = await run(db, 'UPDATE invites SET used_by=?, used_at=? WHERE code=? AND used_by IS NULL', id, new Date().toISOString(), code)
  if (!claimed.meta.changes) { await run(db, 'DELETE FROM users WHERE id=?', id); return c.json({ ok: false, error: 'code' }, 422) }
  const u = (await one<User>(db, 'SELECT * FROM users WHERE id=?', id))!
  await startSession(c, u)
  return c.json({ ok: true, user: publicUser(u) })
})

auth.post('/auth/logout', c => { endSession(c); return c.json({ ok: true }) })

// 初回のコーチ作成（本番用）。SETUP_KEY が設定され、コーチが未登録のときだけ有効
auth.post('/setup', async c => {
  const b = await body(c), db = c.env.DB
  if (!c.env.SETUP_KEY || c.env.SETUP_KEY.length < 12) return c.json({ ok: false, error: 'disabled' }, 404)
  if (!(await limit(db, `setup:${ipOf(c)}`, 5, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  if (str(b.key, 200) !== c.env.SETUP_KEY) return c.json({ ok: false, error: 'forbidden' }, 403)
  if (await one(db, "SELECT id FROM users WHERE role='coach' LIMIT 1")) return c.json({ ok: false, error: 'already' }, 409)
  const email = str(b.email, 254).toLowerCase(), name = str(b.name, 40), pw = typeof b.password === 'string' ? b.password : ''
  if (!emailOk(email) || !name || pw.length < 10) return c.json({ ok: false, error: 'invalid' }, 422)
  await run(db, 'INSERT INTO users (role,email,name,pass_hash,plan,onboarded) VALUES (?,?,?,?,?,1)', 'coach', email, name, await hashPassword(pw), 'premium')
  return c.json({ ok: true })
})

// ---------- Googleログイン（契約中のクライアントだけ） ----------
// 1) nonce を発行（短命の署名付きクッキーにも入れる）  2) 画面が Google から ID トークンを受け取り、ここへ送る
// 3) 署名・宛先・期限・nonce・メール確認を検証  4) すでに登録された「契約中」のユーザーにだけ紐づけてセッションを発行（自動登録はしない）
auth.get('/auth/google/nonce', async c => {
  if (!c.env.GOOGLE_CLIENT_ID) return c.json({ ok: false, error: 'disabled' }, 404)
  const n = crypto.randomUUID().replace(/-/g, '')
  setCookie(c, 'qc_n', await signToken({ n, exp: Math.floor(Date.now() / 1000) + 600 }, secretOf(c)), { httpOnly: true, sameSite: 'Lax', secure: isSecure(c), path: '/api/auth', maxAge: 600 })
  return c.json({ ok: true, nonce: n })
})
auth.post('/auth/google', async c => {
  const cid = c.env.GOOGLE_CLIENT_ID; if (!cid) return c.json({ ok: false, error: 'disabled' }, 404)
  const b = await body(c), db = c.env.DB
  if (!(await limit(db, `glogin:ip:${ipOf(c)}`, 20, 600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const ck = getCookie(c, 'qc_n'), p = ck ? await verifyToken(ck, secretOf(c)) : null
  const nonce = str(b.nonce, 80); deleteCookie(c, 'qc_n', { path: '/api/auth' })
  if (!p || !nonce || p.n !== nonce) return c.json({ ok: false, error: 'nonce' }, 400)
  const r = await verifyGoogleIdToken(typeof b.credential === 'string' ? b.credential.slice(0, 4000) : '', cid, nonce)
  if (!r.ok) return c.json({ ok: false, error: r.error === 'unavailable' ? 'unavailable' : 'invalid' }, r.error === 'unavailable' ? 503 : 401)
  const { sub, email } = r.id
  // 紐づけ済み（sub）を最優先。なければ、コーチが登録した契約メール（なければ登録メール）と一致する人
  let u = await one<User>(db, "SELECT * FROM users WHERE google_sub=? AND role='client'", sub)
  if (!u) {
    const cand = await one<User>(db, "SELECT * FROM users WHERE role='client' AND (lower(contract_email)=? OR (contract_email IS NULL AND lower(email)=?))", email, email)
    if (cand && cand.google_sub && cand.google_sub !== sub) return c.json({ ok: false, error: 'contract' }, 403)
    u = cand
  }
  if (!u || (u.contract_status && u.contract_status !== 'active')) return c.json({ ok: false, error: 'contract' }, 403)
  if (!u.google_sub) await run(db, 'UPDATE users SET google_sub=? WHERE id=? AND google_sub IS NULL', sub, u.id)
  await startSession(c, u)
  return c.json({ ok: true, user: publicUser(u) })
})
