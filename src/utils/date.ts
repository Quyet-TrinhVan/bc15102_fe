import type { Granularity } from '@/types'

/** Tiện ích ngày giờ. Lưu trữ ISO (UTC), hiển thị theo giờ Asia/Ho_Chi_Minh, định dạng tiếng Việt. */

const pad = (n: number) => n.toString().padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function endOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

export function addDays(d: Date, days: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + days)
  return x
}

export function addHours(d: Date, h: number) {
  return new Date(d.getTime() + h * 3_600_000)
}

export function atTime(d: Date, hh: number, mm = 0) {
  const x = new Date(d)
  x.setHours(hh, mm, 0, 0)
  return x
}

export function diffDays(a: Date, b: Date) {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86_400_000)
}

/** Múi giờ hiển thị cố định của hệ thống (máy chủ lưu UTC). */
export const DISPLAY_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const vnFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: DISPLAY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Thành phần ngày giờ của một thời điểm theo giờ Việt Nam (không phụ thuộc múi giờ trình duyệt). */
function vnParts(d: Date) {
  const parts = Object.fromEntries(vnFormatter.formatToParts(d).map((p) => [p.type, p.value]))
  return { y: parts.year ?? '', m: parts.month ?? '', d: parts.day ?? '', hh: parts.hour ?? '', mm: parts.minute ?? '' }
}

/** Ngày hôm nay theo lịch Asia/Ho_Chi_Minh (YYYY-MM-DD) — dùng cho bộ lọc ngày gửi backend. */
export function todayVN(now = new Date()) {
  const p = vnParts(now)
  return `${p.y}-${p.m}-${p.d}`
}

/** Ngày dạng YYYY-MM-DD hiển thị nguyên trạng (không đổi múi giờ); thời điểm ISO hiển thị theo giờ VN. */
export function formatDate(iso?: string | null) {
  if (!iso) return '—'
  if (iso.length === 10) {
    const d = fromISODate(iso)
    if (Number.isNaN(d.getTime())) return '—'
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
  }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const p = vnParts(d)
  return `${p.d}/${p.m}/${p.y}`
}

export function formatDateTime(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const p = vnParts(d)
  return `${p.hh}:${p.mm} ${p.d}/${p.m}/${p.y}`
}

export function formatTime(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const p = vnParts(d)
  return `${p.hh}:${p.mm}`
}

export function formatShortDate(iso: string) {
  if (iso.length === 10) {
    const d = fromISODate(iso)
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
  }
  const p = vnParts(new Date(iso))
  return `${p.d}/${p.m}`
}

export function formatRelative(iso?: string | null, now = new Date()) {
  if (!iso) return '—'
  const d = new Date(iso)
  const sec = Math.round((now.getTime() - d.getTime()) / 1000)
  if (sec < 0) return formatDateTime(iso)
  if (sec < 60) return 'Vừa xong'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} phút trước`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} giờ trước`
  const days = Math.floor(h / 24)
  if (days < 7) return `${days} ngày trước`
  return formatDate(iso)
}

/** Chuẩn hóa thời gian cho input datetime-local (giờ địa phương) */
export function toLocalInputValue(iso?: string) {
  const d = iso ? new Date(iso) : new Date()
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromLocalInputValue(v: string) {
  return new Date(v).toISOString()
}

/** Việt Nam không có giờ mùa hè: Asia/Ho_Chi_Minh luôn là UTC+07:00. */
const VN_OFFSET = '+07:00'
const LOCAL_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/

/**
 * Giá trị `datetime-local` hiểu là giờ Việt Nam (không phụ thuộc múi giờ trình duyệt) → ISO UTC.
 * Trả `null` khi giá trị không hợp lệ.
 */
export function fromVNInputValue(v: string): string | null {
  const m = LOCAL_INPUT_RE.exec(v.trim())
  if (!m) return null
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}${VN_OFFSET}`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Thời điểm ISO → giá trị `datetime-local` theo giờ Việt Nam. */
export function toVNInputValue(iso: string): string {
  const p = vnParts(new Date(iso))
  return `${p.y}-${p.m}-${p.d}T${p.hh}:${p.mm}`
}

/** ISO week number (Thứ hai là ngày đầu tuần) */
export function isoWeek(d: Date) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return { year: date.getUTCFullYear(), week: Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7) }
}

export function startOfWeek(d: Date) {
  const x = startOfDay(d)
  const day = x.getDay() || 7
  return addDays(x, 1 - day)
}

export function periodKey(d: Date, g: Granularity) {
  if (g === 'day') return toISODate(d)
  if (g === 'week') return toISODate(startOfWeek(d))
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export function periodLabel(key: string, g: Granularity) {
  if (g === 'day') return formatShortDate(key)
  if (g === 'week') {
    const start = fromISODate(key)
    const end = addDays(start, 6)
    return `${formatShortDate(toISODate(start))}–${formatShortDate(toISODate(end))}`
  }
  const [y, m] = key.split('-')
  return `T${Number(m)}/${y}`
}

export function enumeratePeriods(from: Date, to: Date, g: Granularity) {
  const keys: string[] = []
  let cur = startOfDay(from)
  const end = startOfDay(to)
  while (cur <= end) {
    const k = periodKey(cur, g)
    if (!keys.includes(k)) keys.push(k)
    cur = addDays(cur, 1)
  }
  return keys
}

export function inRange(iso: string, from?: string, to?: string) {
  const t = new Date(iso).getTime()
  if (from && t < startOfDay(fromISODate(from)).getTime()) return false
  if (to && t > endOfDay(fromISODate(to)).getTime()) return false
  return true
}
