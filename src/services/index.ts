/**
 * Điểm truy cập duy nhất của tầng API. UI chỉ import từ "@/services".
 *
 * Adapter được chọn MỘT LẦN theo VITE_API_MODE tại thời điểm build:
 *  - mặc định / "http" / "api": backend FastAPI thật (httpServices)
 *  - "mock": dữ liệu giả lập — chỉ khi bật tường minh cho phát triển giao diện
 * Không có fallback sang mock khi backend lỗi.
 */
import type { ApiServices } from './contracts'
import { httpServices } from './api'
import { mockServices } from './mock'

// So sánh trực tiếp với hằng do Vite thay thế để bundle chế độ http loại bỏ toàn bộ mã mock.
const USE_MOCK = import.meta.env.VITE_API_MODE === 'mock'

export const services: ApiServices = USE_MOCK ? mockServices : httpServices

export const {
  authService,
  userService,
  farmService,
  plotService,
  stationService,
  detectionService,
  monitoringService,
  alertService,
  journalService,
  reportService,
  settingsService,
  notificationService,
} = services

export { tokenStorage } from './tokenStorage'
export { onUnauthorized } from './api/httpClient'
export type * from './contracts'

import { subscribeExternalChanges as mockSubscribe } from './mock/sync'
/** Lắng nghe thay đổi dữ liệu từ tab khác (chỉ có tác dụng ở chế độ mock). */
export const subscribeExternalChanges = (cb: () => void) => (USE_MOCK ? mockSubscribe(cb) : () => undefined)
