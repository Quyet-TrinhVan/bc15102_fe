/**
 * Cấu hình môi trường. Đọc từ biến VITE_* (xem .env.example).
 *
 * VITE_API_MODE:
 *  - "http" (hoặc "api"): gọi backend FastAPI thật — chế độ MẶC ĐỊNH và là chế độ demo (BE-09).
 *  - "mock": dữ liệu giả lập trong LocalStorage — CHỈ dùng cho phát triển giao diện khi bật tường minh.
 * Không có cơ chế tự chuyển sang mock khi backend lỗi.
 */
export type ApiMode = 'mock' | 'http'

const rawMode = (import.meta.env.VITE_API_MODE ?? '').toString().trim().toLowerCase()

function resolveMode(value: string): ApiMode {
  if (value === 'mock') return 'mock'
  return 'http'
}

export const env = {
  apiMode: resolveMode(rawMode),
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1').toString().trim(),
  /** Thời gian chờ tối đa cho một request thông thường (ms). Inference có thời gian chờ riêng. */
  requestTimeoutMs: Number(import.meta.env.VITE_API_TIMEOUT_MS ?? 30_000) || 30_000,
  /** Inference YOLO trên CPU có thể mất vài giây; backend tự giới hạn (AI_INFERENCE_TIMEOUT_SECONDS). */
  inferenceTimeoutMs: Number(import.meta.env.VITE_INFERENCE_TIMEOUT_MS ?? 120_000) || 120_000,
  mockLatencyMs: Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? 450) || 450,
  demoAnchorDate: (import.meta.env.VITE_DEMO_ANCHOR_DATE ?? '').toString().trim(),
  appName: 'AgriGuard AI',
  appVersion: '1.0.0-demo',
} as const

export const isMockMode = env.apiMode === 'mock'
