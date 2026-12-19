import type { AlertCounts, AlertRow, AlertService } from '../contracts'
import { ALERT_FLOW, ALERT_STATUS_META, RISK_META } from '@/config/constants'
import type { DbState } from '@/mocks/storage/db'
import { ApiError, type Alert, type AlertHistoryEntry } from '@/types'
import { inRange } from '@/utils/date'
import { matchesSearch } from '@/utils/format'
import { uid } from '@/utils/random'
import { compareRisk } from '@/utils/risk'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'
import { pushActivity } from './events'
import { userName } from './selectors'

function toRow(s: DbState, a: Alert): AlertRow {
  const st = s.stations.find((x) => x.id === a.stationId)
  return {
    ...a,
    stationCode: st?.code ?? '—',
    stationName: st?.name ?? '—',
    farmName: s.farms.find((f) => f.id === a.farmId)?.name ?? '—',
    plotName: s.plots.find((p) => p.id === a.plotId)?.name ?? '—',
    assigneeName: userName(s, a.assigneeId ?? undefined),
  }
}

function addHistory(a: Alert, entry: Omit<AlertHistoryEntry, 'id' | 'at'>) {
  const at = nowIso()
  a.history.push({ id: uid('ah'), at, ...entry })
  a.updatedAt = at
}

function mutate(id: string, fn: (a: Alert, d: DbState, user: { id: string; fullName: string }) => void) {
  const { user } = requirePermission('alert:manage')
  return db.write((d) => {
    const a = d.alerts.find((x) => x.id === id) ?? notFound('cảnh báo')
    fn(a, d, user)
    return a
  })
}

function changeStatus(a: Alert, d: DbState, user: { id: string; fullName: string }, to: Alert['status'], note?: string) {
  const fromIdx = ALERT_FLOW.indexOf(a.status)
  const toIdx = ALERT_FLOW.indexOf(to)
  if (a.status === to) throw new ApiError('VALIDATION', 'Cảnh báo đã ở trạng thái này.', 400)
  const reopening = a.status === 'RESOLVED' && to === 'IN_PROGRESS'
  if (toIdx < fromIdx && !reopening)
    throw new ApiError('VALIDATION', 'Không thể chuyển ngược trạng thái theo quy trình xử lý.', 400)
  if (to === 'RESOLVED' && !note?.trim())
    throw new ApiError('VALIDATION', 'Vui lòng nhập ghi chú kết quả xử lý trước khi đóng cảnh báo.', 400, {
      note: 'Bắt buộc khi đóng cảnh báo',
    })
  const from = a.status
  a.status = to
  if (to === 'RESOLVED') {
    a.resolvedAt = nowIso()
    a.resolutionNote = note
  }
  if (reopening) {
    a.resolvedAt = undefined
    a.resolutionNote = undefined
  }
  if (!a.assigneeId && to !== 'NEW') a.assigneeId = user.id
  addHistory(a, {
    byUserId: user.id,
    action: to === 'ACKNOWLEDGED' ? 'ACKNOWLEDGED' : 'STATUS_CHANGED',
    fromStatus: from,
    toStatus: to,
    message: note?.trim() || `Chuyển trạng thái: ${ALERT_STATUS_META[from].label} → ${ALERT_STATUS_META[to].label}.`,
  })
  pushActivity(d, {
    kind: 'ALERT',
    title: `${a.code}: ${ALERT_STATUS_META[to].label}`,
    description: a.title,
    stationId: a.stationId,
    farmId: a.farmId,
    link: `/alerts/${a.id}`,
    actorName: user.fullName,
  })
  // Đánh dấu đã đọc thông báo liên quan khi có người tiếp nhận
  d.notifications.forEach((n) => {
    if (n.link === `/alerts/${a.id}`) n.read = true
  })
}

export const mockAlertService: AlertService = {
  list: (filter = {}) =>
    handle(() => {
      currentUser()
      const s = db.read()
      return s.alerts
        .filter((a) => !filter.farmId || a.farmId === filter.farmId)
        .filter((a) => !filter.stationId || a.stationId === filter.stationId)
        .filter((a) => !filter.level || filter.level === 'ALL' || a.level === filter.level)
        .filter((a) =>
          !filter.status || filter.status === 'ALL'
            ? true
            : filter.status === 'OPEN'
              ? a.status !== 'RESOLVED'
              : a.status === filter.status,
        )
        .filter((a) => !filter.assigneeId || a.assigneeId === filter.assigneeId)
        .filter((a) => inRange(a.createdAt, filter.from, filter.to))
        .map((a) => toRow(s, a))
        .filter((a) => matchesSearch(filter.search, a.code, a.title, a.stationCode, a.farmName, a.assigneeName))
        .sort((a, b) => {
          // Ưu tiên: chưa xử lý trước, mức cao trước, mới trước
          const openA = a.status === 'RESOLVED' ? 1 : 0
          const openB = b.status === 'RESOLVED' ? 1 : 0
          if (openA !== openB) return openA - openB
          const lv = compareRisk(b.level, a.level)
          if (lv !== 0 && openA === 0) return lv
          return b.createdAt.localeCompare(a.createdAt)
        })
    }),

  counts: (farmId) =>
    handle<AlertCounts>(() => {
      currentUser()
      const list = db.read().alerts.filter((a) => !farmId || a.farmId === farmId)
      const byStatus = { NEW: 0, ACKNOWLEDGED: 0, IN_PROGRESS: 0, RESOLVED: 0 }
      const byLevel = { NORMAL: 0, WATCH: 0, WARNING: 0, CRITICAL: 0 }
      for (const a of list) {
        byStatus[a.status] += 1
        byLevel[a.level] += 1
      }
      return { total: list.length, open: list.length - byStatus.RESOLVED, byStatus, byLevel }
    }, 200),

  get: (id) =>
    handle(() => {
      currentUser()
      const s = db.read()
      const alert = s.alerts.find((a) => a.id === id) ?? notFound('cảnh báo')
      const record = s.records.find((r) => r.id === alert.recordId)
      const detection = s.detections.find((x) => x.id === alert.detectionId)
      const image = detection ? s.images.find((i) => i.id === detection.imageId) : undefined
      const createdAt = new Date(alert.createdAt).getTime()
      const recentRecords = s.records
        .filter((r) => r.stationId === alert.stationId)
        .filter((r) => {
          const t = new Date(r.capturedAt).getTime()
          return t <= createdAt + 3 * 86_400_000 && t >= createdAt - 14 * 86_400_000
        })
        .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))
      return {
        alert,
        station: s.stations.find((x) => x.id === alert.stationId),
        farm: s.farms.find((f) => f.id === alert.farmId),
        plot: s.plots.find((p) => p.id === alert.plotId),
        record,
        detection,
        image,
        journals: s.journals.filter((j) => alert.journalIds.includes(j.id) || j.alertId === alert.id),
        recentRecords,
      }
    }),

  acknowledge: (id) =>
    handle(() =>
      mutate(id, (a, d, user) => {
        if (a.status !== 'NEW') throw new ApiError('VALIDATION', 'Cảnh báo đã được tiếp nhận trước đó.', 400)
        changeStatus(a, d, user, 'ACKNOWLEDGED', `${user.fullName} đã tiếp nhận cảnh báo.`)
      }),
    ),

  assign: (id, userId) =>
    handle(() => {
      requirePermission('alert:assign')
      return mutate(id, (a, d, user) => {
        const assignee = d.users.find((u) => u.id === userId && u.status === 'ACTIVE')
        if (!assignee) throw new ApiError('VALIDATION', 'Người phụ trách không hợp lệ.', 400)
        a.assigneeId = assignee.id
        addHistory(a, { byUserId: user.id, action: 'ASSIGNED', message: `Giao cho ${assignee.fullName} phụ trách.` })
        pushActivity(d, {
          kind: 'ALERT',
          title: `${a.code}: giao người phụ trách`,
          description: `${assignee.fullName} phụ trách xử lý cảnh báo ${RISK_META[a.level].label.toLowerCase()}.`,
          stationId: a.stationId,
          farmId: a.farmId,
          link: `/alerts/${a.id}`,
          actorName: user.fullName,
        })
      })
    }),

  updateStatus: (id, payload) => handle(() => mutate(id, (a, d, user) => changeStatus(a, d, user, payload.status, payload.note))),

  addNote: (id, note) =>
    handle(() =>
      mutate(id, (a, _d, user) => {
        if (!note.trim()) throw new ApiError('VALIDATION', 'Ghi chú không được để trống.', 400)
        addHistory(a, { byUserId: user.id, action: 'NOTE', message: note.trim() })
      }),
    ),

  addAttachment: async (id, file) => {
    const { compressImage } = await import('@/utils/file')
    const { dataUrl } = await compressImage(file, 1280, 0.78)
    return handle(() =>
      mutate(id, (a, _d, user) => {
        if (a.attachments.length >= 6) throw new ApiError('CONFLICT', 'Tối đa 6 ảnh đính kèm cho mỗi cảnh báo.', 409)
        a.attachments.push({ id: uid('att'), name: file.name, dataUrl, url: dataUrl, uploadedBy: user.id, uploadedAt: nowIso() })
        addHistory(a, { byUserId: user.id, action: 'ATTACHMENT', message: `Đính kèm ảnh "${file.name}".` })
      }),
    )
  },
}
