// 通知（Web Push）の鍵。環境変数 VAPID_PUBLIC / VAPID_PRIVATE_JWK があればそれを使う。
// なければサーバーで一度だけ作り、DBの settings に保存して使い回す（画面には公開鍵だけを返す）
import { one, run } from './db'
import { b64u } from './push'

let cached: { pub: string; jwk: string } | null = null
export async function ensureVapid(env: any, origin: string) {
  if (!env.PUBLIC_URL && !env.VAPID_SUBJECT && origin.startsWith('https://')) env.VAPID_SUBJECT = origin
  if (env.VAPID_PUBLIC || env.VAPID_PRIVATE_JWK || !env.DB) return
  if (!cached) {
    const get = () => one<{ v: string }>(env.DB, "SELECT v FROM settings WHERE k='vapid'")
    let row = await get()
    if (!row) {
      const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
      const pub = b64u((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer), jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey))
      await run(env.DB, "INSERT OR IGNORE INTO settings (k,v) VALUES ('vapid',?)", JSON.stringify({ pub, jwk }))
      row = await get()
    }
    cached = JSON.parse(row!.v)
  }
  env.VAPID_PUBLIC = cached!.pub; env.VAPID_PRIVATE_JWK = cached!.jwk
}
