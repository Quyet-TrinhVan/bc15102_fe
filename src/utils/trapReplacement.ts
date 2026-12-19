import type { CaptureImage, TrapSession } from '@/types'
import { formatDateTime, fromLocalInputValue } from '@/utils/date'

/**
 * Thời điểm thực hiện gửi lên JRN-03/04 (BE-10A FIX-03).
 *
 * - Nhật ký thay bẫy đã lưu (khóa): gửi lại đúng giá trị đã lưu (backend so sánh chính xác, kể cả giây).
 * - Tạo nhật ký thay bẫy mà người dùng giữ nguyên thời gian mặc định: dùng thời điểm bấm Lưu
 *   (đồng hồ của thiết bị này, chính xác tới mili giây) — không làm tròn xuống phút, vì giá trị làm tròn
 *   có thể sớm hơn ảnh vừa chụp trong phiên hiện tại (backend trả 422). Đây KHÔNG phải giờ máy chủ:
 *   API nhật ký bắt buộc `performedAt`; backend vẫn kiểm tra và từ chối nếu không hợp lệ.
 * - Các trường hợp khác: giá trị người dùng nhập.
 */
export function journalPerformedAt(opts: {
  value: string
  initialValue: string
  trapCreate: boolean
  lockedPerformedAt?: string
  now?: Date
}): string {
  if (opts.lockedPerformedAt) return opts.lockedPerformedAt
  if (opts.trapCreate && opts.value === opts.initialValue) return (opts.now ?? new Date()).toISOString()
  return fromLocalInputValue(opts.value)
}

/**
 * Kiểm tra phía client (backend vẫn là nơi quyết định): thời điểm thay bẫy phải sau thời điểm bắt đầu
 * phiên hiện tại và sau ảnh mới nhất đã biết của phiên đó.
 */
export function trapReplacementTimeError(
  atIso: string,
  currentSession?: Pick<TrapSession, 'id' | 'startedAt'> | null,
  latestImage?: Pick<CaptureImage, 'trapSessionId' | 'capturedAt'> | null,
): string | undefined {
  const at = new Date(atIso).getTime()
  if (!currentSession) return undefined
  if (at <= new Date(currentSession.startedAt).getTime()) {
    return `Phải sau thời điểm bắt đầu phiên bẫy hiện tại (${formatDateTime(currentSession.startedAt)})`
  }
  if (latestImage && latestImage.trapSessionId === currentSession.id && at <= new Date(latestImage.capturedAt).getTime()) {
    return `Phải sau ảnh mới nhất của phiên hiện tại (${formatDateTime(latestImage.capturedAt)})`
  }
  return undefined
}
