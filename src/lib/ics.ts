import { localPlus, toUtcStamp } from './dates'
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const fold = (l: string) => { const out: string[] = []; let s = l; while (s.length > 70) { out.push(s.slice(0, 70)); s = ' ' + s.slice(70) } out.push(s); return out.join('\r\n') }
export function buildIcs(items: { id: number; title: string; minutes: number; place: string; scheduled_at: string; uid?: string; summary?: string; desc?: string }[], origin: string) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Quest Coaching//JP', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:QUEST 行動予定', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H']
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  for (const a of items) {
    L.push('BEGIN:VEVENT', `UID:${a.uid || 'quest-' + a.id}@quest-coaching`, `DTSTAMP:${stamp}`,
      `DTSTART:${toUtcStamp(a.scheduled_at)}`, `DTEND:${toUtcStamp(localPlus(a.scheduled_at, a.minutes))}`,
      fold(`SUMMARY:${esc(a.summary || '★ ' + a.title)}`), fold(`LOCATION:${esc(a.place)}`), fold(`DESCRIPTION:${esc(a.desc || `予定の行動（${a.minutes}分）\n日程の変更・完了の提出: ${origin}/`)}`),
      'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:まもなく開始します', 'END:VALARM', 'END:VEVENT')
  }
  L.push('END:VCALENDAR'); return L.join('\r\n') + '\r\n'
}
