import { DETECTION_TARGET } from '@/config/constants'
import type { BoundingBox } from '@/types'
import { mulberry32, randomBetween } from '@/utils/random'
import { insectLayout, parseTrapRef, trapBoxes, TRAP_IMAGE_HEIGHT, TRAP_IMAGE_WIDTH } from './trapImage'

/** Bounding box demo cho ảnh bẫy sinh bằng SVG (biết trước vị trí côn trùng). */
export function buildDemoBoxes(imageRef: string, idPrefix: string, opts?: { falsePositive?: boolean }): BoundingBox[] {
  const parsed = parseTrapRef(imageRef)
  if (!parsed) return []
  const rand = mulberry32(parsed.seed ^ (parsed.psyllids * 7919))
  const boxes: BoundingBox[] = trapBoxes(parsed).map((b, i) => ({
    id: `${idPrefix}_b${i}`,
    ...b,
    label: DETECTION_TARGET.name,
    confidence: Number(randomBetween(rand, 0.74, 0.96).toFixed(2)),
    source: 'MODEL',
  }))
  if (opts?.falsePositive && parsed.others > 0) {
    const other = insectLayout(parsed.seed).others[0]
    if (other) {
      const s = other.size * 1.4
      boxes.push({
        id: `${idPrefix}_fp`,
        x: Math.max(0, other.x - s / 2),
        y: Math.max(0, other.y - (s / 2) * (TRAP_IMAGE_WIDTH / TRAP_IMAGE_HEIGHT)),
        w: s,
        h: s * (TRAP_IMAGE_WIDTH / TRAP_IMAGE_HEIGHT),
        label: DETECTION_TARGET.name,
        confidence: 0.52,
        source: 'MODEL',
        rejected: true,
      })
    }
  }
  return boxes
}

/**
 * Bounding box mô phỏng cho ảnh người dùng tải lên.
 * KHÔNG phải kết quả của mô hình AI thật — chỉ để trình diễn giao diện.
 */
export function buildSimulatedBoxes(seed: number, idPrefix: string): BoundingBox[] {
  const rand = mulberry32(seed)
  const n = 3 + Math.floor(rand() * 8)
  const boxes: BoundingBox[] = []
  for (let i = 0; i < n; i++) {
    let x = 0
    let y = 0
    const w = randomBetween(rand, 0.035, 0.06)
    const h = w * randomBetween(rand, 1.0, 1.4)
    for (let k = 0; k < 30; k++) {
      x = randomBetween(rand, 0.06, 0.9)
      y = randomBetween(rand, 0.08, 0.86)
      if (boxes.every((b) => Math.abs(b.x - x) > 0.07 || Math.abs(b.y - y) > 0.08)) break
    }
    boxes.push({
      id: `${idPrefix}_s${i}`,
      x,
      y,
      w,
      h,
      label: DETECTION_TARGET.name,
      confidence: Number(randomBetween(rand, 0.55, 0.9).toFixed(2)),
      source: 'MODEL',
    })
  }
  return boxes
}

export function countBoxes(boxes: BoundingBox[]) {
  return boxes.filter((b) => !b.rejected).length
}

export function avgConfidence(boxes: BoundingBox[]) {
  const model = boxes.filter((b) => b.source === 'MODEL' && !b.rejected)
  if (model.length === 0) return 0
  return Number((model.reduce((s, b) => s + (b.confidence ?? 0), 0) / model.length).toFixed(2))
}
