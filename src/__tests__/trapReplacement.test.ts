import { describe, expect, it } from 'vitest'
import { journalPerformedAt, trapReplacementTimeError } from '@/utils/trapReplacement'

describe('journalPerformedAt (BE-10A FIX-03)', () => {
  const now = new Date('2026-12-19T09:31:42.123Z')
  it('uses the submit moment (not the minute-rounded default) for an untouched trap replacement', () => {
    expect(journalPerformedAt({ value: '2026-12-19T16:31', initialValue: '2026-12-19T16:31', trapCreate: true, now })).toBe(now.toISOString())
  })
  it('keeps a value the user typed', () => {
    const v = journalPerformedAt({ value: '2026-12-19T10:00', initialValue: '2026-12-19T16:31', trapCreate: true, now })
    expect(v).toBe(new Date('2026-12-19T10:00').toISOString())
  })
  it('re-sends the stored time of a locked trap replacement journal exactly', () => {
    const stored = '2026-12-19T09:31:42.123456+00:00'
    expect(journalPerformedAt({ value: '2026-12-19T16:31', initialValue: '', trapCreate: false, lockedPerformedAt: stored })).toBe(stored)
  })
})

describe('trapReplacementTimeError', () => {
  const session = { id: '5', startedAt: '2026-12-19T09:00:00Z' }
  it('rejects a time not after the current session start', () => {
    expect(trapReplacementTimeError('2026-12-19T09:00:00Z', session)).toMatch(/bắt đầu phiên/)
  })
  it('rejects a time not after the latest photo of the current session', () => {
    const img = { trapSessionId: '5', capturedAt: '2026-12-19T09:31:30Z' }
    expect(trapReplacementTimeError('2026-12-19T09:31:00Z', session, img)).toMatch(/ảnh mới nhất/)
    expect(trapReplacementTimeError('2026-12-19T09:31:42Z', session, img)).toBeUndefined()
  })
  it('ignores photos of other sessions and stations without a session', () => {
    expect(trapReplacementTimeError('2026-12-19T09:10:00Z', session, { trapSessionId: '4', capturedAt: '2026-12-19T09:20:00Z' })).toBeUndefined()
    expect(trapReplacementTimeError('2026-12-19T09:10:00Z', null)).toBeUndefined()
  })
})
