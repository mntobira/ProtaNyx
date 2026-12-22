// 通知まわりの共通ルート（クライアント /api/c/push/*・コーチ /api/k/push/*）
// 認証（requireRole）は呼び出し側のルーターで済んでいる前提。CSRFは index.tsx の /api/* で確認済み。
import type { Hono } from 'hono'
import type { Env } from '../types'
import { body, str } from './guard'
import { all, limit, one, run } from './db'
import { endpointOk, keysOk, pushDeliver, pushReady } from './push'

export function mountPush(r: Hono<Env>, who: 'client' | 'coach') {
  // 状態：配信の準備ができているか、この人の登録端末の数
  r.get('/push/status', async c => {
    const u = c.get('user')
    const n = (await one<{ c: number }>(c.env.DB, 'SELECT COUNT(*) c FROM push_subs WHERE user_id=?', u.id))?.c || 0
    return c.json({ ok: true, ready: pushReady(c.env), key: c.env.VAPID_PUBLIC || null, devices: n })
  })
  r.get('/push/key', c => c.json({ ok: true, ready: pushReady(c.env), key: c.env.VAPID_PUBLIC || null }))
  r.post('/push/subscribe', async c => {
    const u = c.get('user'), b = await body(c)
    const ep = str(b.endpoint, 700), k = str(b.keys?.p256dh, 200), a = str(b.keys?.auth, 100)
    if (!endpointOk(ep) || !keysOk(k, a)) return c.json({ ok: false, error: 'invalid' }, 422)
    if (!(await limit(c.env.DB, `psub:${u.id}`, 30, 3600))) return c.json({ ok: false, error: 'too_many' }, 429)
    // 1人あたりの端末数に上限（古いものから消す）
    await run(c.env.DB, 'INSERT INTO push_subs (user_id,endpoint,p256dh,auth) VALUES (?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id, p256dh=excluded.p256dh, auth=excluded.auth', u.id, ep, k, a)
    await run(c.env.DB, 'DELETE FROM push_subs WHERE user_id=? AND id NOT IN (SELECT id FROM push_subs WHERE user_id=? ORDER BY id DESC LIMIT 5)', u.id, u.id)
    return c.json({ ok: true })
  })
  // この端末の登録だけを消す（ログアウト時・通知オフ時）。他の人の端末は消せない
  r.post('/push/unsubscribe', async c => {
    const u = c.get('user'), b = await body(c), ep = str(b.endpoint, 700)
    if (!ep) return c.json({ ok: false, error: 'invalid' }, 422)
    await run(c.env.DB, 'DELETE FROM push_subs WHERE user_id=? AND endpoint=?', u.id, ep)
    return c.json({ ok: true })
  })
  // テスト送信：自分の端末にだけ送る。端末ごとの結果（配信サービスの応答コード）を返す
  r.post('/push/test', async c => {
    const u = c.get('user')
    if (!pushReady(c.env)) return c.json({ ok: false, error: 'not_ready' }, 503)
    if (!(await limit(c.env.DB, `ptest:${u.id}`, 6, 600))) return c.json({ ok: false, error: 'too_many' }, 429)
    const res = await pushDeliver(c.env, u.id, { title: 'ProtaNyx', body: 'テスト通知です。この表示が出れば、通知の設定は完了です。', url: who === 'coach' ? '/coach' : '/', tag: 'test' })
    return c.json({ ok: true, sent: res.filter(x => x.ok).length, devices: res.map(x => ({ host: x.host, status: x.status, ok: x.ok, removed: !!x.removed })) })
  })
}
export const deviceCount = async (db: any, uid: number) => (await all<any>(db, 'SELECT id FROM push_subs WHERE user_id=?', uid)).length
