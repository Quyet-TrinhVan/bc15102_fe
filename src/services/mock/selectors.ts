/**
 * Các phép tính dẫn xuất từ mock DB. Mọi chỉ số Dashboard/báo cáo đều đi qua đây,
 * đảm bảo số liệu đồng nhất giữa các màn hình (không hardcode).
 */
import { RECENT_SYNC_HOURS } from '@/config/constants'
import type { DbState } from '@/mocks/storage/db'
import type {
  FarmSummary,
  Granularity,
  ID,
  MonitoringFilter,
  MonitoringRecord,
  MonitoringStats,
  RiskLevel,
  StationSnapshot,
  TrapSessionSummary,
} from '@/types'
import { inRange, periodKey } from '@/utils/date'
import { compareRisk, levelForCount, maxRisk } from '@/utils/risk'

export function stationRecords(s: DbState, stationId: ID) {
  return s.records.filter((r) => r.stationId === stationId).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
}

export function snapshotOf(s: DbState, stationId: ID, now = new Date()): StationSnapshot | null {
  const station = s.stations.find((x) => x.id === stationId)
  if (!station) return null
  const records = stationRecords(s, stationId)
  const currentSession = s.trapSessions.find((t) => t.id === station.currentTrapSessionId)
  const latestRecord = records[0]
  // Số rầy hiện tại chỉ tính theo ảnh mới nhất của phiên bẫy HIỆN TẠI.
  const latestInSession = currentSession ? records.find((r) => r.trapSessionId === currentSession.id) : latestRecord
  const latestCount = latestInSession?.trapCount ?? 0
  const latestImage = latestRecord ? s.images.find((i) => i.id === latestRecord.imageId) : undefined
  const syncedRecently =
    !!station.lastSyncAt && now.getTime() - new Date(station.lastSyncAt).getTime() <= RECENT_SYNC_HOURS * 3_600_000
  return {
    station,
    farm: s.farms.find((f) => f.id === station.farmId),
    plot: s.plots.find((p) => p.id === station.plotId),
    currentSession,
    latestRecord,
    latestImage,
    latestCount,
    riskLevel: levelForCount(latestCount, s.settings.thresholds),
    syncedRecently,
  }
}

export function allSnapshots(s: DbState, farmId?: ID) {
  return s.stations
    .filter((st) => !farmId || st.farmId === farmId)
    .map((st) => snapshotOf(s, st.id))
    .filter((x): x is StationSnapshot => !!x)
}

export function farmSummary(s: DbState, farmId: ID): FarmSummary | null {
  const farm = s.farms.find((f) => f.id === farmId)
  if (!farm) return null
  const snaps = allSnapshots(s, farmId)
  return {
    farm,
    plotCount: s.plots.filter((p) => p.farmId === farmId).length,
    stationCount: snaps.length,
    riskLevel: maxRisk(snaps.map((x) => x.riskLevel)),
    openAlerts: s.alerts.filter((a) => a.farmId === farmId && a.status !== 'RESOLVED').length,
    latestTotalCount: snaps.reduce((sum, x) => sum + x.latestCount, 0),
  }
}

export function filterRecords(s: DbState, f: MonitoringFilter = {}) {
  return s.records.filter((r) => {
    if (f.farmId && r.farmId !== f.farmId) return false
    if (f.plotId && r.plotId !== f.plotId) return false
    if (f.stationId && r.stationId !== f.stationId) return false
    if (f.trapSessionId && r.trapSessionId !== f.trapSessionId) return false
    if (f.verification && f.verification !== 'ALL' && r.verification !== f.verification) return false
    if (f.riskLevel && f.riskLevel !== 'ALL' && r.riskLevel !== f.riskLevel) return false
    if (!inRange(r.capturedAt, f.from, f.to)) return false
    return true
  })
}

export function sessionSummaries(s: DbState, records: MonitoringRecord[], stationId?: ID): TrapSessionSummary[] {
  const sessionIds = new Set(records.map((r) => r.trapSessionId))
  const sessions = s.trapSessions.filter((t) => (stationId ? t.stationId === stationId : sessionIds.has(t.id)))
  return sessions
    .map((session) => {
      const recs = s.records.filter((r) => r.trapSessionId === session.id)
      const finalCount = recs.reduce((m, r) => Math.max(m, r.trapCount), 0)
      const end = session.endedAt ? new Date(session.endedAt) : new Date()
      return {
        session,
        station: s.stations.find((x) => x.id === session.stationId),
        recordCount: recs.length,
        finalCount,
        peakLevel: levelForCount(finalCount, s.settings.thresholds),
        days: Math.max(1, Math.round((end.getTime() - new Date(session.startedAt).getTime()) / 86_400_000)),
      }
    })
    .sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt))
}

export function monitoringStats(s: DbState, f: MonitoringFilter = {}): MonitoringStats {
  const recs = filterRecords(s, f)
  const snaps = allSnapshots(s, f.farmId).filter(
    (x) => (!f.plotId || x.station.plotId === f.plotId) && (!f.stationId || x.station.id === f.stationId),
  )
  const sessions = sessionSummaries(s, recs)
  // Tổng theo phiên: mỗi phiên lấy số lớn nhất ghi nhận TRONG KỲ (không cộng các ảnh của cùng tấm bẫy)
  const perSessionInRange = new Map<string, number>()
  for (const r of recs) perSessionInRange.set(r.trapSessionId, Math.max(perSessionInRange.get(r.trapSessionId) ?? 0, r.trapCount))
  return {
    totalRecords: recs.length,
    verifiedRecords: recs.filter((r) => r.verification === 'VERIFIED' || r.verification === 'ADJUSTED').length,
    pendingRecords: recs.filter((r) => r.verification === 'PENDING').length,
    currentTrapTotal: snaps.reduce((sum, x) => sum + x.latestCount, 0),
    newInRange: recs.reduce((sum, r) => sum + (r.newCount ?? 0), 0),
    sessionTotal: [...perSessionInRange.values()].reduce((a, b) => a + b, 0),
    sessions,
  }
}

/**
 * Gộp số liệu theo kỳ cho từng trạm.
 *  - metric "trap": số rầy trên bẫy; với tuần/tháng lấy giá trị lớn nhất trong kỳ (không cộng dồn ảnh).
 *  - metric "new": tổng số rầy mới ghi nhận trong kỳ.
 */
export function aggregateByPeriod(records: MonitoringRecord[], g: Granularity, metric: 'trap' | 'new') {
  const map = new Map<string, Map<string, number>>()
  for (const r of records) {
    const key = periodKey(new Date(r.capturedAt), g)
    let byStation = map.get(key)
    if (!byStation) {
      byStation = new Map()
      map.set(key, byStation)
    }
    const prev = byStation.get(r.stationId)
    if (metric === 'trap') {
      if (g === 'day') {
        // trong ngày: ảnh mới nhất
        byStation.set(r.stationId, prev == null ? r.trapCount : Math.max(prev, r.trapCount))
      } else {
        byStation.set(r.stationId, Math.max(prev ?? 0, r.trapCount))
      }
    } else {
      byStation.set(r.stationId, (prev ?? 0) + (r.newCount ?? 0))
    }
  }
  return map
}

export function stationsWithAlert(s: DbState, farmId?: ID) {
  const ids = new Set(
    s.alerts.filter((a) => a.status !== 'RESOLVED' && (!farmId || a.farmId === farmId)).map((a) => a.stationId),
  )
  return ids.size
}

export function highestOpenAlertLevel(s: DbState, stationId: ID): RiskLevel | null {
  const open = s.alerts.filter((a) => a.stationId === stationId && a.status !== 'RESOLVED')
  if (open.length === 0) return null
  return open.reduce<RiskLevel>((acc, a) => (compareRisk(a.level, acc) > 0 ? a.level : acc), 'NORMAL')
}

export function userName(s: DbState, id?: ID) {
  return s.users.find((u) => u.id === id)?.fullName
}
