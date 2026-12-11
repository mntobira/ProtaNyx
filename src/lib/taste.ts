// 初回アンケート（好み・進め方）。回答は users.profile.taste に保存し、次回セッション準備に反映する
export const TASTE = [
  { id: 'pace', q: '進め方は？', a: ['コツコツ少しずつ', '短期間で一気に'], note: ['小さな行動を積み上げる設計にする', '集中できる期間を決めて取り組む設計にする'] },
  { id: 'time', q: '動きやすい時間は？', a: ['朝のうち', '夜になってから'], note: ['朝の時間帯に行動を置く', '夜の時間帯に行動を置く'] },
  { id: 'coach', q: 'コーチには？', a: ['寄り添って聞いてほしい', '率直に指摘してほしい'], note: ['まず話を聞き、受け止めてから進める', '論点を先に示し、率直にフィードバックする'] },
  { id: 'motive', q: '手応えを感じるのは？', a: ['認められたとき', '数字で見えたとき'], note: ['できたことを言葉で確認する', '完了数・達成率など数字で振り返る'] },
  { id: 'plan', q: '計画の立て方は？', a: ['きっちり決める', 'ざっくり決めて動く'], note: ['日時・場所まで具体的に決める', '大枠だけ決め、動きながら調整する'] },
  { id: 'social', q: '取り組む環境は？', a: ['仲間と一緒に', '自分ひとりで'], note: ['仲間の進捗や応援を活用する', '個人のペースを尊重する'] },
  { id: 'remind', q: '連絡の頻度は？', a: ['こまめに声をかけてほしい', '必要なときだけでよい'], note: ['リマインドや声かけを多めにする', '連絡は最小限にし、相談を待つ'] },
  { id: 'stuck', q: '止まる原因は？', a: ['考え込んでしまう', '忙しくて後回しになる'], note: ['行動の粒度を小さくし、考える前に動ける形にする', '時間の確保と優先順位の整理を扱う'] },
] as const

export function cleanTaste(v: any): Record<string, 'a' | 'b'> {
  const out: Record<string, 'a' | 'b'> = {}
  if (v && typeof v === 'object') for (const t of TASTE) if (v[t.id] === 'a' || v[t.id] === 'b') out[t.id] = v[t.id]
  return out
}
export function tasteOf(profile: string | null | undefined) {
  let p: any = null
  try { p = profile ? JSON.parse(profile) : null } catch { p = null }
  const ans = cleanTaste(p && p.taste)
  const rows = TASTE.filter(t => ans[t.id]).map(t => { const i = ans[t.id] === 'a' ? 0 : 1; return { id: t.id, q: t.q, pick: t.a[i], note: t.note[i] } })
  return { answered: rows.length, total: TASTE.length, rows }
}
