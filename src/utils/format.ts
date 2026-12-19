const nf = new Intl.NumberFormat('vi-VN')
const nf1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1 })

export const formatNumber = (n: number | null | undefined) => (n == null ? '—' : nf.format(n))
export const formatDecimal = (n: number) => nf1.format(n)
export const formatArea = (ha: number) => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(ha)} ha`
export const formatPercent = (v: number) => `${Math.round(v * 100)}%`

export function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 0) return '?'
  const last = parts[parts.length - 1] ?? ''
  const first = parts.length > 1 ? (parts[parts.length - 2] ?? '') : ''
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase() || '?'
}

export function maskEmail(email: string) {
  const [user, domain] = email.split('@')
  if (!user || !domain) return email
  return `${user.slice(0, 2)}${'*'.repeat(Math.max(1, user.length - 2))}@${domain}`
}

/** Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu */
export function normalizeText(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export function matchesSearch(search: string | undefined, ...fields: (string | undefined | null)[]) {
  if (!search?.trim()) return true
  const q = normalizeText(search)
  return fields.some((f) => f && normalizeText(f).includes(q))
}

export function formatBytes(bytes: number | null | undefined) {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${nf1.format(bytes / 1024)} KB`
  return `${nf1.format(bytes / (1024 * 1024))} MB`
}
