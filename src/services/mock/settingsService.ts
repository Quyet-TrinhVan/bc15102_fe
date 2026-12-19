import type { SettingsService } from '../contracts'
import { RISK_LEVELS } from '@/config/constants'
import { ApiError } from '@/types'
import { levelForCount } from '@/utils/risk'
import { currentUser, db, handle, nowIso, requirePermission } from './core'
import { pushActivity, recomputeRecordLevels } from './events'

export const mockSettingsService: SettingsService = {
  get: () =>
    handle(() => {
      currentUser()
      return db.read().settings
    }, 200),

  updateThresholds: (thresholds) =>
    handle(() => {
      const { user } = requirePermission('settings:thresholds')
      const ordered = RISK_LEVELS.map((lv) => thresholds.find((t) => t.level === lv))
      if (ordered.some((t) => !t)) throw new ApiError('VALIDATION', 'Thiếu cấu hình cho một mức cảnh báo.', 400)
      const list = ordered.filter((t): t is NonNullable<typeof t> => !!t)
      if (list[0]?.minCount !== 0) throw new ApiError('VALIDATION', 'Mức "Bình thường" phải bắt đầu từ 0.', 400)
      for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1]
        const cur = list[i]
        if (prev && cur && cur.minCount <= prev.minCount)
          throw new ApiError('VALIDATION', 'Ngưỡng của mức sau phải lớn hơn mức trước.', 400)
      }
      return db.write((d) => {
        d.settings.thresholds = list.map((t) => ({ ...t }))
        d.settings.updatedAt = nowIso()
        recomputeRecordLevels(d, (c) => levelForCount(c, d.settings.thresholds))
        pushActivity(d, {
          kind: 'SYSTEM',
          title: 'Cập nhật ngưỡng cảnh báo',
          description: list.map((t) => `${t.label} ≥ ${t.minCount}`).join(' · '),
          link: '/settings?tab=thresholds',
          actorName: user.fullName,
        })
        return d.settings
      })
    }),

  updateNotifications: (input) =>
    handle(() => {
      currentUser()
      return db.write((d) => {
        d.settings.notifications = { ...input }
        d.settings.updatedAt = nowIso()
        return d.settings
      })
    }),

  updateSchedule: (input) =>
    handle(() => {
      requirePermission('settings:schedule')
      if (input.defaultCaptureTimes.length === 0) throw new ApiError('VALIDATION', 'Cần ít nhất một giờ chụp.', 400)
      return db.write((d) => {
        d.settings.schedule = { ...input, defaultCaptureTimes: [...input.defaultCaptureTimes].sort() }
        d.settings.updatedAt = nowIso()
        return d.settings
      })
    }),

  getStorageInfo: () =>
    handle(() => {
      currentUser()
      const s = db.read()
      return {
        bytes: db.sizeInBytes(),
        seededAt: s.seededAt,
        anchorDate: s.anchorDate,
        counts: {
          'Người dùng': s.users.length,
          'Vườn sản xuất': s.farms.length,
          'Lô sản xuất': s.plots.length,
          'Trạm giám sát': s.stations.length,
          'Phiên bẫy': s.trapSessions.length,
          'Kết quả nhận diện AI': s.detections.length,
          'Bản ghi giám sát': s.records.length,
          'Cảnh báo': s.alerts.length,
          'Nhật ký canh tác': s.journals.length,
          'Lịch sử bảo trì': s.maintenance.length,
        },
      }
    }, 150),

  resetDemoData: () =>
    handle(() => {
      requirePermission('demo:reset')
      db.reset()
    }, 900),
}
