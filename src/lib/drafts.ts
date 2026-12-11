// AI下書き（提出物への判定とコメント案）。結果は ai_drafts に保存し、承認するのは必ずコーチ。
// 失敗したときは error を保存し、コーチ画面に「下書き未作成」と表示する（定型文には戻さない）。
import { all, one, run } from './db'
import { askJson, geminiReady } from './gemini'

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    decision: { type: 'STRING', enum: ['approved', 'returned'] },
    comment: { type: 'STRING' },
  },
  required: ['decision', 'comment'],
}

export async function goalChain(db: any, uid: number, goalId?: number | null) {
  const u = await one<any>(db, 'SELECT goal, goal_due FROM users WHERE id=?', uid)
  const chain: string[] = []
  let id = goalId || null, guard = 0
  while (id && guard++ < 6) {
    const g = await one<any>(db, 'SELECT id,level,title,parent_id FROM goal_items WHERE id=? AND user_id=?', id, uid)
    if (!g) break
    chain.unshift(g.title); id = g.parent_id
  }
  return { vision: u?.goal || '', chain }
}

export async function buildPrompt(db: any, actionId: number) {
  const a = await one<any>(db, `SELECT a.id,a.user_id,a.title,a.minutes,a.place,a.resched,a.goal_id,n.title AS node FROM actions a LEFT JOIN nodes n ON n.id=a.node_id WHERE a.id=?`, actionId)
  if (!a) return null
  const s = await one<any>(db, 'SELECT text,url,(image IS NOT NULL) AS has_img FROM submissions WHERE action_id=? ORDER BY id DESC LIMIT 1', actionId)
  const prev = await all<any>(db, "SELECT a.title, r.decision FROM reviews r JOIN actions a ON a.id=r.action_id WHERE a.user_id=? AND r.comment IS NOT NULL ORDER BY r.id DESC LIMIT 3", a.user_id)
  const g = await goalChain(db, a.user_id, a.goal_id)
  const L = [
    'あなたはコーチの補助役です。クライアントが提出した行動の記録を読み、承認か差し戻しの判定案と本人に送るコメント案を作ってください。最終判断はコーチが行います。',
    '',
    '条件:',
    '- 日本語。2〜3文、80〜160字。です・ます調。',
    '- 提出された内容に具体的に触れる。行動名の引用は途中で切らず、必要なら要点だけを言い換える。',
    '- 励ましの決まり文句、比喩、詩的な表現は使わない。事実と次の一歩だけを書く。',
    '- 証拠（写真・URL・具体的な一言）で実行したと確認できれば approved。確認できなければ returned とし、何を追加すればよいかを書く。',
    '- 写真は内容を見ていない。「写真あり」とだけ扱う。',
    '- 医療・診断には触れない。',
    '',
    '【最終目標】' + (g.vision || '未設定'),
    g.chain.length ? '【目標のつながり】' + g.chain.join(' → ') : '',
    '【分野】' + (a.node || '未設定'),
    `【行動】${a.title}（${a.minutes}分・${a.place}${a.resched ? `・日程変更${a.resched}回` : ''}）`,
    '【提出】' + [s?.text ? `一言：${s.text}` : '', s?.url ? `URL：${s.url}` : '', s?.has_img ? '写真あり' : ''].filter(Boolean).join(' / '),
    prev.length ? '【最近のコーチコメント（言い回しの重複を避ける）】\n' + prev.map(p => '- ' + p.title).join('\n') : '',
  ]
  return L.filter(x => x !== '').join('\n')
}

export async function makeDraft(env: any, actionId: number) {
  const db = env.DB
  if (!geminiReady(env)) { await save(db, actionId, null, null, 'no_key'); return { ok: false, error: 'no_key' } }
  const prompt = await buildPrompt(db, actionId)
  if (!prompt) return { ok: false, error: 'not_found' }
  const r = await askJson<{ decision: string; comment: string }>(env, prompt, SCHEMA, 700)
  if (!r.ok) { await save(db, actionId, null, null, r.error); return { ok: false, error: r.error } }
  const decision = r.value.decision === 'returned' ? 'returned' : 'approved'
  const comment = String(r.value.comment || '').trim().slice(0, 500)
  if (!comment) { await save(db, actionId, null, null, 'empty'); return { ok: false, error: 'empty' } }
  await save(db, actionId, comment, decision, null)
  return { ok: true, decision, comment }
}

const save = (db: any, actionId: number, body: string | null, decision: string | null, error: string | null) =>
  run(db, `INSERT INTO ai_drafts (kind,ref_id,user_id,body,decision,error) VALUES ('action',?,(SELECT user_id FROM actions WHERE id=?),?,?,?)
    ON CONFLICT(kind,ref_id) DO UPDATE SET body=excluded.body, decision=excluded.decision, error=excluded.error, created_at=strftime('%Y-%m-%dT%H:%M:%SZ','now')`, actionId, actionId, body, decision, error)

export const ERR_TEXT: Record<string, string> = {
  no_key: 'AIの接続設定がありません',
  rate: '利用上限に達しました。時間をおいてください',
  auth: 'AIの認証に失敗しました',
  upstream: 'AIの応答がありませんでした',
  network: '通信に失敗しました',
  empty: 'AIの出力が空でした',
  format: 'AIの出力形式が不正でした',
}
