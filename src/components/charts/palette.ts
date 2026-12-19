/**
 * Bảng màu chuỗi dữ liệu (trạm). Đã kiểm định bằng validator dataviz:
 * lightness/chroma/CVD/normal-vision/contrast đều PASS trên nền trắng (thứ tự cố định).
 * Cố ý tránh xanh lá / vàng / cam / đỏ — các màu này dành riêng cho mức cảnh báo.
 */
export const SERIES_COLORS = ['#257de0', '#c2398a', '#7c5cf0', '#0e9f8a'] as const

/** Màu theo thực thể (vị trí trạm trong danh sách đầy đủ), không theo thứ hạng sau lọc. */
export function seriesColor(index: number) {
  return SERIES_COLORS[((index % SERIES_COLORS.length) + SERIES_COLORS.length) % SERIES_COLORS.length] ?? SERIES_COLORS[0]
}

export const AXIS_STYLE = { fontSize: 12, fill: '#64748B' }
export const GRID_COLOR = '#EDF1EE'
