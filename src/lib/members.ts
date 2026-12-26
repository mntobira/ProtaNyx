// Googleで通すメールと、メンバー同士のチャットに参加できる人をここで決める。
// チャットは初期設定でログインできる全員が参加する。
// 変えたいときは環境変数 ALLOWED_GOOGLE_EMAILS（カンマ区切り）。設定すると、下の初期値の代わりに使う。
const DEFAULT_ALLOWED = ['s.yutoneko7@gmail.com', 'mntobira@gmail.com', 'ryousuke.tani@aiesec.jp']

export const allowedEmails = (env: any): string[] =>
  (String(env.ALLOWED_GOOGLE_EMAILS || '').trim() ? String(env.ALLOWED_GOOGLE_EMAILS).split(',') : DEFAULT_ALLOWED)
    .map(s => s.trim().toLowerCase()).filter(s => s.includes('@'))

/** チャットのメンバー：ログインできる全員（コーチが追加した人も含む）。PEER_CHAT=invited にすると、許可メールのうちGoogleで本人確認できた人だけ */
export const isMember = (env: any, u: { role: string; email: string; google_sub?: string | null; contract_status?: string | null }) => {
  if (u.role === 'coach') return true
  if (u.contract_status && u.contract_status !== 'active') return false
  return env.PEER_CHAT !== 'invited' || (!!u.google_sub && allowedEmails(env).includes(u.email.toLowerCase()))
}
