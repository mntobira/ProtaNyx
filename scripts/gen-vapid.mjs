// 通知用の鍵（VAPID）を作る。実行するたびに新しい鍵ができる。
//   node scripts/gen-vapid.mjs            → 画面に表示（環境変数にそのまま貼れる形）
//   node scripts/gen-vapid.mjs --json     → JSONで表示
// 秘密鍵（VAPID_PRIVATE_JWK）は、Vercelの環境変数だけに入れる。コード・README・チャット・メールには貼らない。
import { generateKeyPairSync, randomBytes } from 'node:crypto'
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const j = privateKey.export({ format: 'jwk' })
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url')
const jwk = JSON.stringify({ kty: 'EC', crv: 'P-256', x: j.x, y: j.y, d: j.d })
const cron = randomBytes(24).toString('base64url')
if (process.argv.includes('--json')) console.log(JSON.stringify({ VAPID_PUBLIC: pub, VAPID_PRIVATE_JWK: jwk, CRON_SECRET: cron }, null, 2))
else {
  console.log('# 次の3つを Vercel の Environment Variables に入れます（Production）。')
  console.log('# VAPID_PRIVATE_JWK と CRON_SECRET は秘密です。この画面以外に残さないでください。\n')
  console.log(`VAPID_PUBLIC=${pub}`)
  console.log(`VAPID_PRIVATE_JWK=${jwk}`)
  console.log(`CRON_SECRET=${cron}`)
  console.log('\n# あわせて必要（秘密ではない）')
  console.log('# VAPID_SUBJECT=mailto:あなたのメールアドレス')
  console.log('# PUBLIC_URL=https://あなたのURL')
}
void publicKey
