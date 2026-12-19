/**
 * Sinh ảnh bẫy dính màu vàng (SVG) cho dữ liệu demo.
 *
 * Vị trí côn trùng được sinh từ hạt giống (seed) cố định → ảnh chụp các ngày khác nhau
 * trong cùng một phiên bẫy có cùng các con rầy cũ + rầy mới, giống thực tế.
 * Nhờ biết trước tọa độ, bounding box demo khớp chính xác với hình vẽ.
 *
 * Tham chiếu ảnh: "trap:<seed>:<psyllids>:<others>"
 */
import { hashString, mulberry32, randomBetween } from '@/utils/random'

export const TRAP_IMAGE_WIDTH = 1200
export const TRAP_IMAGE_HEIGHT = 900

export interface InsectPlacement {
  x: number // tâm, 0–1
  y: number
  angle: number
  size: number // chiều dài thân tương đối theo chiều rộng ảnh
  kind: 'psyllid' | 'fly' | 'gnat' | 'debris'
  tone: number
}

const MAX_PSYLLIDS = 40
const MAX_OTHERS = 14

/** Danh sách vị trí cố định theo seed; lấy n phần tử đầu tiên cho ảnh có n con. */
export function insectLayout(seed: number) {
  const rand = mulberry32(seed)
  const psyllids: InsectPlacement[] = []
  const others: InsectPlacement[] = []
  const taken: { x: number; y: number; r: number }[] = []

  const place = (r: number) => {
    for (let attempt = 0; attempt < 60; attempt++) {
      const x = randomBetween(rand, 0.07, 0.93)
      const y = randomBetween(rand, 0.1, 0.9)
      if (taken.every((t) => Math.hypot((t.x - x) * 1.33, t.y - y) > t.r + r)) {
        taken.push({ x, y, r })
        return { x, y }
      }
    }
    const x = randomBetween(rand, 0.07, 0.93)
    const y = randomBetween(rand, 0.1, 0.9)
    taken.push({ x, y, r })
    return { x, y }
  }

  for (let i = 0; i < MAX_PSYLLIDS; i++) {
    const p = place(0.075)
    psyllids.push({
      ...p,
      angle: randomBetween(rand, -180, 180),
      size: randomBetween(rand, 0.04, 0.047),
      kind: 'psyllid',
      tone: rand(),
    })
  }
  const kinds: InsectPlacement['kind'][] = ['fly', 'gnat', 'debris', 'gnat', 'debris', 'fly', 'debris']
  for (let i = 0; i < MAX_OTHERS; i++) {
    const kind = kinds[i % kinds.length] ?? 'debris'
    const p = place(kind === 'fly' ? 0.08 : 0.04)
    others.push({
      ...p,
      angle: randomBetween(rand, -180, 180),
      size: kind === 'fly' ? randomBetween(rand, 0.05, 0.06) : randomBetween(rand, 0.015, 0.025),
      kind,
      tone: rand(),
    })
  }
  return { psyllids, others }
}

export interface ParsedTrapRef {
  seed: number
  psyllids: number
  others: number
}

export function makeTrapRef(seed: number, psyllids: number, others: number) {
  return `trap:${seed}:${Math.min(MAX_PSYLLIDS, Math.max(0, psyllids))}:${Math.min(MAX_OTHERS, Math.max(0, others))}`
}

export function parseTrapRef(ref: string): ParsedTrapRef | null {
  if (!ref.startsWith('trap:')) return null
  const [, s, p, o] = ref.split(':')
  const seed = Number(s)
  if (!Number.isFinite(seed)) return null
  return { seed, psyllids: Number(p) || 0, others: Number(o) || 0 }
}

/** Bounding box (0–1) của các con rầy trên ảnh demo. */
export function trapBoxes(ref: ParsedTrapRef) {
  const { psyllids } = insectLayout(ref.seed)
  return psyllids.slice(0, ref.psyllids).map((p) => {
    // Thân dài ~size*W; bao gồm cánh và chân → hộp rộng hơn một chút theo cả hai trục
    const len = p.size * 1.35
    const rad = (p.angle * Math.PI) / 180
    const halfW = (Math.abs(Math.cos(rad)) * len + Math.abs(Math.sin(rad)) * len * 0.55) / 2
    const halfHpx = (Math.abs(Math.sin(rad)) * len + Math.abs(Math.cos(rad)) * len * 0.55) / 2
    const halfH = halfHpx * (TRAP_IMAGE_WIDTH / TRAP_IMAGE_HEIGHT)
    return {
      x: Math.max(0, p.x - halfW - 0.006),
      y: Math.max(0, p.y - halfH - 0.008),
      w: Math.min(1, halfW * 2 + 0.012),
      h: Math.min(1, halfH * 2 + 0.016),
    }
  })
}

function psyllidSvg(p: InsectPlacement) {
  const W = TRAP_IMAGE_WIDTH
  const H = TRAP_IMAGE_HEIGHT
  const cx = p.x * W
  const cy = p.y * H
  const L = p.size * W // chiều dài thân
  const body = p.tone > 0.5 ? '#5b3d22' : '#6e4a2a'
  const wing = p.tone > 0.5 ? '#b89a72' : '#a88a62'
  // Rầy chổng cánh: thân thuôn, đầu nhỏ, cánh lốm đốm khép mái nhà, phần đuôi nâng cao
  return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${p.angle.toFixed(1)})">
  <ellipse cx="${(L * 0.08).toFixed(1)}" cy="2.5" rx="${(L * 0.62).toFixed(1)}" ry="${(L * 0.2).toFixed(1)}" fill="#3a2a12" opacity="0.18"/>
  <g stroke="#3b2814" stroke-width="1.1" stroke-linecap="round" fill="none">
    <path d="M${(-L * 0.1).toFixed(1)} ${(-L * 0.1).toFixed(1)} l${(-L * 0.12).toFixed(1)} ${(-L * 0.2).toFixed(1)}"/>
    <path d="M${(L * 0.05).toFixed(1)} ${(-L * 0.11).toFixed(1)} l${(L * 0.02).toFixed(1)} ${(-L * 0.24).toFixed(1)}"/>
    <path d="M${(L * 0.18).toFixed(1)} ${(-L * 0.1).toFixed(1)} l${(L * 0.16).toFixed(1)} ${(-L * 0.18).toFixed(1)}"/>
    <path d="M${(-L * 0.1).toFixed(1)} ${(L * 0.1).toFixed(1)} l${(-L * 0.12).toFixed(1)} ${(L * 0.2).toFixed(1)}"/>
    <path d="M${(L * 0.05).toFixed(1)} ${(L * 0.11).toFixed(1)} l${(L * 0.02).toFixed(1)} ${(L * 0.24).toFixed(1)}"/>
    <path d="M${(L * 0.18).toFixed(1)} ${(L * 0.1).toFixed(1)} l${(L * 0.16).toFixed(1)} ${(L * 0.18).toFixed(1)}"/>
    <path d="M${(-L * 0.46).toFixed(1)} -1.5 q${(-L * 0.14).toFixed(1)} ${(-L * 0.08).toFixed(1)} ${(-L * 0.24).toFixed(1)} ${(-L * 0.04).toFixed(1)}"/>
    <path d="M${(-L * 0.46).toFixed(1)} 1.5 q${(-L * 0.14).toFixed(1)} ${(L * 0.08).toFixed(1)} ${(-L * 0.24).toFixed(1)} ${(L * 0.04).toFixed(1)}"/>
  </g>
  <path d="M${(-L * 0.05).toFixed(1)} 0 C ${(L * 0.2).toFixed(1)} ${(-L * 0.3).toFixed(1)}, ${(L * 0.62).toFixed(1)} ${(-L * 0.2).toFixed(1)}, ${(L * 0.72).toFixed(1)} 0 C ${(L * 0.62).toFixed(1)} ${(L * 0.2).toFixed(1)}, ${(L * 0.2).toFixed(1)} ${(L * 0.3).toFixed(1)}, ${(-L * 0.05).toFixed(1)} 0 Z" fill="${wing}" opacity="0.88" stroke="#7a5a35" stroke-width="0.8"/>
  <g fill="#6b4a2a" opacity="0.75">
    <circle cx="${(L * 0.25).toFixed(1)}" cy="${(-L * 0.06).toFixed(1)}" r="${(L * 0.035).toFixed(1)}"/>
    <circle cx="${(L * 0.42).toFixed(1)}" cy="${(L * 0.05).toFixed(1)}" r="${(L * 0.03).toFixed(1)}"/>
    <circle cx="${(L * 0.55).toFixed(1)}" cy="${(-L * 0.04).toFixed(1)}" r="${(L * 0.028).toFixed(1)}"/>
    <circle cx="${(L * 0.33).toFixed(1)}" cy="${(L * 0.11).toFixed(1)}" r="${(L * 0.025).toFixed(1)}"/>
  </g>
  <ellipse cx="${(-L * 0.12).toFixed(1)}" cy="0" rx="${(L * 0.26).toFixed(1)}" ry="${(L * 0.11).toFixed(1)}" fill="${body}"/>
  <ellipse cx="${(-L * 0.4).toFixed(1)}" cy="0" rx="${(L * 0.08).toFixed(1)}" ry="${(L * 0.09).toFixed(1)}" fill="#4a2f18"/>
  <circle cx="${(-L * 0.43).toFixed(1)}" cy="${(-L * 0.06).toFixed(1)}" r="${(L * 0.03).toFixed(1)}" fill="#a2241a"/>
  <circle cx="${(-L * 0.43).toFixed(1)}" cy="${(L * 0.06).toFixed(1)}" r="${(L * 0.03).toFixed(1)}" fill="#a2241a"/>
</g>`
}

function otherSvg(p: InsectPlacement) {
  const W = TRAP_IMAGE_WIDTH
  const H = TRAP_IMAGE_HEIGHT
  const cx = (p.x * W).toFixed(1)
  const cy = (p.y * H).toFixed(1)
  const L = p.size * W
  if (p.kind === 'fly') {
    return `<g transform="translate(${cx} ${cy}) rotate(${p.angle.toFixed(1)})">
  <ellipse cx="${(L * 0.15).toFixed(1)}" cy="${(-L * 0.28).toFixed(1)}" rx="${(L * 0.36).toFixed(1)}" ry="${(L * 0.16).toFixed(1)}" fill="#cfd6dc" opacity="0.65" stroke="#8b949c" stroke-width="0.8" transform="rotate(-24)"/>
  <ellipse cx="${(L * 0.15).toFixed(1)}" cy="${(L * 0.28).toFixed(1)}" rx="${(L * 0.36).toFixed(1)}" ry="${(L * 0.16).toFixed(1)}" fill="#cfd6dc" opacity="0.65" stroke="#8b949c" stroke-width="0.8" transform="rotate(24)"/>
  <ellipse cx="0" cy="0" rx="${(L * 0.42).toFixed(1)}" ry="${(L * 0.17).toFixed(1)}" fill="#2f3438"/>
  <circle cx="${(-L * 0.42).toFixed(1)}" cy="0" r="${(L * 0.13).toFixed(1)}" fill="#3a2422"/>
</g>`
  }
  if (p.kind === 'gnat') {
    return `<g transform="translate(${cx} ${cy}) rotate(${p.angle.toFixed(1)})" opacity="0.85">
  <ellipse cx="0" cy="0" rx="${(L * 0.5).toFixed(1)}" ry="${(L * 0.14).toFixed(1)}" fill="#1f2326"/>
  <ellipse cx="${(L * 0.1).toFixed(1)}" cy="${(-L * 0.3).toFixed(1)}" rx="${(L * 0.3).toFixed(1)}" ry="${(L * 0.12).toFixed(1)}" fill="#e3e7ea" opacity="0.7"/>
  <ellipse cx="${(L * 0.1).toFixed(1)}" cy="${(L * 0.3).toFixed(1)}" rx="${(L * 0.3).toFixed(1)}" ry="${(L * 0.12).toFixed(1)}" fill="#e3e7ea" opacity="0.7"/>
</g>`
  }
  return `<g transform="translate(${cx} ${cy}) rotate(${p.angle.toFixed(1)})" opacity="${(0.35 + p.tone * 0.35).toFixed(2)}">
  <path d="M0 0 l${(L * 0.6).toFixed(1)} ${(L * 0.2).toFixed(1)} l${(-L * 0.3).toFixed(1)} ${(L * 0.4).toFixed(1)} z" fill="#7a6a3a"/>
</g>`
}

const cache = new Map<string, string>()

/** Trả về chuỗi SVG ảnh bẫy. */
export function renderTrapSvg(ref: ParsedTrapRef) {
  const W = TRAP_IMAGE_WIDTH
  const H = TRAP_IMAGE_HEIGHT
  const rand = mulberry32(ref.seed ^ 0x9e3779b9)
  const { psyllids, others } = insectLayout(ref.seed)
  const tilt = randomBetween(rand, -1.2, 1.2).toFixed(2)
  const light = randomBetween(rand, 0.18, 0.32).toFixed(2)

  const specks: string[] = []
  for (let i = 0; i < 90; i++) {
    const x = (rand() * W).toFixed(0)
    const y = (rand() * H).toFixed(0)
    const r = (0.6 + rand() * 1.6).toFixed(1)
    specks.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#8a7a2a" opacity="${(0.15 + rand() * 0.3).toFixed(2)}"/>`)
  }

  const grid: string[] = []
  for (let gx = 1; gx < 12; gx++) {
    grid.push(`<line x1="${gx * 100}" y1="0" x2="${gx * 100}" y2="${H}" stroke="#c8a600" stroke-width="${gx % 4 === 0 ? 1.6 : 0.8}" opacity="0.5"/>`)
  }
  for (let gy = 1; gy < 9; gy++) {
    grid.push(`<line x1="0" y1="${gy * 100}" x2="${W}" y2="${gy * 100}" stroke="#c8a600" stroke-width="${gy % 4 === 0 ? 1.6 : 0.8}" opacity="0.5"/>`)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <radialGradient id="g" cx="0.42" cy="0.38" r="0.85">
    <stop offset="0" stop-color="#fff27a"/>
    <stop offset="0.55" stop-color="#f6dc2a"/>
    <stop offset="1" stop-color="#d9b70c"/>
  </radialGradient>
  <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="${light}"/>
    <stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="#3d4a3a"/>
<g transform="rotate(${tilt} ${W / 2} ${H / 2})">
  <rect x="-20" y="-20" width="${W + 40}" height="${H + 40}" fill="url(#g)"/>
  ${grid.join('')}
  ${specks.join('')}
  ${others.slice(0, ref.others).map(otherSvg).join('')}
  ${psyllids.slice(0, ref.psyllids).map(psyllidSvg).join('')}
  <rect x="-20" y="-20" width="${W + 40}" height="${H + 40}" fill="url(#sheen)"/>
</g>
</svg>`
}

export function trapImageUrl(ref: ParsedTrapRef) {
  const key = `${ref.seed}:${ref.psyllids}:${ref.others}`
  const hit = cache.get(key)
  if (hit) return hit
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderTrapSvg(ref))}`
  if (cache.size > 300) cache.clear()
  cache.set(key, url)
  return url
}

/** Phân giải imageRef → URL hiển thị được trong <img>. */
export function resolveImageUrl(imageRef?: string) {
  if (!imageRef) return ''
  const parsed = parseTrapRef(imageRef)
  if (parsed) return trapImageUrl(parsed)
  return imageRef
}

export function seedFromString(s: string) {
  return hashString(s) % 2_000_000_000
}
