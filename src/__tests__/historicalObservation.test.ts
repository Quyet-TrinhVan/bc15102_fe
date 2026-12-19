import { describe, expect, it } from 'vitest'
import { formatDateTime, fromVNInputValue, toVNInputValue } from '@/utils/date'

/**
 * BE-10A.1: the detection form reads "Thời điểm quan sát" as Asia/Ho_Chi_Minh wall-clock time,
 * whatever the browser time zone (T24/T25). The vitest run uses the machine time zone; the
 * expected values below are fixed instants, so they hold in any zone.
 */
describe('fromVNInputValue', () => {
  it('reads the input as UTC+07:00 regardless of the browser time zone', () => {
    expect(fromVNInputValue('2026-12-17T17:09')).toBe('2026-12-17T10:09:00.000Z')
    // 00:30 local on 17/12 is still 16/12 in UTC: the local day is kept.
    expect(fromVNInputValue('2026-12-17T00:30')).toBe('2026-12-16T17:30:00.000Z')
    expect(fromVNInputValue('2026-12-17T17:09:30')).toBe('2026-12-17T10:09:30.000Z')
  })

  it('rejects empty or malformed values instead of guessing', () => {
    for (const bad of ['', '17/12/2026 17:09', '2026-12-17', '2026-13-40T99:99', 'abc']) {
      expect(fromVNInputValue(bad)).toBeNull()
    }
  })

  it('round-trips with the Vietnamese display', () => {
    const iso = fromVNInputValue('2026-11-30T23:45')
    expect(iso).not.toBeNull()
    expect(toVNInputValue(iso ?? '')).toBe('2026-11-30T23:45')
    expect(formatDateTime(iso ?? '')).toContain('30/11/2026')
    expect(formatDateTime(iso ?? '')).toContain('23:45')
  })

  it('never takes the date from a file name', () => {
    // The observation moment only comes from the input value.
    expect(fromVNInputValue('V1 B01 20260906 01.jpg')).toBeNull()
  })
})
