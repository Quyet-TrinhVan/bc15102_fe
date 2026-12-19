import { useMemo } from 'react'
import { useUiStore, type RangePreset } from '@/stores/uiStore'
import { addDays, fromISODate, toISODate, todayVN } from '@/utils/date'
import type { DateRange } from '@/types'

export const RANGE_PRESETS: { value: RangePreset; label: string; days?: number }[] = [
  { value: '7d', label: '7 ngày qua', days: 7 },
  { value: '14d', label: '14 ngày qua', days: 14 },
  { value: '30d', label: '30 ngày qua', days: 30 },
  { value: '90d', label: '90 ngày qua', days: 90 },
  { value: 'custom', label: 'Tùy chọn' },
]

export function rangeFromPreset(preset: RangePreset, customFrom?: string, customTo?: string): DateRange {
  const today = fromISODate(todayVN()) // "hôm nay" theo lịch Asia/Ho_Chi_Minh như backend
  if (preset === 'custom' && customFrom && customTo) return { from: customFrom, to: customTo }
  const days = RANGE_PRESETS.find((p) => p.value === preset)?.days ?? 30
  return { from: toISODate(addDays(today, -(days - 1))), to: toISODate(today) }
}

/** Khoảng thời gian toàn cục (chọn ở header). */
export function useDateRange(): DateRange & { preset: RangePreset } {
  const { rangePreset, customFrom, customTo } = useUiStore()
  return useMemo(
    () => ({ ...rangeFromPreset(rangePreset, customFrom, customTo), preset: rangePreset }),
    [rangePreset, customFrom, customTo],
  )
}

/** farmId toàn cục: undefined nếu chọn "Tất cả" */
export function useFarmScope() {
  const farmId = useUiStore((s) => s.farmId)
  return farmId === 'ALL' ? undefined : farmId
}
