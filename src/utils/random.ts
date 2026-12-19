/** Bộ sinh số ngẫu nhiên có hạt giống (deterministic) — đảm bảo dữ liệu demo nhất quán. */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function randomBetween(rand: () => number, min: number, max: number) {
  return min + (max - min) * rand()
}

let counter = 0
/** Sinh ID duy nhất phía client (mock). */
export function uid(prefix: string) {
  counter = (counter + 1) % 1_000_000
  const time = Date.now().toString(36)
  const rnd = Math.floor(Math.random() * 1e8).toString(36)
  return `${prefix}_${time}${counter.toString(36)}${rnd}`
}
