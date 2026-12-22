// ルールベースの「AIアシスト」。LLMを繋ぐ場合は各関数の中身を差し替える（シグネチャは維持）
import { dow } from './dates'

const ABS = ['考え', '検討', '整理', '準備', '意識', '頑張', 'がんば', '努力', '勉強', '見直', '把握', '理解', '深め', '向き合', '進め', '完成', '仕上げ', 'しっかり', 'ちゃんと', '振り返', 'まとめ', '改善', '強化', '検証', '分析']
const CON = ['送', '書', '投稿', '予約', '連絡', '電話', 'メモ', '作', '開', '出す', '出し', '公開', '申し込', '聞', '誘', '貼', '撮', 'LINE', 'メール', 'DM', '走', '歩', '読', '食', '洗', '掃除', '片付', '払', '買', '話', '会', '練習', '描', '録', '打', '入力', '登録', '提出', '持', '行', '歌', '弾', '泳', '切', '筋トレ', '散歩', '伝え', '渡', '置', '捨', '測', '飲', '寝', '起き', '見せ', '発信', '実行', '印刷', '保存', '共有']
const REPL: [RegExp, string][] = [
  [/考え|検討|整理|向き合/, '紙に3行書き出して、写真を撮る'],
  [/準備/, '必要なものを3つリストにして、自分に送る'],
  [/勉強|理解|深め|把握/, '30分読んで、要点を3行メモする'],
  [/振り返|まとめ|見直/, '箇条書きで3つにして、保存する'],
  [/完成|仕上げ|進め/, '最初の1ブロックだけ作って、共有する'],
  [/改善|強化|検証|分析/, '1つだけ変えて、結果を1行メモする'],
  [/頑張|がんば|努力|しっかり|ちゃんと|意識/, '最初の一手を決めて、15分だけ手を動かす'],
]
export type Judge = { level: 'good' | 'check' | 'vague'; reason: string; suggestion: string | null }

export function topicOf(t: string) {
  let s = t.trim().replace(/(について|を|の|は|に|で).*$/, '').replace(/[をにはがで]$/, '').trim()
  if (!s || s.length > 14) s = 'その件'; return s
}
const OFFGOAL = /寝る|寝て|眠る|昼寝|休む|ゴロゴロ|だらだら|ゲーム|動画を見|テレビ|スマホを見/
const RESTOK = /睡眠|健康|体|休養|心のゆとり|運動|食事/
const grams = (s: string) => { const t = s.replace(/[\s、。,.\-・「」（）()]/g, ''), o = new Set<string>(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o }
const related = (t: string, refs: string[]) => { const g = grams(t); return refs.some(r => { for (const x of grams(r)) if (g.has(x)) return true; return false }) }
// ctx: 選んだ目標・テーマの文言（あれば、関係性も確認する）
export function judge(raw: string, ctx?: { goal?: string | null; theme?: string | null }): Judge {
  const t = (raw || '').trim()
  if (t.length < 4) return { level: 'vague', reason: '短すぎて、何をするか分かりません。', suggestion: null }
  const refs = [ctx?.goal, ctx?.theme].filter((x): x is string => !!x)
  if (OFFGOAL.test(t) && !refs.some(r => RESTOK.test(r))) return { level: 'check', reason: '目標につながる行動か、確認してください。睡眠・休養は目標が健康に関するときの行動として登録できます。', suggestion: null }
  const tail = t.split(/[、,，。]/).filter(Boolean).pop() || t
  const hasCon = CON.some(w => tail.includes(w)) || CON.some(w => t.includes(w))
  const abs = ABS.find(w => tail.includes(w))
  if (hasCon && !(abs && !CON.some(w => tail.includes(w)))) {
    if (refs.length && !related(t, refs)) return { level: 'check', reason: '選んだ目標との関係が文面から読み取れません。関係があれば、そのまま登録できます。', suggestion: null }
    return { level: 'good', reason: '実行したかどうか確認できる書き方です。', suggestion: null }
  }
  if (abs) {
    const r = REPL.find(([re]) => re.test(abs))
    return { level: 'vague', reason: `「${abs}」は実行したか確認できません。次のように書き換えられます。`, suggestion: `${topicOf(t)}${r?.[1].startsWith('最初の一手') ? 'の' : 'を'}${r ? r[1] : '1つだけ形にして、共有する'}` }
  }
  return { level: 'check', reason: '動作が見つかりません。「〜を送る」「〜を書く」のように動詞で終えてください。', suggestion: null }
}

export const DOMAINS: Record<string, { label: string; branches: [string, string][] }> = {
  study: { label: '学校・勉強', branches: [['インプット', '読む・聞く・覚える'], ['アウトプット', '書く・話す・解く'], ['続ける仕組み', '時間と場所を決める'], ['人に聞く', '先生・友だちに聞く'], ['整える', '休む・片付ける']] },
  work: { label: '仕事・事業', branches: [['発信・見せ方', '情報を外に出す'], ['人とのつながり', '会う・聞く・誘う'], ['商品・サービス', '形にして試す'], ['お金・数字', '数字を見る・決める'], ['仕組み・習慣', '続く形にする']] },
  learn: { label: '学び・スキル', branches: [['インプット', '読む・聞く・見る'], ['アウトプット', '書く・話す・作る'], ['実践の場', '試す・出す・見せる'], ['仲間・師匠', '聞く・見てもらう'], ['記録・復習', '残す・見返す']] },
  body: { label: '健康・体', branches: [['運動', '動く時間を決める'], ['食事', '食べるものを整える'], ['睡眠', '寝る・起きる時間'], ['心のゆとり', '休む・整える'], ['環境づくり', '続く仕掛け']] },
  people: { label: '人間関係', branches: [['大切な人へ', '伝える・会う'], ['新しい出会い', '会いに行く・誘う'], ['感謝・お礼', '言葉にして届ける'], ['ひとりの時間', '自分を満たす'], ['コミュニティ', '参加する・関わる']] },
  money: { label: 'お金', branches: [['現状を知る', '数字を書き出す'], ['収入を増やす', '動いて試す'], ['支出を整える', '見直して決める'], ['貯める・守る', '仕組みにする'], ['学ぶ', '読む・聞く']] },
  create: { label: '創作・発信', branches: [['つくる', '手を動かす'], ['出す', '公開・共有する'], ['届ける', '人に見せる'], ['磨く', '真似る・直す'], ['続ける', '習慣にする']] },
  life: { label: '暮らし', branches: [['住まい・環境', '片付ける・整える'], ['時間の使い方', '決める・守る'], ['楽しみ', '予定に入れる'], ['小さな挑戦', '初めてをやる'], ['やめること', '手放す']] },
}
export function suggestTree(domain: string, blocker?: string) {
  const d = DOMAINS[domain] || DOMAINS.life
  const list = d.branches.map(([title, hint]) => ({ title, hint }))
  const b = (blocker || '').trim().slice(0, 24)
  if (b) list.unshift({ title: `${b}への一歩`, hint: 'いちばん止まっていること' })
  return list.slice(0, 6)
}
export const firstActionHints = (title: string) => [`${topicOf(title)}のメモを3行書く`, `${topicOf(title)}について、1人にLINEで聞く`, `${topicOf(title)}の最初の1枚を撮って、送る`]

// ---------- 週報 下書き ----------
type Act = { title: string; status: string; resched: number; scheduled_at: string; node_title?: string | null; node_id?: number | null }
export function draftNote(p: { goal: string | null; prevOkr?: string | null; acts: Act[]; branches: { id: number; title: string; hint: string | null; stars: number }[] }) {
  const done = p.acts.filter(a => a.status === 'approved' || a.status === 'submitted')
  const undone = p.acts.filter(a => a.status === 'planned' || a.status === 'returned')
  const resched = p.acts.reduce((n, a) => n + a.resched, 0)
  const okr = p.prevOkr || (p.goal ? `「${p.goal}」に近づく行動を今月4回やり切る` : '今月、行動を4回やり切る')
  const keep = done.length ? done.map(a => `・${a.title}`).join('\n') : '・（今週、まだ提出された行動はありません）'
  let problem = ''
  if (undone.length) problem += `${undone.length}件が予定どおりにできなかった。`
  if (resched) problem += `日程変更は${resched}回。`
  if (!problem) problem = '大きな詰まりはなかった。'
  const nights = p.acts.filter(a => Number(a.scheduled_at.slice(11, 13)) >= 21).length
  const tryText = nights >= 2 && (undone.length || resched) ? '夜に置いた予定が動きやすかった。朝か昼に前倒しで置いてみる。' : done.length >= 2 ? 'うまくいった時間帯・場所をそのまま来週も使う。' : '予定を1つ減らして、15分以内の行動にしてみる。'
  const least = [...p.branches].sort((a, b) => a.stars - b.stars)[0]
  const next = least ? `${least.title}（${least.hint || '一歩'}）から、1つ具体的な動作を決める。` : ''
  return { okr, keep, problem, try: tryText, next_actions: next }
}

// ---------- 月次: 行動原理 ----------
type MAct = { status: string; resched: number; scheduled_at: string; minutes: number; place: string }
const band = (h: number) => (h < 5 ? '深夜' : h < 11 ? '朝' : h < 17 ? '昼' : '夜')
const STOP = new Set(['今週', '来週', '今日', '明日', 'こと', 'もの', 'ため', 'それ', 'これ', '自分', 'ところ', 'できた', 'する', '予定', '行動', '提出', 'ライト'])
export function monthlyAnalysis(acts: MAct[], notes: { keep?: string | null; problem?: string | null }[]) {
  const total = acts.length, ok = acts.filter(a => a.status === 'approved').length
  const re = acts.filter(a => a.resched > 0).length
  const by = <K extends string | number>(f: (a: MAct) => K) => {
    const m = new Map<K, { t: number; o: number }>()
    for (const a of acts) { const k = f(a), v = m.get(k) || { t: 0, o: 0 }; v.t++; if (a.status === 'approved') v.o++; m.set(k, v) } return m
  }
  const rate = (v: { t: number; o: number }) => v.o / v.t
  const pick = (m: Map<any, { t: number; o: number }>, min = 3) => {
    const l = [...m.entries()].filter(([, v]) => v.t >= min).sort((a, b) => rate(b[1]) - rate(a[1]) || b[1].t - a[1].t)
    return { best: l[0], worst: l.length > 1 ? l[l.length - 1] : undefined }
  }
  const DOW = ['月', '火', '水', '木', '金', '土', '日'] as const
  const bands = by(a => band(Number(a.scheduled_at.slice(11, 13))))
  const days = by(a => dow(a.scheduled_at))
  const lens = by(a => (a.minutes <= 15 ? '15分以内' : a.minutes <= 30 ? '30分前後' : '45分以上'))
  const pb = pick(bands), pd = pick(days), pl = pick(lens)
  const principles: { kind: 'go' | 'stop'; text: string }[] = []
  const pc = (v: { t: number; o: number }) => `${Math.round(rate(v) * 100)}%`
  if (pb.best) principles.push({ kind: 'go', text: `${pb.best[0]}に置いた行動は${pc(pb.best[1])}が承認されています。` })
  if (pd.best) principles.push({ kind: 'go', text: `${DOW[pd.best[0] as number]}曜日は承認された割合が高い（${pc(pd.best[1])}）。` })
  if (pl.best) principles.push({ kind: 'go', text: `「${pl.best[0]}」の行動は承認された割合が高い（${pc(pl.best[1])}）。` })
  if (pb.worst && pb.best && rate(pb.worst[1]) < rate(pb.best[1])) principles.push({ kind: 'stop', text: `${pb.worst[0]}の予定は承認された割合が低い（${pc(pb.worst[1])}）。時間帯の変更を検討できます。` })
  if (pd.worst && pd.best && rate(pd.worst[1]) < rate(pd.best[1])) principles.push({ kind: 'stop', text: `${DOW[pd.worst[0] as number]}曜日は承認された割合が低い（${pc(pd.worst[1])}）。` })
  if (total && re / total >= 0.3) principles.push({ kind: 'stop', text: `日程変更が全体の${Math.round((re / total) * 100)}%あります。予定を1つ減らす方法があります。` })
  const few = total < 4
  if (few) principles.length = 0
  if (!principles.length) principles.push({ kind: 'go', text: 'データが少ないため参考値です。' })
  const cnt = new Map<string, number>()
  for (const n of notes) for (const w of ((n.keep || '') + ' ' + (n.problem || '')).match(/[\u30A0-\u30FF]{3,}|[\u4E00-\u9FFF]{2,4}/g) || []) if (!STOP.has(w)) cnt.set(w, (cnt.get(w) || 0) + 1)
  const words = [...cnt.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, n]) => ({ w, n }))
  const toArr = (m: Map<any, { t: number; o: number }>, f: (k: any) => string) => [...m.entries()].map(([k, v]) => ({ label: f(k), t: v.t, o: v.o }))
  return {
    few, stats: { total, approved: ok, rate: total ? Math.round((ok / total) * 100) : 0, resched: re, reschedRate: total ? Math.round((re / total) * 100) : 0 },
    bands: (['朝', '昼', '夜', '深夜'] as const).map(l => ({ label: l, t: bands.get(l)?.t || 0, o: bands.get(l)?.o || 0 })),
    days: DOW.map((l, i) => ({ label: l, t: days.get(i)?.t || 0, o: days.get(i)?.o || 0 })),
    lens: toArr(lens, k => k), principles, words,
  }
}
