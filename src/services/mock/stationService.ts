import type { StationService } from '../contracts'
import {
  ApiError,
  type MaintenanceRecord,
  type Station,
  type StationConfiguration,
  type StationSnapshot,
  type TrapSession,
} from '@/types'
import { matchesSearch, normalizeText } from '@/utils/format'
import { uid } from '@/utils/random'
import { seedFromString } from '@/mocks/trapImage'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'
import { pushActivity, pushNotification } from './events'
import { allSnapshots, sessionSummaries, snapshotOf } from './selectors'

function assertCode(code: string, exceptId?: string) {
  if (db.read().stations.some((s) => s.id !== exceptId && normalizeText(s.code) === normalizeText(code)))
    throw new ApiError('CONFLICT', 'Mã trạm đã tồn tại.', 409, { code: 'Mã trạm đã tồn tại' })
}

export const mockStationService: StationService = {
  list: (filter = {}) =>
    handle(() => {
      currentUser()
      const s = db.read()
      return allSnapshots(s, filter.farmId)
        .filter((x) => !filter.plotId || x.station.plotId === filter.plotId)
        .filter((x) => !filter.deviceStatus || filter.deviceStatus === 'ALL' || x.station.deviceStatus === filter.deviceStatus)
        .filter((x) => !filter.riskLevel || filter.riskLevel === 'ALL' || x.riskLevel === filter.riskLevel)
        .filter((x) => matchesSearch(filter.search, x.station.code, x.station.name, x.plot?.name, x.farm?.name))
        .sort((a, b) => a.station.code.localeCompare(b.station.code))
    }),

  get: (id) =>
    handle<StationSnapshot>(() => {
      currentUser()
      return snapshotOf(db.read(), id) ?? notFound('trạm giám sát')
    }),

  create: (input) =>
    handle(() => {
      const { user } = requirePermission('station:write')
      assertCode(input.code)
      return db.write((d) => {
        const farm = d.farms.find((f) => f.id === input.farmId) ?? notFound('vườn')
        const plot = d.plots.find((p) => p.id === input.plotId && p.farmId === farm.id)
        if (!plot) throw new ApiError('VALIDATION', 'Lô sản xuất không thuộc vườn đã chọn.', 400, { plotId: 'Lô không hợp lệ' })
        const now = nowIso()
        const stationId = uid('st')
        const session: TrapSession = {
          id: uid('ts'),
          code: `TS-${input.code.trim().toUpperCase()}-${now.slice(0, 10).replace(/-/g, '')}`,
          stationId,
          startedAt: now,
          status: 'ACTIVE',
          trapType: 'Bẫy dính màu vàng 20×25 cm',
          imageSeed: seedFromString(`${stationId}:first`),
          note: 'Tấm bẫy đầu tiên khi lắp đặt trạm.',
        }
        const count = d.stations.filter((x) => x.plotId === plot.id).length
        const station: Station = {
          id: stationId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          farmId: farm.id,
          plotId: plot.id,
          deviceStatus: input.deviceStatus,
          syncStatus: 'NEVER',
          location: { lat: input.lat, lng: input.lng },
          schematic: plot.schematic
            ? {
                x: Math.min(0.95, plot.schematic.x + plot.schematic.w * (0.3 + 0.35 * (count % 2))),
                y: Math.min(0.95, plot.schematic.y + plot.schematic.h * (0.3 + 0.25 * (count % 3))),
              }
            : null,
          installedAt: now,
          pendingImages: 0,
          batteryPercent: 100,
          signalLabel: 'Chưa xác định',
          currentTrapSessionId: session.id,
          note: input.note,
          createdAt: now,
          updatedAt: now,
        }
        const config: StationConfiguration = {
          id: uid('cfg'),
          stationId,
          deviceCode: input.deviceCode.trim(),
          firmwareVersion: '0.9.5-demo',
          installPosition: input.installPosition.trim(),
          poleHeightM: 1.8,
          captureTimes: input.captureTimes.length ? input.captureTimes : d.settings.schedule.defaultCaptureTimes,
          captureFrequency: d.settings.schedule.defaultFrequency,
          flashEnabled: true,
          syncMethod: 'Kết nối tầm ngắn (LoRa) → Gateway vườn',
          updatedAt: now,
        }
        d.stations.push(station)
        d.stationConfigs.push(config)
        d.trapSessions.push(session)
        d.maintenance.unshift({
          id: uid('mt'),
          stationId,
          type: 'INSTALLATION',
          title: 'Lắp đặt trạm mới',
          description: `Lắp đặt ${station.name} tại ${plot.name}.`,
          performedAt: now,
          performedBy: user.fullName,
          result: 'OK',
          createdAt: now,
        })
        pushActivity(d, {
          kind: 'SYSTEM',
          title: `Thêm trạm ${station.code}`,
          description: `${station.name} — ${plot.name}, ${farm.name}.`,
          stationId,
          farmId: farm.id,
          link: `/stations/${stationId}`,
          actorName: user.fullName,
        })
        return station
      })
    }),

  update: (id, input) =>
    handle(() => {
      requirePermission('station:write')
      assertCode(input.code, id)
      return db.write((d) => {
        const st = d.stations.find((x) => x.id === id) ?? notFound('trạm giám sát')
        const plot = d.plots.find((p) => p.id === input.plotId && p.farmId === input.farmId)
        if (!plot) throw new ApiError('VALIDATION', 'Lô sản xuất không thuộc vườn đã chọn.', 400, { plotId: 'Lô không hợp lệ' })
        const moved = st.plotId !== plot.id
        Object.assign(st, {
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          farmId: input.farmId,
          plotId: plot.id,
          deviceStatus: input.deviceStatus,
          location: { lat: input.lat, lng: input.lng },
          note: input.note,
          updatedAt: nowIso(),
        })
        if (moved && plot.schematic) {
          st.schematic = {
            x: plot.schematic.x + plot.schematic.w * 0.5,
            y: plot.schematic.y + plot.schematic.h * 0.5,
          }
        }
        const cfg = d.stationConfigs.find((c) => c.stationId === id)
        if (cfg) {
          cfg.deviceCode = input.deviceCode.trim()
          cfg.installPosition = input.installPosition.trim()
          if (input.captureTimes.length) cfg.captureTimes = input.captureTimes
          cfg.updatedAt = nowIso()
        }
        return st
      })
    }),

  remove: (id) =>
    handle(() => {
      requirePermission('station:write')
      const s = db.read()
      if (!s.stations.some((x) => x.id === id)) notFound('trạm giám sát')
      if (s.records.some((r) => r.stationId === id))
        throw new ApiError('CONFLICT', 'Trạm đã có dữ liệu giám sát, không thể xóa. Hãy chuyển trạng thái sang "Mất kết nối" hoặc "Bảo trì".', 409)
      db.write((d) => {
        d.stations = d.stations.filter((x) => x.id !== id)
        d.stationConfigs = d.stationConfigs.filter((c) => c.stationId !== id)
        d.trapSessions = d.trapSessions.filter((t) => t.stationId !== id)
        d.maintenance = d.maintenance.filter((m) => m.stationId !== id)
        d.images = d.images.filter((i) => i.stationId !== id)
        d.detections = d.detections.filter((x) => x.stationId !== id)
      })
    }),

  getConfiguration: (id) =>
    handle(() => {
      currentUser()
      return db.read().stationConfigs.find((c) => c.stationId === id) ?? notFound('cấu hình trạm')
    }),

  updateConfiguration: (id, input) =>
    handle(() => {
      requirePermission('station:write')
      return db.write((d) => {
        const cfg = d.stationConfigs.find((c) => c.stationId === id) ?? notFound('cấu hình trạm')
        Object.assign(cfg, input, { updatedAt: nowIso() })
        return cfg
      })
    }),

  sync: (id) =>
    handle(() => {
      const { user } = requirePermission('station:sync')
      const s = db.read()
      const st = s.stations.find((x) => x.id === id) ?? notFound('trạm giám sát')
      if (st.deviceStatus === 'OFFLINE' || st.deviceStatus === 'ERROR') {
        db.write((d) => {
          const x = d.stations.find((y) => y.id === id)
          if (x) x.syncStatus = 'FAILED'
          pushActivity(d, {
            kind: 'SYNC',
            title: `Đồng bộ thất bại — ${st.code}`,
            description: 'Không kết nối được với thiết bị qua gateway vườn. Dữ liệu vẫn được lưu trên thiết bị.',
            stationId: id,
            farmId: st.farmId,
            link: `/stations/${id}`,
            actorName: user.fullName,
          })
        })
        throw new ApiError(
          'NETWORK',
          `Không kết nối được với ${st.code}. Thiết bị đang ở trạng thái "${st.deviceStatus === 'OFFLINE' ? 'Mất kết nối' : 'Lỗi thiết bị'}". Ảnh vẫn được lưu trên thiết bị và sẽ đồng bộ khi có kết nối.`,
          503,
        )
      }
      return db.write((d) => {
        const x = d.stations.find((y) => y.id === id) ?? notFound('trạm giám sát')
        const imported = x.pendingImages
        const now = nowIso()
        x.lastSyncAt = now
        x.syncStatus = 'SYNCED'
        x.pendingImages = 0
        x.batteryPercent = Math.max(15, (x.batteryPercent ?? 100) - (Math.random() < 0.4 ? 1 : 0))
        x.updatedAt = now
        const message =
          imported > 0
            ? `Đã đồng bộ ${imported} ảnh mới từ ${x.code}.`
            : `${x.code} không có ảnh mới kể từ lần chụp gần nhất. Đã cập nhật trạng thái thiết bị (pin ${x.batteryPercent}%).`
        pushActivity(d, {
          kind: 'SYNC',
          title: `Đồng bộ dữ liệu trạm ${x.code}`,
          description: message,
          stationId: x.id,
          farmId: x.farmId,
          link: `/stations/${x.id}`,
          actorName: user.fullName,
        })
        pushNotification(d, { kind: 'SYNC', title: `Đồng bộ ${x.code} thành công`, message, link: `/stations/${x.id}` })
        return { station: x, importedRecords: imported, message }
      })
    }, 1600),

  listImages: (id) =>
    handle(() => {
      currentUser()
      return db
        .read()
        .images.filter((i) => i.stationId === id)
        .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
    }),

  listTrapSessions: (id) =>
    handle(() => {
      currentUser()
      const s = db.read()
      return sessionSummaries(s, [], id)
    }),

  listMaintenance: (id) =>
    handle(() => {
      currentUser()
      return db
        .read()
        .maintenance.filter((m) => m.stationId === id)
        .sort((a, b) => b.performedAt.localeCompare(a.performedAt))
    }),

  addMaintenance: (input) =>
    handle(() => {
      const { user } = requirePermission('maintenance:write')
      return db.write((d) => {
        const st = d.stations.find((x) => x.id === input.stationId) ?? notFound('trạm giám sát')
        const rec: MaintenanceRecord = { id: uid('mt'), ...input, createdAt: nowIso() }
        d.maintenance.unshift(rec)
        pushActivity(d, {
          kind: 'MAINTENANCE',
          title: `Bảo trì ${st.code}: ${input.title}`,
          description: input.description,
          stationId: st.id,
          farmId: st.farmId,
          link: `/stations/${st.id}?tab=maintenance`,
          actorName: user.fullName,
        })
        return rec
      })
    }),

  removeMaintenance: (id) =>
    handle(() => {
      requirePermission('maintenance:write')
      db.write((d) => {
        if (!d.maintenance.some((m) => m.id === id)) notFound('bản ghi bảo trì')
        d.maintenance = d.maintenance.filter((m) => m.id !== id)
      })
    }),

  // Chế độ mock: thay bẫy thực hiện qua nhật ký TRAP_REPLACEMENT.
  replaceTrap: () => Promise.reject(new ApiError('NOT_IMPLEMENTED', 'Chế độ mock: hãy tạo nhật ký "Thay tấm bẫy".', 501)),
  closeTrapSession: () => Promise.reject(new ApiError('NOT_IMPLEMENTED', 'Chế độ mock không hỗ trợ kết thúc phiên bẫy.', 501)),
}
