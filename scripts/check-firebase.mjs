// Firebaseログインの設定チェック。値は表示しない（秘密ではないが、念のため先頭だけ）。
// 使い方:  node scripts/check-firebase.mjs            （.dev.vars を読む）
//          FIREBASE_API_KEY=... FIREBASE_AUTH_DOMAIN=... FIREBASE_PROJECT_ID=... node scripts/check-firebase.mjs --online
//   --online を付けると、Firebase側の設定（Google有効か・承認済みドメイン）を公開APIで確認する
import { existsSync, readFileSync } from 'node:fs'
const env = { ...process.env }
if (existsSync('.dev.vars')) for (const l of readFileSync('.dev.vars', 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, '') }
const online = process.argv.includes('--online'), domainArg = process.argv.find(a => a.startsWith('--domain='))?.slice(9)
let bad = 0, warn = 0
const ok = (m) => console.log('OK  ', m), ng = (m) => { bad++; console.log('NG  ', m) }, wn = (m) => { warn++; console.log('注意', m) }
const k = env.FIREBASE_API_KEY || '', d = env.FIREBASE_AUTH_DOMAIN || '', p = env.FIREBASE_PROJECT_ID || '', a = env.FIREBASE_APP_ID || ''
if (!k && !d && !p) { console.log('FIREBASE_* が未設定です。未設定のあいだは、Googleログインのボタンは出ません（パスワードログインだけ）。'); process.exit(0) }
;/^AIza[0-9A-Za-z_\-]{35}$/.test(k) ? ok('FIREBASE_API_KEY の形式') : ng('FIREBASE_API_KEY は「AIza」で始まる39文字です（Firebase設定の apiKey）')
;/^[a-z0-9\-]+\.(firebaseapp\.com|web\.app)$/.test(d) || /^[a-z0-9.\-]+\.[a-z]{2,}$/.test(d) ? ok('FIREBASE_AUTH_DOMAIN の形式 ' + d) : ng('FIREBASE_AUTH_DOMAIN は「プロジェクトID.firebaseapp.com」の形です（https:// は付けない）')
;/^[a-z][a-z0-9\-]{4,29}$/.test(p) ? ok('FIREBASE_PROJECT_ID の形式 ' + p) : ng('FIREBASE_PROJECT_ID は小文字・数字・ハイフンです（Firebase設定の projectId）')
if (d.endsWith('.firebaseapp.com') && d.split('.')[0] !== p) wn('認証ドメインとプロジェクトIDが一致しません。独自ドメインを使っているなら問題ありません')
a ? (/^1:\d+:web:[0-9a-f]+$/.test(a) ? ok('FIREBASE_APP_ID の形式') : wn('FIREBASE_APP_ID の形式が違うようです（任意の項目）')) : console.log('--   FIREBASE_APP_ID は未設定（任意）')
const ce = (env.COACH_GOOGLE_EMAIL || '').trim().toLowerCase()
if (!ce) wn('COACH_GOOGLE_EMAIL が未設定です。設定するまで、Googleでコーチとして入ることはできません（コーチはパスワードのままです）')
else if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(ce)) ng('COACH_GOOGLE_EMAIL の形式が違います')
else { ok('COACH_GOOGLE_EMAIL: ' + ce.replace(/^(.).*(@.*)$/, '$1***$2')); if (/@(gmai|gmial|gmail\.co|gamil)\./.test(ce) || /@gmai\.com$/.test(ce)) wn('綴りが違うかもしれません（gmail.com では？）') }
if (env.DEMO_MODE === '1') wn('DEMO_MODE=1 です。本番（モニター配布）では DEMO_MODE=0 にして、体験用アカウントを隠してください')
if (online && !bad) {
  try {
    const r = await fetch(`https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=${encodeURIComponent(k)}`)
    const j = await r.json().catch(() => ({}))
    if (!r.ok) ng(`Firebaseに問い合わせできませんでした（${r.status} ${j?.error?.message || ''}）。APIキーが違う、または Authentication がまだ有効化されていません`)
    else {
      // getProjectConfig には有効なログイン方法が載らないため、Googleの認証URLを作れるかで確かめる
      const a2 = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${encodeURIComponent(k)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(domainArg ? { Referer: `https://${domainArg}/` } : {}) }, body: JSON.stringify({ providerId: 'google.com', continueUri: 'http://localhost' }) })
      const j2 = await a2.json().catch(() => ({}))
      a2.ok && j2.authUri ? ok('Googleログインが有効になっています') : ng(`Googleログインを確認できません（${j2?.error?.message || a2.status}）。Authentication → Sign-in method → Google を確認してください`)
      const dom = j.authorizedDomains || []
      console.log('--   承認済みドメイン:', dom.join(', ') || '(なし)')
      if (domainArg) dom.includes(domainArg) ? ok('承認済みドメインに ' + domainArg + ' があります') : ng(domainArg + ' が承認済みドメインにありません（Authentication → Settings → 承認済みドメイン に追加）')
      else wn('--domain=あなたのVercelのドメイン を付けると、追加漏れも確認できます')
      // ここで返る projectId は「プロジェクト番号」。appId（1:番号:web:…）の番号と比べる
      const num = (env.FIREBASE_APP_ID || '').split(':')[1]
      if (num && j.projectId && j.projectId !== num) ng(`FIREBASE_API_KEY と FIREBASE_APP_ID が別のプロジェクトのものです`)
    }
  } catch { wn('ネットワークに出られず、オンライン確認はできませんでした') }
} else if (!online) console.log('--   --online を付けると、Google有効・承認済みドメインも確認します')
console.log(bad ? `\n問題が ${bad} 件あります。` : `\n問題なし${warn ? `（注意 ${warn} 件）` : ''}。`)
process.exit(bad ? 1 : 0)
