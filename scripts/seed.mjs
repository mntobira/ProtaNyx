// デモデータ生成: node scripts/seed.mjs > seed.sql  （日付は実行日基準。パスワードはデモ専用）
import { pbkdf2Sync, randomBytes } from 'node:crypto'
const JST = 9 * 3600e3
const ymd = d => d.toISOString().slice(0, 10)
const today = ymd(new Date(Date.now() + JST))
const add = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return ymd(d) }
const wk = s => add(s, -((new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7))
const cur = wk(today)
const q = v => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'")
const b64u = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const hash = pw => { const s = randomBytes(16); return `pbkdf2$100000$${b64u(s)}$${b64u(pbkdf2Sync(pw, s, 100000, 32, 'sha256'))}` }
const utc = (local) => new Date(new Date(local + ':00Z').getTime() - JST).toISOString()
const out = []
const ins = (t, o) => out.push(`INSERT INTO ${t} (${Object.keys(o).join(',')}) VALUES (${Object.values(o).map(q).join(',')});`)
const PW = 'quest-demo-2026'
const users = [
  { key: 'coach', role: 'coach', email: 'coach@quest.demo', name: '谷 涼介', plan: 'premium', handle: null, goal: null },
  { key: 'hana', role: 'client', email: 'premium@quest.demo', name: '山田 花子', plan: 'premium', handle: '朗らかなカワセミ', goal: '自分の事業を、月に10人のお客様に届ける' },
  { key: 'yu', role: 'client', email: 'standard@quest.demo', name: '佐藤 悠', plan: 'standard', handle: '静かなシマエナガ', goal: '半年後に、自分の作品展を開く' },
  { key: 'light', role: 'client', email: 'light@quest.demo', name: '鈴木 光', plan: 'light', handle: '凛としたキツネ', goal: '3ヶ月で、毎朝走る人になる' },
  { key: 'solo', role: 'client', email: 'solo@quest.demo', name: '田中 蒼', plan: 'solo', handle: '穏やかなフクロウ', goal: null },
  { key: 'p1', role: 'client', email: 'p1@quest.demo', name: '高橋 凛', plan: 'standard', handle: '軽やかなリス', goal: '英語で、海外の友人と話せるようになる' },
  { key: 'p2', role: 'client', email: 'p2@quest.demo', name: '伊藤 湊', plan: 'light', handle: 'のんびりカメ', goal: '副業で、最初の1万円を稼ぐ' },
  { key: 'p3', role: 'client', email: 'p3@quest.demo', name: '渡辺 澪', plan: 'premium', handle: '粘り強いクマ', goal: '大切な人に、ちゃんと感謝を伝える1年にする' },
]
const id = {}
users.forEach((u, i) => { id[u.key] = i + 1 })
const ph = hash(PW)
for (const u of users) {
  const created = add(today, u.key === 'coach' ? -90 : -40) + 'T03:00:00Z'
  ins('users', { id: id[u.key], role: u.role, email: u.email, name: u.name, pass_hash: ph, plan: u.plan, coach_id: u.role === 'client' ? 1 : null, handle: u.handle, goal: u.goal, onboarded: u.role === 'coach' ? 1 : u.goal ? 1 : 0, last_seen_at: new Date().toISOString(), created_at: created })
}
const TREES = {
  hana: [['発信・見せ方', '情報を外に出す'], ['人とのつながり', '会う・聞く・誘う'], ['商品・サービス', '形にして試す'], ['お金・数字', '数字を見る・決める'], ['仕組み・習慣', '続く形にする']],
  yu: [['つくる', '手を動かす'], ['出す', '公開・共有する'], ['届ける', '人に見せる'], ['磨く', '真似る・直す']],
  light: [['運動', '動く時間を決める'], ['睡眠', '寝る・起きる時間'], ['環境づくり', '続く仕掛け']],
  p1: [['インプット', '読む・聞く・見る'], ['アウトプット', '書く・話す・作る'], ['実践の場', '試す・出す・見せる'], ['仲間・師匠', '聞く・見てもらう']],
  p2: [['現状を知る', '数字を書き出す'], ['収入を増やす', '動いて試す'], ['学ぶ', '読む・聞く']],
  p3: [['大切な人へ', '伝える・会う'], ['感謝・お礼', '言葉にして届ける'], ['ひとりの時間', '自分を満たす'], ['コミュニティ', '参加する・関わる'], ['新しい出会い', '会いに行く・誘う']],
}
let nid = 0; const nodeIds = {}
for (const [k, br] of Object.entries(TREES)) {
  const u = users.find(x => x.key === k)
  ins('nodes', { id: ++nid, user_id: id[k], kind: 'goal', title: u.goal, pos: 0 })
  nodeIds[k] = br.map(([t, h], i) => { ins('nodes', { id: ++nid, user_id: id[k], kind: 'branch', title: t, hint: h, pos: i }); return nid })
}
const ACTS = {
  hana: [['お客様1人に、近況をLINEで送る', 20, '自宅', 1], ['商品の説明を、100字で書いて投稿する', 30, 'カフェ', 0], ['先月の売上を、表に書き出す', 25, '自宅', 3], ['気になる人に、お茶を1回誘う', 15, '自宅', 1], ['ブログ記事の見出しを、3つ書く', 20, '電車', 0], ['週の予定を、手帳に書き込む', 10, '自宅', 4]],
  yu: [['新作の下描きを、1枚描く', 40, 'アトリエ', 0], ['作品の写真を撮って、SNSに投稿する', 20, 'アトリエ', 1], ['展示会場に、メールで問い合わせる', 20, '自宅', 1], ['好きな作家の作品を、1つ模写する', 30, 'アトリエ', 3]],
  light: [['朝6時に起きて、20分走る', 20, '近所', 0], ['寝る前に、スマホを別の部屋に置く', 10, '自宅', 2], ['ランニングシューズを玄関に出す', 5, '自宅', 2]],
  p1: [['英語の日記を、3行書く', 15, '自宅', 1], ['オンライン英会話を、25分予約して受ける', 25, '自宅', 0], ['海外の友人に、英語でDMを送る', 10, '自宅', 2]],
  p2: [['今月の収支を、表に書き出す', 20, '自宅', 0], ['出品できるものを、3つメモする', 15, '自宅', 1]],
  p3: [['母に、感謝のメッセージを送る', 15, '自宅', 0], ['友人に、お礼の手紙を書く', 30, 'カフェ', 1], ['地域のイベントに、申し込む', 15, '自宅', 4]],
}
const TXT = ['送ってきました。返事が来て、うれしかったです。', '書き切りました。思ったより早く終わりました。', '10分だけのつもりが、30分やっていました。', 'ちょっと迷いましたが、やってみました。', '写真を撮りました。', 'できました。次も続けます。']
const CMT = ['提出を確認しました。返事が来たのは、先に連絡したからです。次は、相手の反応を一言メモしてください。', '時間内に終えられています。次回は、終わった時刻も書き添えてください。', '実施内容が分かりました。続けるうえで、やりにくかった点があれば教えてください。', '写真で確認できました。次回は、やってみて気づいたことを一言添えてください。', '予定どおり実行できています。来週は、時間帯を変えて試してみてください。', '内容を確認しました。この調子で、週に1回以上の完了を続けてください。', '期限内に出せています。次は、数を増やすより、内容を1つ深めてください。']
let aid = 0, sid = 0, rid = 0
const mk = (k, week, title, mins, place, node, status, dayOff, hour, resched = 0) => {
  const date = add(week, dayOff), at = `${date}T${String(hour).padStart(2, '0')}:00`
  const doneAt = status === 'approved' || status === 'submitted' ? utc(`${date}T${String(Math.min(hour + 1, 23)).padStart(2, '0')}:10`) : null
  ins('actions', { id: ++aid, user_id: id[k], node_id: nodeIds[k][node], week_start: week, title, minutes: mins, place, scheduled_at: at, status, resched, created_at: add(week, 0) + 'T01:00:00Z', done_at: doneAt })
  if (status === 'approved' || status === 'submitted') {
    ins('submissions', { id: ++sid, action_id: aid, user_id: id[k], text: TXT[aid % TXT.length], created_at: doneAt })
    if (status === 'approved') {
      ins('reviews', { id: ++rid, submission_id: sid, action_id: aid, decision: 'approved', comment: CMT[aid % CMT.length], auto: 0, coach_id: 1, created_at: doneAt })
    }
  }
}
// 過去3週
const hist = { hana: [3, 3, 2], yu: [2, 3, 2], light: [2, 2, 1], p1: [2, 2, 2], p2: [1, 2, 0], p3: [3, 2, 3] }
for (const [k, arr] of Object.entries(hist)) {
  arr.forEach((n, wi) => {
    const week = add(cur, -7 * (3 - wi))
    for (let i = 0; i < n; i++) { const a = ACTS[k][(i + wi) % ACTS[k].length]; mk(k, week, a[0], a[1], a[2], a[3] % nodeIds[k].length, 'approved', 1 + i * 2, 7 + ((i + wi) % 3) * 6, wi === 1 && i === 0 ? 1 : 0) }
  })
}
// 今週
const dowToday = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7
const cw = (k, i, status, dayOff, hour, resched = 0) => { const a = ACTS[k][i]; mk(k, cur, a[0], a[1], a[2], a[3] % nodeIds[k].length, status, dayOff, hour, resched) }
cw('hana', 0, 'approved', 0, 9); cw('hana', 1, 'submitted', Math.max(0, dowToday - 0), 8); cw('hana', 2, 'planned', dowToday, 21); cw('hana', 3, 'planned', Math.min(6, dowToday + 2), 12)
cw('yu', 0, 'approved', 0, 10); cw('yu', 1, 'submitted', dowToday, 9); cw('yu', 2, 'planned', Math.min(6, dowToday + 1), 20)
cw('light', 0, 'approved', 0, 6); cw('light', 1, 'planned', dowToday, 22); cw('light', 2, 'planned', Math.min(6, dowToday + 1), 18)
cw('p1', 0, 'approved', 0, 21); cw('p1', 1, 'approved', Math.min(dowToday, 1), 20); cw('p2', 0, 'approved', 0, 22); cw('p3', 0, 'approved', 0, 8); cw('p3', 1, 'approved', Math.min(dowToday, 2), 14)
// 週報（先週・先々週）
const note = (k, week, okr, keep, problem, tr, next) => ins('weekly_notes', { user_id: id[k], week_start: week, okr, keep, problem, try: tr, next_actions: next, submitted_at: utc(add(week, 6) + 'T21:00'), coach_comment: k === 'hana' || k === 'yu' ? 'ふり返りが具体的で、とてもよいです。来週は「朝」に置いた予定を増やしてみましょう。' : null })
note('hana', add(cur, -7), '今月、新規のお客様に4人会う', '・お客様1人に近況をLINEで送った\n・商品説明を投稿した', '夜に置いた予定が、1回リスケになった。', '夜の予定は、朝に前倒しして置いてみる。', '人とのつながりから、1つ具体的な動作を決める。')
note('hana', add(cur, -14), '今月、新規のお客様に4人会う', '・先月の売上を表にした', '予定を詰めすぎた。', '1週間の予定を3つまでにする。', '発信・見せ方から1つ決める。')
note('yu', add(cur, -7), '作品展の会場を、2つ候補にする', '・作品の写真を投稿した', '時間が取れず夜にずれ込んだ。', '朝のアトリエ時間を確保する。', '届けるから1つ決める。')
// 次回セッション
const sessionAt = `${add(today, 3)}T19:00`
out.push(`UPDATE users SET next_session_at=${q(sessionAt)}, meet_url='https://meet.google.com/abc-defg-hij', session_note='今月の振り返りと、来月のOKRを決めましょう' WHERE id IN (${id.hana},${id.yu});`)
// チャット
const msg = (k, role, body, min) => ins('messages', { user_id: id[k], sender_role: role, body, is_read: 1, created_at: new Date(Date.now() - min * 60000).toISOString() })
msg('hana', 'client', '今週、夜の予定がずっと崩れてしまいます…', 600); msg('hana', 'coach', '夜は疲れが出やすいですね。まず「朝の15分」に置き換えてみませんか？', 540); msg('hana', 'client', 'やってみます！', 520)
msg('yu', 'client', '会場に問い合わせる文面、これで大丈夫でしょうか？', 300); msg('yu', 'coach', '大丈夫です。日程の候補を2つ添えると、返信が来やすいです。', 240)
// セッション記録
ins('journal', { user_id: id.hana, kind: 'session', title: '先月の振り返りセッション', body: '■ 決まったこと\n・夜の予定は「朝の15分」に置き換える\n・今月は新規のお客様に4人会う\n\n■ 気づき\n・朝に置いた予定は、ほぼ完遂できている\n・夜は疲れで1回リスケしがち\n\n■ 次の一歩\n・お客様1人に近況をLINEで送る', held_at: add(today, -12) + 'T19:00', coach_id: 1 })
ins('journal', { user_id: id.hana, kind: 'memo', title: '次回の観点', body: '完璧主義の傾向。小さく出す練習を。', held_at: add(today, -12) + 'T20:00', coach_id: 1 })
ins('journal', { user_id: id.yu, kind: 'session', title: '作品展に向けた初回セッション', body: '■ 決まったこと\n・会場候補を2つに絞る\n・朝のアトリエ時間を週2回確保\n\n■ 次の一歩\n・会場に問い合わせの文面を送る', held_at: add(today, -9) + 'T19:00', coach_id: 1 })
// 応援
ins('cheers', { action_id: 1, from_user: id.yu }); ins('cheers', { action_id: 2, from_user: id.hana })
// 招待コード・申込
for (const [c, p] of [['DEMO-LITE', 'light'], ['DEMO-STND', 'standard'], ['DEMO-PREM', 'premium'], ['DEMO-SOLO', 'solo']]) ins('invites', { code: c, plan: p, note: 'デモ用' })
ins('applications', { name: '中村 陽菜', email: 'hina@example.com', plan: 'premium', memo: '起業準備を、ずっと後回しにしています。', status: 'new' })
ins('applications', { name: '小林 大地', email: 'daichi@example.com', plan: 'light', memo: '資格の勉強を始めたい。', status: 'contacted' })
// ---- コーチ用ツール向けデモデータ ----
// 離脱リスク: p2 は最終ログインが古く、今週・先週は未実施 / p1 は注意レベル
out.push(`UPDATE users SET last_seen_at='${new Date(Date.now() - 9 * 86400e3).toISOString()}' WHERE id=${id.p2};`)
out.push(`UPDATE users SET last_seen_at='${new Date(Date.now() - 4 * 86400e3).toISOString()}' WHERE id=${id.light};`)
out.push(`UPDATE users SET next_session_at='${add(today, 1)}T20:00', meet_url='https://meet.google.com/xyz-abcd-efg' WHERE id=${id.p3};`)
msg('p2', 'client', '最近ちょっと忙しくて、手が止まっています…', 60 * 24 * 6)
msg('light', 'client', '朝走るの、今週は難しそうです', 60 * 5)
out.push(`UPDATE messages SET is_read=0 WHERE sender_role='client' AND created_at>'${new Date(Date.now() - 60 * 6 * 60000).toISOString()}' AND user_id=${id.light};`)
out.push(`UPDATE messages SET is_read=0 WHERE sender_role='client' AND user_id=${id.p2};`)

// 全員が谷コーチと会話できる（まだ会話がない人には、コーチからのあいさつを置く）
msg('solo', 'coach', '田中さん、はじめまして。コーチの谷です。次のセッションまで、ここでいつでも相談してください。', 60 * 30)
msg('p1', 'coach', '高橋さん、英語の目標、いいですね。まず今週やってみたいことを、ひとことで教えてください。', 60 * 28)
msg('p3', 'coach', '渡辺さん、明日のセッションを楽しみにしています。話したいことを1つ、決めておいてくださいね。', 60 * 20)
// アンケート
const sv = (k, jid, r, c, g, w) => ins('surveys', { user_id: id[k], journal_id: jid, rating: r, confidence: c, gain: g, wish: w })
sv('hana', 1, 5, 4, '夜を朝に置き換える発想が新鮮だった', 'もう少し数字の見方も知りたい')
// 支払い
const mon = today.slice(0, 7), prev = add(today.slice(0, 8) + '01', -1).slice(0, 7)
const price = { light: 1980, solo: 5000, standard: 4980, premium: 5980 }
for (const u of users.filter(x => x.role === 'client')) {
  ins('payments', { user_id: id[u.key], month: prev, amount: price[u.plan], due: prev + '-25', status: 'paid', paid_at: prev + '-24T10:00:00Z', method: '振込' })
  const paid = ['hana', 'yu', 'p1'].includes(u.key)
  ins('payments', { user_id: id[u.key], month: mon, amount: price[u.plan], due: mon + '-25', status: paid ? 'paid' : 'unpaid', paid_at: paid ? new Date().toISOString() : null, method: paid ? 'カード' : null })
}
// 空き枠
for (let d = 2; d <= 9; d++) for (const h of [10, 14, 19]) if ((d + h) % 3 !== 0) ins('slots', { start_at: `${add(today, d)}T${h}:00`, minutes: 50 })
// コーチのKPT
const kpt = (d, sc, k, p, t) => ins('coach_kpt', { user_id: id.hana, held_at: add(today, d) + 'T19:00', keep: k, problem: p, try: t, scores: JSON.stringify(sc) })
kpt(-40, { listen: 3, ask: 3, clear: 3, commit: 3, safe: 4 }, '最初の傾聴は丁寧にできた', '要約が長く、本人の言葉が減った', '要約は1文にする')
kpt(-26, { listen: 4, ask: 3, clear: 3, commit: 4, safe: 4 }, '沈黙を待てた', '次の一歩が曖昧なまま終えた', '最後に「いつ・どこで」を必ず聞く')
kpt(-12, { listen: 4, ask: 4, clear: 4, commit: 4, safe: 5 }, '問いが短く刺さった', '時間配分が後半に偏った', '前半で目標確認を終える')
// カルテ
ins('kartes', { user_id: id.hana, view: '行動力は高いが、完璧主義で出す前に止まる傾向。朝型に切り替えて安定。', concern: '夜の予定が崩れやすい', next_step: '朝15分の発信を週3に固定する', tags: JSON.stringify(['朝型', '完璧主義', '発信']) })
ins('kartes', { user_id: id.p2, view: '忙しさで停止中。再開のハードルを下げたい。', concern: '連絡が途絶えている', next_step: '5分でできる一歩を1つだけ提案', tags: JSON.stringify(['要フォロー']) })

// 目標の階層・好みアンケート・進捗の公開
const hMon = today.slice(0, 7), hYr = today.slice(0, 4)
const wkS = (() => { const d = new Date(today + 'T00:00:00Z'); const w = (d.getUTCDay() + 6) % 7; return add(today, -w) })()
const HIER = {
  hana: ['3年後に、自分の事業が安定して続いている', '今年は、定期的に通ってくれるお客様を30人にする', '今月は、新規のお客様に4人会う', '今週は、近況の連絡とサービス説明の投稿を進める'],
  yu: ['作品で生活できる作家になる', '今年は、個展を2回開く', '今月は、会場を1つに絞って問い合わせる', '今週は、下描きと会場への連絡を進める'],
  light: ['生涯、走り続けられる体をつくる', '今年は、ハーフマラソンを完走する', '今月は、朝のランを週3回にする', '今週は、朝6時起きを2回やる'],
  p1: ['英語で仕事ができるようになる', '今年は、英検準1級に合格する', '今月は、英語日記を20日書く', '今週は、英会話と日記を進める'],
  p3: ['人間関係を大切にする暮らしを続ける', '今年は、会いたい人10人に会いに行く', '今月は、感謝の手紙を3通書く', '今週は、母と友人への連絡を進める'],
}
// 目標項目（枝分かれ）。seed は ID を連番で決め打ちして親子をつなぐ。
let gi = 0
const gitem = (k, level, period, title, due, parent) => { gi++; ins('goal_items', { id: gi, user_id: id[k], level, period, title, due, parent_id: parent, pos: 0 }); return gi }
const EXTRA = {
  hana: [['year', '今年は、紹介だけで新規のお客様が来る状態にする'], ['month', '今月は、お客様の声を3件集める']],
  light: [['month', '今月は、ストレッチを週2回入れる']],
}
for (const [k, [mid, year, month, week]] of Object.entries(HIER)) {
  const m = gitem(k, 'mid', 'all', mid, add(today, 365 * 2), null)
  const y = gitem(k, 'year', hYr, year, hYr + '-12-31', m)
  const mo = gitem(k, 'month', hMon, month, null, y)
  gitem(k, 'week', wkS, week, null, mo)
  for (const [lv, t] of EXTRA[k] || []) gitem(k, lv, lv === 'year' ? hYr : hMon, t, null, lv === 'year' ? m : y)
  out.push(`UPDATE users SET goal_due='${add(today, 365 * 3)}' WHERE id=${id[k]};`)
}
// 行動を、今週・今月の項目に紐づける（今週の行動は今週の目標、過去は今月の項目へ）
for (const k of Object.keys(HIER)) {
  out.push(`UPDATE actions SET goal_id=(SELECT id FROM goal_items WHERE user_id=${id[k]} AND level='week' ORDER BY id LIMIT 1) WHERE user_id=${id[k]} AND week_start='${cur}';`)
  out.push(`UPDATE actions SET goal_id=(SELECT id FROM goal_items WHERE user_id=${id[k]} AND level='month' ORDER BY id LIMIT 1) WHERE user_id=${id[k]} AND week_start<'${cur}';`)
}
// 公開は初期OFF。同意済みの人だけONにする（デモでは参加5人以上になるよう4人に同意させる）
for (const k of ['yu', 'p1', 'p3', 'hana']) out.push(`UPDATE users SET share_goal=1, share_asked=1 WHERE id=${id[k]};`)
const TASTES = {
  hana: { pace: 'a', time: 'a', coach: 'b', motive: 'b', plan: 'a', social: 'a', remind: 'b', stuck: 'a' },
  yu: { pace: 'a', time: 'a', coach: 'a', motive: 'a', plan: 'b', social: 'b', remind: 'b', stuck: 'a' },
  light: { pace: 'b', time: 'a', coach: 'a', motive: 'b', plan: 'b', social: 'a', remind: 'a', stuck: 'b' },
  p1: { pace: 'a', time: 'b', coach: 'b', motive: 'b', plan: 'a', social: 'a', remind: 'a', stuck: 'b' },
  p3: { pace: 'a', time: 'b', coach: 'a', motive: 'a', plan: 'b', social: 'a', remind: 'a', stuck: 'a' },
}
for (const [k, t] of Object.entries(TASTES)) out.push(`UPDATE users SET profile='${JSON.stringify({ domain: 'life', blocker: '', taste: t })}' WHERE id=${id[k]};`)
console.log(out.join('\n'))
