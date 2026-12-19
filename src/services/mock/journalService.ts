import type { JournalService } from '../contracts'
import { JOURNAL_TYPE_META } from '@/config/constants'
import { seedFromString } from '@/mocks/trapImage'
import type { DbState } from '@/mocks/storage/db'
import { ApiError, type FarmJournal, type JournalInput, type TrapSession } from '@/types'
import { inRange } from '@/utils/date'
import { matchesSearch } from '@/utils/format'
import { uid } from '@/utils/random'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'
import { pushActivity, pushNotification } from './events'

function validate(d: DbState, input: JournalInput) {
  if (!d.farms.some((f) => f.id === input.farmId)) throw new ApiError('VALIDATION', 'Vườn không hợp lệ.', 400)
  if (input.plotId && !d.plots.some((p) => p.id === input.plotId && p.farmId === input.farmId))
    throw new ApiError('VALIDATION', 'Lô sản xuất không thuộc vườn đã chọn.', 400, { plotId: 'Lô không hợp lệ' })
  if (input.stationId && !d.stations.some((s) => s.id === input.stationId && s.farmId === input.farmId))
    throw new ApiError('VALIDATION', 'Trạm không thuộc vườn đã chọn.', 400, { stationId: 'Trạm không hợp lệ' })
  if (input.type === 'TRAP_REPLACEMENT' && !input.stationId)
    throw new ApiError('VALIDATION', 'Vui lòng chọn trạm được thay bẫy.', 400, { stationId: 'Bắt buộc với loại "Thay bẫy dính"' })
}

/** Thay bẫy: đóng phiên hiện tại và mở phiên bẫy mới → số đếm bắt đầu lại từ 0, tránh cộng trùng. */
function startNewTrapSession(d: DbState, stationId: string, at: string, journalId: string) {
  const station = d.stations.find((s) => s.id === stationId) ?? notFound('trạm giám sát')
  const current = d.trapSessions.find((t) => t.id === station.currentTrapSessionId)
  if (current) {
    if (new Date(at).getTime() <= new Date(current.startedAt).getTime())
      throw new ApiError('VALIDATION', 'Thời điểm thay bẫy phải sau thời điểm bắt đầu phiên bẫy hiện tại.', 400, {
        performedAt: 'Phải sau lần thay bẫy trước',
      })
    current.status = 'CLOSED'
    current.endedAt = at
  }
  const id = uid('ts')
  const session: TrapSession = {
    id,
    code: `TS-${station.code}-${at.slice(0, 10).replace(/-/g, '')}${d.trapSessions.filter((t) => t.stationId === stationId).length + 1}`,
    stationId,
    startedAt: at,
    status: 'ACTIVE',
    trapType: 'Bẫy dính màu vàng 20×25 cm',
    imageSeed: seedFromString(`${stationId}:${id}`),
    journalId,
    note: 'Phiên bẫy mới tạo từ nhật ký thay bẫy.',
  }
  d.trapSessions.push(session)
  station.currentTrapSessionId = id
  station.updatedAt = nowIso()
  return session
}

function linkAlert(d: DbState, j: FarmJournal, userId: string) {
  if (!j.alertId) return
  const a = d.alerts.find((x) => x.id === j.alertId)
  if (!a) return
  if (!a.journalIds.includes(j.id)) a.journalIds.push(j.id)
  a.history.push({ id: uid('ah'), at: nowIso(), byUserId: userId, action: 'JOURNAL_LINKED', message: `Liên kết nhật ký "${j.title}" (${j.code}).` })
  a.updatedAt = nowIso()
}

export const mockJournalService: JournalService = {
  list: (filter = {}) =>
    handle(() => {
      currentUser()
      const s = db.read()
      return s.journals
        .filter((j) => !filter.farmId || j.farmId === filter.farmId)
        .filter((j) => !filter.plotId || j.plotId === filter.plotId)
        .filter((j) => !filter.stationId || j.stationId === filter.stationId)
        .filter((j) => !filter.alertId || j.alertId === filter.alertId)
        .filter((j) => !filter.type || filter.type === 'ALL' || j.type === filter.type)
        .filter((j) => inRange(j.performedAt, filter.from, filter.to))
        .filter((j) => matchesSearch(filter.search, j.title, j.content, j.code, j.performedBy, j.resultNote))
        .sort((a, b) => b.performedAt.localeCompare(a.performedAt))
    }),

  get: (id) =>
    handle(() => {
      currentUser()
      return db.read().journals.find((j) => j.id === id) ?? notFound('nhật ký')
    }),

  create: (input) =>
    handle(() => {
      const { user } = requirePermission('journal:write')
      return db.write((d) => {
        validate(d, input)
        const n = (d.counters.journal ?? d.journals.length) + 1
        d.counters.journal = n
        const now = nowIso()
        const id = uid('jr')
        const journal: FarmJournal = {
          id,
          code: `NK-${n.toString().padStart(4, '0')}`,
          title: input.title.trim(),
          type: input.type,
          farmId: input.farmId,
          plotId: input.plotId || undefined,
          stationId: input.stationId || undefined,
          performedAt: input.performedAt,
          performedBy: input.performedBy.trim(),
          createdBy: user.id,
          content: input.content.trim(),
          attachments: [],
          alertId: input.alertId || undefined,
          outcome: input.outcome,
          resultNote: input.resultNote.trim(),
          createdAt: now,
          updatedAt: now,
        }
        const station = d.stations.find((x) => x.id === journal.stationId)
        if (journal.type === 'TRAP_REPLACEMENT' && journal.stationId) {
          const session = startNewTrapSession(d, journal.stationId, journal.performedAt, id)
          journal.trapSessionId = session.id
          pushNotification(d, {
            kind: 'JOURNAL',
            title: `Đã tạo phiên bẫy mới tại ${station?.code ?? ''}`,
            message: `Phiên ${session.code} bắt đầu — số đếm rầy của tấm bẫy mới bắt đầu từ 0.`,
            link: `/stations/${journal.stationId}?tab=traps`,
          })
        }
        d.journals.push(journal)
        linkAlert(d, journal, user.id)
        pushActivity(d, {
          kind: journal.type === 'TRAP_REPLACEMENT' ? 'TRAP_REPLACEMENT' : journal.type === 'DEVICE_MAINTENANCE' ? 'MAINTENANCE' : 'JOURNAL',
          title:
            journal.type === 'TRAP_REPLACEMENT'
              ? `Thay bẫy tại ${station?.code ?? ''}`
              : `Cập nhật nhật ký: ${journal.title}`,
          description: `${JOURNAL_TYPE_META[journal.type].label} — ${journal.resultNote || journal.content}`.slice(0, 180),
          stationId: journal.stationId,
          farmId: journal.farmId,
          link: `/journals?id=${journal.id}`,
          actorName: user.fullName,
        })
        return journal
      })
    }),

  update: (id, input) =>
    handle(() => {
      const { user } = requirePermission('journal:write')
      return db.write((d) => {
        validate(d, input)
        const j = d.journals.find((x) => x.id === id) ?? notFound('nhật ký')
        if (j.type === 'TRAP_REPLACEMENT' && (input.type !== 'TRAP_REPLACEMENT' || input.stationId !== j.stationId))
          throw new ApiError(
            'VALIDATION',
            'Nhật ký thay bẫy đã tạo phiên bẫy mới — không thể đổi loại hoặc trạm. Hãy tạo nhật ký mới nếu cần.',
            400,
          )
        if (j.type !== 'TRAP_REPLACEMENT' && input.type === 'TRAP_REPLACEMENT')
          throw new ApiError('VALIDATION', 'Hãy tạo nhật ký mới để ghi nhận thay bẫy (hệ thống sẽ tạo phiên bẫy mới).', 400)
        const prevAlert = j.alertId
        Object.assign(j, {
          title: input.title.trim(),
          farmId: input.farmId,
          plotId: input.plotId || undefined,
          stationId: input.stationId || undefined,
          performedAt: j.type === 'TRAP_REPLACEMENT' ? j.performedAt : input.performedAt,
          performedBy: input.performedBy.trim(),
          content: input.content.trim(),
          alertId: input.alertId || undefined,
          outcome: input.outcome,
          resultNote: input.resultNote.trim(),
          updatedAt: nowIso(),
        })
        if (j.alertId && j.alertId !== prevAlert) linkAlert(d, j, user.id)
        if (prevAlert && prevAlert !== j.alertId) {
          const a = d.alerts.find((x) => x.id === prevAlert)
          if (a) a.journalIds = a.journalIds.filter((x) => x !== j.id)
        }
        return j
      })
    }),

  remove: (id) =>
    handle(() => {
      requirePermission('journal:delete')
      db.write((d) => {
        const j = d.journals.find((x) => x.id === id) ?? notFound('nhật ký')
        if (j.type === 'TRAP_REPLACEMENT' && j.trapSessionId) {
          const hasRecords = d.records.some((r) => r.trapSessionId === j.trapSessionId)
          if (hasRecords)
            throw new ApiError(
              'CONFLICT',
              'Phiên bẫy tạo từ nhật ký này đã có dữ liệu giám sát. Không thể xóa để tránh sai lệch thống kê.',
              409,
            )
          // Chưa có dữ liệu → hoàn tác phiên bẫy
          const session = d.trapSessions.find((t) => t.id === j.trapSessionId)
          const station = d.stations.find((s) => s.id === j.stationId)
          if (session && station && station.currentTrapSessionId === session.id) {
            d.trapSessions = d.trapSessions.filter((t) => t.id !== session.id)
            const prev = d.trapSessions
              .filter((t) => t.stationId === station.id)
              .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
            if (prev) {
              prev.status = 'ACTIVE'
              prev.endedAt = undefined
              station.currentTrapSessionId = prev.id
            }
          }
        }
        d.journals = d.journals.filter((x) => x.id !== id)
        d.alerts.forEach((a) => (a.journalIds = a.journalIds.filter((x) => x !== id)))
      })
    }),
  addAttachment: async (journalId, file) => {
    const { compressImage } = await import('@/utils/file')
    const { dataUrl } = await compressImage(file, 1280, 0.78)
    return handle(() => {
      const { user } = requirePermission('journal:write')
      return db.write((d) => {
        const j = d.journals.find((x) => x.id === journalId) ?? notFound('nhật ký')
        if (j.attachments.length >= 6) throw new ApiError('CONFLICT', 'Tối đa 6 ảnh đính kèm cho mỗi nhật ký.', 409)
        const att = { id: uid('att'), name: file.name, dataUrl, url: dataUrl, uploadedBy: user.id, uploadedAt: nowIso() }
        j.attachments.push(att)
        j.updatedAt = nowIso()
        return att
      })
    })
  },
  removeAttachment: (journalId, attachmentId) =>
    handle(() => {
      requirePermission('journal:write')
      db.write((d) => {
        const j = d.journals.find((x) => x.id === journalId) ?? notFound('nhật ký')
        if (!j.attachments.some((a) => a.id === attachmentId)) notFound('ảnh đính kèm')
        j.attachments = j.attachments.filter((a) => a.id !== attachmentId)
        j.updatedAt = nowIso()
      })
    }),
}
