// 公開URLの決め方：本番は PUBLIC_URL（https の固定URL）を使う。未設定のときは、アクセスされたURLから作る。
// 開発用の一時URL（サンドボックス・localhost）のときは temp=true を返し、画面にはURLを出さない。
const TEMP = /(^|\.)(localhost|127\.0\.0\.1|0\.0\.0\.0)$|sspark\.ai$|sandbox|e2b\.dev$|trycloudflare\.com$/i
export function publicBase(c: any): { origin: string; host: string; temp: boolean } {
  const cfg = String(c.env?.PUBLIC_URL || '').trim().replace(/\/+$/, '')
  if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(cfg)) { const u = new URL(cfg); return { origin: u.origin, host: u.host, temp: false } }
  const u = new URL(c.req.url)
  return { origin: u.origin, host: u.host, temp: TEMP.test(u.hostname) || u.protocol !== 'https:' }
}
