import { Hono } from 'hono'
import appHtml from './pages/app.html?raw'
import coachHtml from './pages/coach.html?raw'
import talkHtml from './pages/talk.html?raw'
import { dm } from './routes/dm'
import swJs from './pages/sw.js?raw'
import manifest from './pages/manifest.webmanifest?raw'
import type { Env } from './types'
import { auth } from './routes/auth'
import { client } from './routes/client'
import { coach } from './routes/coach'
import { body, csrf, ipOf, secureHeaders, str } from './lib/guard'
import { all, limit, one, run } from './lib/db'
import { buildIcs } from './lib/ics'
import { publicBase } from './lib/url'
import { addDays, localPlus, todayJ } from './lib/dates'
import { isPlan, plansScript } from './lib/plans'
import { runReminders } from './lib/tools'
import { pushReady } from './lib/push'
import { ensureVapid } from './lib/vapid'

const app = new Hono<Env>()
app.use('*', secureHeaders)
app.use('/api/*', csrf)
// 通知の鍵を用意する（失敗しても、通知以外は動かす）
app.use('/api/*', async (c, next) => { if (c.req.path !== '/api/config' && c.req.path !== '/api/health') try { await ensureVapid(c.env, new URL(c.req.url).origin) } catch (e) { console.error('vapid', e) } await next() })

app.get('/', c => c.html(appHtml))
app.get('/coach', c => c.html(coachHtml))
app.get('/talk', c => c.html(talkHtml))
app.get('/app', c => c.redirect('/'))
app.get('/login', c => c.redirect('/'))
app.get('/sw.js', c => c.body(swJs, 200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' }))
app.get('/manifest.webmanifest', c => c.body(manifest, 200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }))

// カレンダー購読フィード（推測不能なトークンのURL。Googleカレンダー等から購読できる）
app.get('/cal/:file', async c => {
  const t = c.req.param('file').replace(/\.ics$/, ''), db = c.env.DB
  if (!/^[a-z0-9]{16,40}$/.test(t)) return c.notFound()
  if (!(await limit(db, `cal:${ipOf(c)}`, 120, 3600))) return c.text('too many', 429)
  const u = await one<any>(db, "SELECT id,name,next_session_at,meet_url FROM users WHERE cal_token=? AND role='client' AND (contract_status IS NULL OR contract_status='active')", t)
  if (!u) return c.notFound()
  const today = todayJ(), mark: Record<string, string> = { approved: '✓ ', submitted: '… ', returned: '! ', planned: '' }
  const acts = await all<any>(db, 'SELECT id,title,minutes,place,scheduled_at,status FROM actions WHERE user_id=? AND scheduled_at>=? AND scheduled_at<? ORDER BY scheduled_at', u.id, addDays(today, -14) + 'T00:00', addDays(today, 45) + 'T00:00')
  const origin = publicBase(c).origin
  const items: any[] = acts.map(a => ({ ...a, summary: '★ ' + (mark[a.status] || '') + a.title }))
  if (u.next_session_at && u.next_session_at >= today) items.push({ id: u.id, uid: `quest-session-${u.id}`, title: 'コーチングセッション', summary: '【セッション】コーチング', minutes: 60, place: u.meet_url || 'オンライン', scheduled_at: u.next_session_at, desc: `コーチングセッション${u.meet_url ? '\n参加URL: ' + u.meet_url : ''}\nアプリ: ${origin}/` })
  return c.body(buildIcs(items, origin), 200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' })
})

app.get('/plans.js', c => c.body(plansScript(), 200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' }))

app.get('/api/health', c => c.json({ ok: true, service: 'quest-coaching', ts: new Date().toISOString() }))

// 定期実行の入口（Vercel Cron・外部の定期アクセス用）。CRON_SECRET（16文字以上）を Authorization: Bearer で送った時だけ動く。
// ふだんは「誰かがアプリを開いたとき」に通知を作る。これを5分おきに呼ぶと、誰も開いていなくても30分前などの通知が届く。
const sameSecret = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }
app.all('/api/cron/tick', async c => {
  if (c.req.method !== 'GET' && c.req.method !== 'POST') return c.json({ ok: false, error: 'method' }, 405)
  const sec = String(c.env.CRON_SECRET || '')
  if (sec.length < 16) return c.json({ ok: false, error: 'cron_disabled' }, 503)
  const got = (c.req.header('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!sameSecret(got, sec)) { await limit(c.env.DB, `cronbad:${ipOf(c)}`, 1000, 3600); return c.json({ ok: false, error: 'unauthorized' }, 401) }
  const made = await runReminders(c.env.DB, c.env)
  return c.json({ ok: true, made, push: pushReady(c.env), at: new Date().toISOString() })
})

// 体験申込（D1に保存）
app.post('/api/apply', async c => {
  const b = await body(c), db = c.env.DB
  if (!(await limit(db, `apply:${ipOf(c)}`, 5, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
  const name = str(b.name, 60), email = str(b.email, 254).toLowerCase(), memo = str(b.memo, 600)
  const plan = typeof b.plan === 'string' && (isPlan(b.plan) || b.plan === 'undecided') ? b.plan : 'undecided'
  if (!name || !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) return c.json({ ok: false, error: 'invalid' }, 422)
  await run(db, 'INSERT INTO applications (name,email,plan,memo) VALUES (?,?,?,?)', name, email, plan, memo || null)
  return c.json({ ok: true })
})

app.route('/api', auth)
app.route('/api/c', client)
app.route('/api/k', coach)
app.route('/api/dm', dm)

app.notFound(c => (c.req.path.startsWith('/api/') ? c.json({ ok: false, error: 'not_found' }, 404) : c.redirect('/')))
app.onError((e: any, c) => {
  if (e?.code === 'DB_NOT_CONFIGURED') return c.json({ ok: false, error: 'db_not_configured' }, 503)
  console.error(e)
  return c.json({ ok: false, error: 'server' }, 500)
})

export default app
