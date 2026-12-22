// 通知の設定を確認する。 npm run check:push
//   形式の確認：環境変数（または .dev.vars）の VAPID_* と CRON_SECRET が正しい形か、公開鍵と秘密鍵が対か
//   つながりの確認： node scripts/check-push.mjs --url=https://あなたのURL   （/api/health と、定期実行の入口を確認）
//                   定期実行の入口は CRON_SECRET を環境変数に入れて実行したときだけ確認する
import { readFileSync, existsSync } from 'node:fs'
const env = { ...process.env }
if (existsSync('.dev.vars')) for (const l of readFileSync('.dev.vars', 'utf8').split('\n')) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^"|"$/g, '') }
let bad = 0, warn = 0
const ok = (m) => console.log('OK  ', m), ng = (m) => { bad++; console.log('NG  ', m) }, wn = (m) => { warn++; console.log('注意', m) }
const pub = env.VAPID_PUBLIC || '', jwkS = env.VAPID_PRIVATE_JWK || ''
if (!pub && !jwkS) { wn('VAPID_PUBLIC / VAPID_PRIVATE_JWK が未設定です。通知は送られません（画面内のお知らせのみ）。') }
else {
  let pb = null; try { pb = Buffer.from(pub, 'base64url') } catch {}
  if (pb && pb.length === 65 && pb[0] === 4 && /^[A-Za-z0-9_-]+$/.test(pub)) ok('VAPID_PUBLIC の形（65バイト）') ; else ng('VAPID_PUBLIC は base64url の65バイト（先頭 04）である必要があります。scripts/gen-vapid.mjs の出力をそのまま貼ってください')
  let j = null; try { j = JSON.parse(jwkS) } catch {}
  if (!j) ng('VAPID_PRIVATE_JWK がJSONではありません。1行のまま、引用符を付けずに貼ってください')
  else {
    if (j.kty === 'EC' && j.crv === 'P-256' && j.d && j.x && j.y) ok('VAPID_PRIVATE_JWK の形（EC P-256）'); else ng('VAPID_PRIVATE_JWK は kty=EC, crv=P-256 で d・x・y を含む必要があります')
    if (pb && j.x && j.y) { const from = Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]); from.equals(pb) ? ok('公開鍵と秘密鍵が対になっている') : ng('公開鍵と秘密鍵が対になっていません（別々に作った鍵です）') }
  }
}
const sub = env.VAPID_SUBJECT || ''
if (/^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/\S+)$/.test(sub)) ok('VAPID_SUBJECT: ' + sub); else wn('VAPID_SUBJECT が未設定または形が違います（例 mailto:you@example.com）。Appleの配信サービスは、連絡先が不正だと受け付けないことがあります')
const url = env.PUBLIC_URL || ''
if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) ok('PUBLIC_URL: ' + url); else wn('PUBLIC_URL（https の固定URL）が未設定です。通知のリンクとカレンダー購読に使います')
const cs = env.CRON_SECRET || ''
if (!cs) wn('CRON_SECRET が未設定です。定期実行（時刻の通知）は動きません。アプリを開いたときだけ通知が作られます')
else if (cs.length < 16) ng('CRON_SECRET は16文字以上にしてください'); else ok('CRON_SECRET（' + cs.length + '文字）')
if (env.DEMO_MODE === '1') wn('DEMO_MODE=1 です。本番では 0 にして、体験用アカウントを隠してください')
const arg = process.argv.find(a => a.startsWith('--url='))
if (arg) {
  const base = arg.slice(6).replace(/\/+$/, '')
  try { const r = await fetch(base + '/api/health'); r.ok ? ok('/api/health ' + r.status) : ng('/api/health ' + r.status) } catch (e) { ng('つながりません: ' + e.message) }
  try { const m = await fetch(base + '/manifest.webmanifest').then(r => r.json()); m.display === 'standalone' ? ok('manifest: display=standalone（ホーム画面アプリとして開く）') : ng('manifest の display が standalone ではありません') } catch { ng('manifest を読めません') }
  try { const r = await fetch(base + '/sw.js'); r.ok && /push/.test(await r.text()) ? ok('/sw.js に通知の処理がある') : ng('/sw.js を確認できません') } catch { ng('/sw.js を読めません') }
  if (cs.length >= 16) { try { const r = await fetch(base + '/api/cron/tick', { headers: { authorization: 'Bearer ' + cs } }); const j = await r.json().catch(() => ({})); r.ok && j.ok ? ok('定期実行の入口 OK（作った通知 ' + j.made + '件・push=' + j.push + '）') : ng('定期実行の入口 ' + r.status + ' ' + JSON.stringify(j) + '（Vercelの CRON_SECRET と同じ値か確認）') } catch (e) { ng('定期実行の入口につながりません') } }
  else wn('CRON_SECRET を環境変数に入れて実行すると、定期実行の入口も確認します')
}
console.log(bad ? `\n${bad}件の問題があります。` : warn ? `\n問題はありません（注意 ${warn}件）。` : '\nすべてOKです。')
process.exit(bad ? 1 : 0)
