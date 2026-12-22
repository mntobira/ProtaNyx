import { Hono } from 'hono'
import type { Env, User } from '../types'
import { body, endSession, ipOf, startSession, str, currentUser } from '../lib/guard'
import { hashPassword, verifyPassword } from '../lib/crypto'
import { all, limit, one, run } from '../lib/db'
import { nickname } from '../lib/names'
import { PLANS } from '../lib/plans'
import { verifyFirebaseIdToken } from '../lib/firebase'
import { allowedEmails } from '../lib/members'

export const auth = new Hono<Env>()
const emailOk = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) && e.length <= 254
export const publicUser = (u: User) => ({ id: u.id, role: u.role, name: u.name, email: u.email, plan: u.plan, planLabel: PLANS[u.plan].label, handle: u.handle, onboarded: !!u.onboarded, google: !!u.google_sub })

// 画面に渡す公開設定。Firebaseのウェブ用設定は公開してよい値（秘密ではない）。3つそろったときだけ有効
export const firebaseCfg = (e: any) => (e.FIREBASE_API_KEY && e.FIREBASE_AUTH_DOMAIN && e.FIREBASE_PROJECT_ID ? { apiKey: e.FIREBASE_API_KEY, authDomain: e.FIREBASE_AUTH_DOMAIN, projectId: e.FIREBASE_PROJECT_ID, ...(e.FIREBASE_APP_ID ? { appId: e.FIREBASE_APP_ID } : {}) } : null)
// コーチとしてGoogleで入れるメール（1つだけ）。環境変数 COACH_GOOGLE_EMAIL。未設定なら、Googleでコーチは入れない
export const coachEmail = (e: any) => { const v = String(e.COACH_GOOGLE_EMAIL || '').trim().toLowerCase(); return emailOk(v) ? v : '' }
auth.get('/config', c => c.json({ ok: true, demo: c.env.DEMO_MODE === '1', firebase: firebaseCfg(c.env) }))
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
  // 体験用アカウント（@quest.demo）は、DEMO_MODE=1 のときだけパスワードで入れる。本番では、データが残っていても入れない
  if (/@quest\.demo$/i.test(u.email) && c.env.DEMO_MODE !== '1') return c.json({ ok: false, error: 'invalid' }, 401)
  if (u.role === 'client' && u.contract_status && u.contract_status !== 'active') return c.json({ ok: false, error: 'contract' }, 403)
  // コーチのGoogleメールが指定され、Googleログインも使えるときは、コーチはGoogleだけで入る（パスワードでは入れない）
  if (u.role === 'coach' && coachEmail(c.env) && firebaseCfg(c.env)) return c.json({ ok: false, error: 'coach_google' }, 403)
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

// ---------- Googleログイン（Firebase Authentication・契約中のクライアントだけ） ----------
// 画面が Firebase SDK で Google にログイン → ID トークンをここへ送る → 署名・宛先・期限・メール確認・Google経由を検証
// → すでに登録された「契約中」のユーザーにだけ紐づけてセッションを発行（自動登録はしない）
auth.post('/auth/google', async c => {
  const fb = firebaseCfg(c.env); if (!fb) return c.json({ ok: false, error: 'disabled' }, 404)
  const b = await body(c), db = c.env.DB
  if (!(await limit(db, `glogin:ip:${ipOf(c)}`, 20, 600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const r = await verifyFirebaseIdToken(typeof b.credential === 'string' ? b.credential.slice(0, 4000) : '', fb.projectId)
  if (!r.ok) return c.json({ ok: false, error: r.error === 'unavailable' ? 'unavailable' : 'invalid' }, r.error === 'unavailable' ? 503 : 401)
  const sub = r.id.uid, email = r.id.email
  // コーチ：指定されたメールのときだけ。ほかのGoogleアカウントは、コーチにはなれない
  if (coachEmail(c.env) && email === coachEmail(c.env)) {
    let k = await one<User>(db, "SELECT * FROM users WHERE google_sub=? AND role='coach'", sub)
    if (!k) {
      const mine = await one<User>(db, "SELECT * FROM users WHERE role='coach' AND lower(email)=?", email)
      if (mine && mine.google_sub && mine.google_sub !== sub) return c.json({ ok: false, error: 'contract' }, 403)
      k = mine
    }
    if (!k) {
      // まだコーチがいなければ作る。1人だけいる未紐づけのコーチ（体験用など）は、この人に引き継ぐ
      const coaches = await all<User>(db, "SELECT * FROM users WHERE role='coach'")
      const lonely = coaches.length === 1 && !coaches[0].google_sub ? coaches[0] : null
      const nopw = await hashPassword(crypto.randomUUID() + crypto.randomUUID())
      if (lonely) { await run(db, 'UPDATE users SET email=?, pass_hash=? WHERE id=?', email, nopw, lonely.id); k = { ...lonely, email, pass_hash: nopw } }
      else if (!coaches.length) {
        // 先にお客様として入っていたメールをコーチにした場合は、そのアカウントをコーチに切り替える
        const same = await one<User>(db, 'SELECT * FROM users WHERE lower(email)=?', email)
        if (same) await run(db, "UPDATE users SET role='coach', coach_id=NULL, onboarded=1, pass_hash=? WHERE id=?", nopw, same.id)
        const ins = same ? null : await run(db, 'INSERT INTO users (role,email,name,pass_hash,plan,onboarded) VALUES (?,?,?,?,?,1)', 'coach', email, '谷 涼介', nopw, 'premium')
        k = await one<User>(db, 'SELECT * FROM users WHERE id=?', same ? same.id : ins?.meta.last_row_id)
      } else return c.json({ ok: false, error: 'contract' }, 403)
    }
    if (!k) return c.json({ ok: false, error: 'invalid' }, 500)
    if (!k.google_sub) await run(db, 'UPDATE users SET google_sub=? WHERE id=? AND google_sub IS NULL', sub, k.id)
    await startSession(c, k)
    return c.json({ ok: true, user: publicUser(k) })
  }
  // 紐づけ済み（sub）を最優先。なければ、コーチが登録した契約メール（なければ登録メール）と一致する人
  let u = await one<User>(db, "SELECT * FROM users WHERE google_sub=? AND role='client'", sub)
  if (!u) {
    const cand = await one<User>(db, "SELECT * FROM users WHERE role='client' AND (lower(contract_email)=? OR (contract_email IS NULL AND lower(email)=?))", email, email)
    if (cand && cand.google_sub && cand.google_sub !== sub) return c.json({ ok: false, error: 'contract' }, 403)
    u = cand
  }
  // 許可したメール（members.ts）は、登録がなくても最初のログインでアカウントを作る
  if (!u && allowedEmails(c.env).includes(email)) {
    if (await one(db, 'SELECT id FROM users WHERE lower(email)=?', email)) return c.json({ ok: false, error: 'contract' }, 403)
    const coach = await one<{ id: number }>(db, "SELECT id FROM users WHERE role='coach' ORDER BY id LIMIT 1")
    const ins = await run(db, 'INSERT INTO users (role,email,name,pass_hash,plan,coach_id,google_sub) VALUES (?,?,?,?,?,?,?)', 'client', email, r.id.name || email.split('@')[0], await hashPassword(crypto.randomUUID() + crypto.randomUUID()), 'premium', coach?.id ?? null, sub)
    await run(db, 'UPDATE users SET handle=? WHERE id=?', nickname(ins.meta.last_row_id), ins.meta.last_row_id)
    u = await one<User>(db, 'SELECT * FROM users WHERE id=?', ins.meta.last_row_id)
  }
  // 許可メールを、パスワードで先に登録していた場合は、Googleで本人確認できた時点でそのパスワードを無効にする
  if (u && !u.google_sub && allowedEmails(c.env).includes(email)) {
    u.pass_hash = await hashPassword(crypto.randomUUID() + crypto.randomUUID())
    await run(db, 'UPDATE users SET pass_hash=? WHERE id=?', u.pass_hash, u.id)
  }
  if (!u || (u.contract_status && u.contract_status !== 'active')) return c.json({ ok: false, error: 'contract' }, 403)
  if (!u.google_sub) { await run(db, 'UPDATE users SET google_sub=? WHERE id=? AND google_sub IS NULL', sub, u.id); u.google_sub = sub }
  await startSession(c, u)
  return c.json({ ok: true, user: publicUser(u) })
})
