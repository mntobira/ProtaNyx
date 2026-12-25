// メンバー同士のチャットと、タスク具体化AI。ログインしていれば、役割・プランに関係なく使う
import { Hono } from 'hono'
import type { Env, User } from '../types'
import { body, currentUser, secretOf, str } from '../lib/guard'
import { all, limit, one, run } from '../lib/db'
import { isMember } from '../lib/members'
import { concretize, hasPass } from '../lib/concretize'
import { judge } from '../lib/ai'
import { askWhens } from '../lib/tools'
import { weekStartOf } from '../lib/dates'
import { PLANS } from '../lib/plans'
import { pushTo } from '../lib/push'

export const dm = new Hono<Env>()
dm.use('*', async (c, next) => {
  const u = await currentUser(c)
  if (!u) return c.json({ ok: false, error: 'unauthorized' }, 401)
  c.set('user', u); await next()
})
const canPlan = (u: User) => u.role === 'client' && PLANS[u.plan].app
const whens = () => askWhens().map(w => ({ k: w.k, label: w.label }))

const peer = async (c: any, id: number) => {
  const u = c.get('user') as User
  if (!isMember(c.env, u) || id === u.id) return null
  const p = await one<User>(c.env.DB, 'SELECT * FROM users WHERE id=?', id)
  return p && isMember(c.env, p) ? p : null
}

dm.get('/people', async c => {
  const u = c.get('user'), db = c.env.DB, member = isMember(c.env, u)
  const users = member ? await all<User>(db, 'SELECT * FROM users WHERE id!=? ORDER BY id LIMIT 500', u.id) : []
  const last = member ? await all<any>(db, 'SELECT from_id, to_id, body, created_at, is_read FROM dm_messages WHERE from_id=? OR to_id=? ORDER BY id DESC LIMIT 500', u.id, u.id) : []
  const people = users.filter(p => isMember(c.env, p)).map(p => {
    const l = last.find(m => m.from_id === p.id || m.to_id === p.id)
    return { id: p.id, name: p.name, coach: p.role === 'coach', last: l?.body || '', at: l?.created_at || '', unread: last.filter(m => m.from_id === p.id && m.to_id === u.id && !m.is_read).length }
  }).sort((a, b) => b.at.localeCompare(a.at))
  return c.json({ ok: true, me: { id: u.id, name: u.name, role: u.role }, member, people, canPlan: canPlan(u), whens: canPlan(u) ? whens() : [] })
})

dm.get('/unread', async c => {
  const u = c.get('user'), db = c.env.DB
  if (!isMember(c.env, u)) return c.json({ ok: true, n: 0, from: '' })
  const r = await one<{ n: number; from: string | null }>(db, 'SELECT COUNT(*) n, (SELECT x.name FROM dm_messages m JOIN users x ON x.id=m.from_id WHERE m.to_id=? AND m.is_read=0 ORDER BY m.id DESC LIMIT 1) AS "from" FROM dm_messages WHERE to_id=? AND is_read=0', u.id, u.id)
  return c.json({ ok: true, n: r?.n || 0, from: r?.from || '' })
})

// タスク具体化AI（自分だけ。だれにも送らない）
dm.post('/ai', async c => {
  const u = c.get('user'), text = str((await body(c)).text, 200)
  if (!text) return c.json({ ok: false, error: 'empty' }, 422)
  if (!(await limit(c.env.DB, `dmai:${u.id}`, 20, 60))) return c.json({ ok: false, error: 'too_many' }, 429)
  secretOf(c)
  return c.json({ ok: true, ...(await concretize(c.env, u.id, text, 'task')) })
})
// 具体化した案を、そのまま自分の予定に入れる
dm.post('/ai/plan', async c => {
  const u = c.get('user'), db = c.env.DB, b = await body(c), title = str(b.title, 80), w = askWhens().find(x => x.k === b.when)
  if (!canPlan(u)) return c.json({ ok: false, error: 'forbidden' }, 403)
  if (!w || title.length < 4) return c.json({ ok: false, error: 'invalid' }, 422)
  if (judge(title).level === 'vague') return c.json({ ok: false, error: 'vague' }, 422)
  const week = weekStartOf(w.at.slice(0, 10))
  if (((await one<{ c: number }>(db, 'SELECT COUNT(*) c FROM actions WHERE user_id=? AND week_start=?', u.id, week))?.c || 0) >= 7) return c.json({ ok: false, error: 'week_full' }, 422)
  const minutes = Math.min(240, Math.max(5, Math.round(Number(b.minutes)) || 15))
  await run(db, 'INSERT INTO actions (user_id,week_start,title,minutes,place,scheduled_at) VALUES (?,?,?,?,?,?)', u.id, week, title, minutes, '自宅', w.at)
  return c.json({ ok: true, at: w.at })
})

// 会話の中身。after より新しいものだけ。開いた側の未読は既読にする
dm.get('/with/:id', async c => {
  const u = c.get('user'), db = c.env.DB, p = await peer(c, Number(c.req.param('id'))), after = Math.max(0, Math.floor(Number(c.req.query('after'))) || 0)
  if (!p) return c.json({ ok: false, error: 'not_found' }, 404)
  const rows = await all<any>(db, 'SELECT id, from_id, body, cid, is_read, created_at FROM dm_messages WHERE ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?)) AND id>? ORDER BY id DESC LIMIT 100', u.id, p.id, p.id, u.id, after)
  if (rows.some(m => m.from_id === p.id && !m.is_read)) await run(db, 'UPDATE dm_messages SET is_read=1 WHERE from_id=? AND to_id=? AND is_read=0', p.id, u.id)
  const readUpTo = (await one<{ m: number | null }>(db, 'SELECT MAX(id) m FROM dm_messages WHERE from_id=? AND to_id=? AND is_read=1', u.id, p.id))?.m || 0
  return c.json({ ok: true, name: p.name, messages: rows.reverse(), readUpTo })
})
// 送る。抽象的なタスクは送らずに返し、具体的な案を付ける
dm.post('/with/:id', async c => {
  const u = c.get('user'), db = c.env.DB, b = await body(c), text = str(b.body, 800), p = await peer(c, Number(c.req.param('id')))
  const cid = /^[A-Za-z0-9_-]{8,40}$/.test(String(b.cid || '')) ? String(b.cid) : null
  if (!p) return c.json({ ok: false, error: 'not_found' }, 404)
  if (!text) return c.json({ ok: false, error: 'empty' }, 422)
  if (cid) { const dup = await one<{ id: number }>(db, 'SELECT id FROM dm_messages WHERE from_id=? AND cid=?', u.id, cid); if (dup) return c.json({ ok: true, id: dup.id, dup: true }) }
  if (!(await limit(db, `dm:${u.id}`, 30, 60))) return c.json({ ok: false, error: 'too_many' }, 429)
  // 長い文（200字超）は相談や報告とみなして、判定しない
  if (text.length <= 200 && !(await hasPass(secretOf(c), u.id, text, b.pass))) {
    const r = await concretize(c.env, u.id, text, 'message')
    if (r.kind === 'vague') return c.json({ ok: false, error: 'vague', reason: r.reason, suggestions: r.suggestions, by: r.by }, 422)
  }
  const r = await run(db, 'INSERT INTO dm_messages (from_id,to_id,body,cid) VALUES (?,?,?,?)', u.id, p.id, text, cid)
  try { await pushTo(c.env, p.id, { title: `${u.name}さんからメッセージ`, body: text, url: `/talk#${u.id}`, tag: `dm${u.id}` }) } catch { /* 通知の失敗で送信は止めない */ }
  return c.json({ ok: true, id: r.meta.last_row_id })
})
