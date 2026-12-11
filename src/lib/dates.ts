// すべて日本時間(JST)で扱う。scheduled_at は 'YYYY-MM-DDTHH:MM'（JSTの壁時計）
const JST = 9 * 3600e3
export const nowJ = () => new Date(Date.now() + JST)
export const ymd = (d: Date) => d.toISOString().slice(0, 10)
export const todayJ = () => ymd(nowJ())
export const nowLocal = () => nowJ().toISOString().slice(0, 16)
export const parseYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
export const addDays = (s: string, n: number) => { const d = parseYmd(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d) }
export const weekStartOf = (s: string) => addDays(s, -((parseYmd(s).getUTCDay() + 6) % 7))
export const dow = (s: string) => (parseYmd(s.slice(0, 10)).getUTCDay() + 6) % 7 // 月=0
export const monthOf = (s: string) => s.slice(0, 7)
export function isLocal(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return false
  const d = new Date(s + ':00Z'); return !isNaN(d.getTime()) && d.toISOString().slice(0, 16) === s
}
export const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(parseYmd(s)) === s
export function localPlus(s: string, minutes: number) {
  return new Date(new Date(s + ':00Z').getTime() + minutes * 60000).toISOString().slice(0, 16)
}
export const toUtcStamp = (local: string) => new Date(new Date(local + ':00Z').getTime() - JST).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
