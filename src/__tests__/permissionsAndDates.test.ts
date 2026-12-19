import { describe, expect, it } from 'vitest'
import { hasPermission } from '@/stores/authStore'
import type { AuthSession } from '@/types'
import { formatDate, formatDateTime, todayVN } from '@/utils/date'

const session = (permissions: string[]) => ({ role: { permissions } }) as unknown as AuthSession

describe('hasPermission — UI gating follows the backend role permissions', () => {
  it('only grants what the backend session lists', () => {
    const farmer = session(['detection:run', 'detection:verify', 'alert:manage', 'journal:write', 'journal:delete', 'report:export'])
    expect(hasPermission(farmer, 'journal:delete')).toBe(true)
    expect(hasPermission(farmer, 'station:write')).toBe(false)
    expect(hasPermission(farmer, 'settings:thresholds')).toBe(false)
    expect(hasPermission(null, 'detection:run')).toBe(false)
  })
})

describe('dates are shown in Asia/Ho_Chi_Minh', () => {
  it('converts UTC timestamps to Vietnam time', () => {
    expect(formatDateTime('2026-12-18T20:30:00Z')).toContain('19/12/2026')
    expect(formatDateTime('2026-12-18T20:30:00Z')).toContain('03:30')
  })
  it('does not shift date-only values', () => {
    expect(formatDate('2026-12-19')).toBe('19/12/2026')
  })
  it('today is computed in Vietnam time', () => {
    expect(todayVN(new Date('2026-12-18T18:00:00Z'))).toBe('2026-12-19')
  })
})
