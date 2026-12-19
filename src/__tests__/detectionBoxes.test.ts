import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@/types'
import { countAccepted, inferVerification, toBoxInputs } from '@/utils/detectionBoxes'

const model = (id: string, rejected = false): BoundingBox => ({ id, x: 0.1, y: 0.1, w: 0.05, h: 0.05, label: 'Rầy chổng cánh', confidence: 0.5, source: 'MODEL', rejected })
const local = (): BoundingBox => ({ id: 'local-_abc', x: 0.2, y: 0.2, w: 0.04, h: 0.04, label: 'Rầy chổng cánh', confidence: null, source: 'MANUAL' })

describe('toBoxInputs (DET-03 contract)', () => {
  it('model boxes keep id and are sent with source MODEL (backend default is MANUAL)', () => {
    const [b] = toBoxInputs([model('7', true)])
    expect(b).toEqual({ id: '7', x: 0.1, y: 0.1, w: 0.05, h: 0.05, source: 'MODEL', rejected: true })
  })
  it('manual boxes have no id and confidence null (never fabricated)', () => {
    const [b] = toBoxInputs([local()])
    expect(b.id).toBeUndefined()
    expect(b.source).toBe('MANUAL')
    expect(b.confidence).toBeNull()
  })
})

describe('inferVerification / countAccepted', () => {
  it('unchanged model output → VERIFIED', () => {
    expect(inferVerification([model('1'), model('2')])).toBe('VERIFIED')
  })
  it('rejecting a model box or adding a manual box → ADJUSTED', () => {
    expect(inferVerification([model('1', true), model('2')])).toBe('ADJUSTED')
    expect(inferVerification([model('1'), local()])).toBe('ADJUSTED')
  })
  it('count excludes rejected boxes and includes manual ones', () => {
    expect(countAccepted([model('1', true), model('2'), local()])).toBe(2)
    expect(countAccepted([])).toBe(0)
  })
})
