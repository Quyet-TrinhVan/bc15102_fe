import { RISK_META } from '@/config/constants'
import type { Alert, AlertThreshold, RiskLevel } from '@/types'
import { compareRisk, levelForCount } from './risk'

/**
 * Quy tắc phát sinh cảnh báo (demo, có thể cấu hình ngưỡng tại Cài đặt):
 *  - Mức của bản ghi ≥ mức tối thiểu cấu hình, VÀ
 *  - Mức cao hơn mức cảnh báo cao nhất đã phát sinh trong cùng phiên bẫy, HOẶC
 *    đã ở mức cao nhất (CRITICAL) nhưng số rầy tăng so với cảnh báo gần nhất của phiên.
 * Tính theo từng phiên bẫy để không cộng trùng số rầy giữa các ảnh của cùng một tấm bẫy.
 */
export function evaluateAlertRule(params: {
  count: number
  thresholds: AlertThreshold[]
  minLevel: RiskLevel
  sessionAlerts: Pick<Alert, 'level' | 'pestCount' | 'createdAt'>[]
}): { create: boolean; level: RiskLevel; reason: string } {
  const level = levelForCount(params.count, params.thresholds)
  if (compareRisk(level, params.minLevel) < 0) {
    return { create: false, level, reason: `Mức ${RISK_META[level].label} thấp hơn mức tối thiểu phát sinh cảnh báo.` }
  }
  if (params.sessionAlerts.length === 0) return { create: true, level, reason: 'Lần đầu vượt ngưỡng trong phiên bẫy.' }
  const sorted = [...params.sessionAlerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const highest = sorted.reduce<RiskLevel>((acc, a) => (compareRisk(a.level, acc) > 0 ? a.level : acc), 'NORMAL')
  if (compareRisk(level, highest) > 0) return { create: true, level, reason: 'Mức cảnh báo tăng so với trước.' }
  const last = sorted[0]
  if (level === 'CRITICAL' && last && params.count > last.pestCount) {
    return { create: true, level, reason: 'Số rầy tiếp tục tăng khi đã ở mức cảnh báo cao.' }
  }
  return { create: false, level, reason: 'Đã có cảnh báo tương đương trong phiên bẫy hiện tại.' }
}

export function alertTitle(level: RiskLevel, stationCode: string, count: number) {
  switch (level) {
    case 'CRITICAL':
      return `Mật độ rầy vượt ngưỡng cao tại ${stationCode} (${count} con/bẫy)`
    case 'WARNING':
      return `Mật độ rầy tăng rõ tại ${stationCode} (${count} con/bẫy)`
    case 'WATCH':
      return `Cần theo dõi mật độ rầy tại ${stationCode} (${count} con/bẫy)`
    default:
      return `Mật độ rầy bình thường tại ${stationCode}`
  }
}

export function alertMessage(level: RiskLevel, stationName: string, plotName: string, count: number, thresholdLabel: string) {
  const base = `${stationName} (${plotName}) ghi nhận ${count} con rầy chổng cánh trên tấm bẫy hiện tại, thuộc ngưỡng "${RISK_META[level].label}" (${thresholdLabel}).`
  const tail =
    level === 'CRITICAL'
      ? ' Đề nghị ưu tiên kiểm tra thực địa, xác minh mật độ trên lộc non và tham vấn cán bộ bảo vệ thực vật trước khi quyết định biện pháp xử lý.'
      : level === 'WARNING'
        ? ' Đề nghị kiểm tra thực địa và xác minh kết quả nhận diện.'
        : ' Đề nghị theo dõi sát diễn biến trong các lần chụp tiếp theo.'
  return base + tail
}

/** Khuyến nghị kiểm tra — KHÔNG chỉ định thuốc, liều lượng hay biện pháp phun. */
export function inspectionRecommendations(level: RiskLevel): string[] {
  const common = [
    'Xác minh kết quả nhận diện trên ảnh bẫy (loại bỏ côn trùng khác, bụi bẩn bị nhận nhầm).',
    'Kiểm tra trực tiếp tấm bẫy tại trạm và tình trạng bám dính của bẫy.',
  ]
  if (level === 'WATCH') return [...common, 'Quan sát lộc non quanh trạm, ghi nhận có/không có rầy non và trứng.']
  if (level === 'WARNING')
    return [
      ...common,
      'Kiểm tra ngẫu nhiên lộc non trên các cây xung quanh trạm và ghi nhật ký kiểm tra dịch hại.',
      'Theo dõi số liệu các ngày tiếp theo để đánh giá xu hướng.',
    ]
  if (level === 'CRITICAL')
    return [
      ...common,
      'Kiểm tra thực địa toàn lô, ưu tiên các cây có lộc non, ghi nhận mật độ và triệu chứng vàng lá.',
      'Báo cáo và tham vấn cán bộ bảo vệ thực vật địa phương trước khi quyết định biện pháp xử lý.',
      'Ghi nhật ký canh tác đầy đủ cho mọi hoạt động phòng trừ đã thực hiện.',
    ]
  return common
}
