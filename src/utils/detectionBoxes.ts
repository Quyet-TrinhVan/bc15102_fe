import type { BoundingBox, BoundingBoxInput } from '@/types'

/** Tiền tố id của khung người dùng vừa vẽ, chưa lưu trên máy chủ. */
export const LOCAL_BOX_PREFIX = 'local-'

export const isLocalBox = (b: Pick<BoundingBox, 'id'>) => b.id.startsWith(LOCAL_BOX_PREFIX)

/**
 * Khung gửi khi xác nhận (DET-03). Hợp đồng backend:
 *  - khung của mô hình: gửi `id` + `source: 'MODEL'` (bắt buộc — mặc định phía máy chủ là MANUAL), máy chủ chỉ đọc `rejected`;
 *  - khung thủ công: không có `id`, `source: 'MANUAL'`, `confidence: null` (không bịa độ tin cậy).
 */
export function toBoxInputs(boxes: BoundingBox[]): BoundingBoxInput[] {
  return boxes.map((b) =>
    b.source === 'MODEL' && !isLocalBox(b)
      ? { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, source: 'MODEL', rejected: !!b.rejected }
      : { x: b.x, y: b.y, w: b.w, h: b.h, label: b.label, confidence: null, source: 'MANUAL', rejected: !!b.rejected },
  )
}

/** Trạng thái xác minh suy ra từ thay đổi (cùng quy tắc với backend): ADJUSTED khi loại khung mô hình hoặc có khung thủ công. */
export function inferVerification(boxes: BoundingBox[]): 'VERIFIED' | 'ADJUSTED' {
  return boxes.some((b) => (b.source === 'MODEL' && b.rejected) || b.source === 'MANUAL') ? 'ADJUSTED' : 'VERIFIED'
}

/** Số khung được tính (không bị loại). */
export const countAccepted = (boxes: BoundingBox[]) => boxes.filter((b) => !b.rejected).length
