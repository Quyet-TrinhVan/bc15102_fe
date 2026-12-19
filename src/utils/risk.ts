import { RISK_META } from '@/config/constants'
import type { AlertThreshold, RiskLevel } from '@/types'

/** Xác định mức cảnh báo theo số rầy trên tấm bẫy và bộ ngưỡng hiện hành. */
export function levelForCount(count: number, thresholds: AlertThreshold[]): RiskLevel {
  const sorted = [...thresholds].sort((a, b) => b.minCount - a.minCount)
  for (const t of sorted) {
    if (count >= t.minCount) return t.level
  }
  return 'NORMAL'
}

export function compareRisk(a: RiskLevel, b: RiskLevel) {
  return RISK_META[a].order - RISK_META[b].order
}

export function maxRisk(levels: RiskLevel[]): RiskLevel {
  return levels.reduce<RiskLevel>((acc, l) => (compareRisk(l, acc) > 0 ? l : acc), 'NORMAL')
}

export function thresholdRangeLabel(level: RiskLevel, thresholds: AlertThreshold[]) {
  const sorted = [...thresholds].sort((a, b) => a.minCount - b.minCount)
  const idx = sorted.findIndex((t) => t.level === level)
  const cur = sorted[idx]
  if (!cur) return ''
  const next = sorted[idx + 1]
  if (!next) return `≥ ${cur.minCount} con/bẫy`
  if (next.minCount - 1 <= cur.minCount) return `${cur.minCount} con/bẫy`
  return `${cur.minCount}–${next.minCount - 1} con/bẫy`
}
