import type { MonitoringRow, MonitoringService } from '../contracts'
import type { PlotComparisonItem, TrendData, TrendPoint } from '@/types'
import { addDays, enumeratePeriods, fromISODate, periodLabel, toISODate } from '@/utils/date'
import { levelForCount } from '@/utils/risk'
import { currentUser, db, handle } from './core'
import { aggregateByPeriod, allSnapshots, filterRecords, monitoringStats, stationsWithAlert } from './selectors'

export const mockMonitoringService: MonitoringService = {
  getDashboardMetrics: (farmId) =>
    handle(() => {
      currentUser()
      const s = db.read()
      const snaps = allSnapshots(s, farmId)
      const farms = s.farms.filter((f) => !farmId || f.id === farmId)
      const regionIds = new Set(farms.map((f) => f.regionId))
      const alerts = s.alerts.filter((a) => !farmId || a.farmId === farmId)
      return {
        regionCount: regionIds.size,
        farmCount: farms.length,
        plotCount: s.plots.filter((p) => farms.some((f) => f.id === p.farmId)).length,
        stationCount: snaps.length,
        syncedRecentlyCount: snaps.filter((x) => x.syncedRecently).length,
        latestTotalCount: snaps.reduce((sum, x) => sum + x.latestCount, 0),
        stationsWithAlert: stationsWithAlert(s, farmId),
        openAlerts: alerts.filter((a) => a.status !== 'RESOLVED').length,
        newAlerts: alerts.filter((a) => a.status === 'NEW').length,
        generatedAt: new Date().toISOString(),
      }
    }, 300),

  getTrend: (q) =>
    handle<TrendData>(() => {
      currentUser()
      const s = db.read()
      const to = q.to ?? toISODate(new Date())
      const from = q.from ?? toISODate(addDays(fromISODate(to), -29))
      const stations = s.stations
        .filter((st) => !q.farmId || st.farmId === q.farmId)
        .filter((st) => !q.plotId || st.plotId === q.plotId)
        .filter((st) => !q.stationIds?.length || q.stationIds.includes(st.id))
        .sort((a, b) => a.code.localeCompare(b.code))
      const ids = new Set(stations.map((x) => x.id))
      const recs = filterRecords(s, { ...q, from, to, stationId: undefined }).filter((r) => ids.has(r.stationId))
      const agg = aggregateByPeriod(recs, q.granularity, q.metric)
      const keys = enumeratePeriods(fromISODate(from), fromISODate(to), q.granularity)
      const points: TrendPoint[] = keys.map((key) => {
        const row: TrendPoint = { key, label: periodLabel(key, q.granularity) }
        const byStation = agg.get(key)
        for (const st of stations) row[st.id] = byStation?.get(st.id) ?? null
        return row
      })
      const note =
        q.metric === 'trap'
          ? q.granularity === 'day'
            ? 'Số rầy đang có trên tấm bẫy theo ảnh mỗi ngày (tích lũy trong phiên bẫy, về 0 khi thay bẫy).'
            : 'Số rầy trên bẫy lớn nhất trong kỳ — không cộng dồn các ảnh của cùng một tấm bẫy.'
          : 'Tổng số rầy mới ghi nhận trong kỳ (chênh lệch giữa các ảnh liên tiếp của cùng phiên bẫy).'
      return {
        points,
        series: stations.map((x) => ({ id: x.id, code: x.code, name: x.name })),
        thresholds: s.settings.thresholds
          .filter((t) => t.level !== 'NORMAL')
          .map((t) => ({ level: t.level, minCount: t.minCount, label: t.label })),
        note,
      }
    }, 350),

  listRecords: (filter = {}) =>
    handle(() => {
      currentUser()
      const s = db.read()
      return filterRecords(s, filter)
        .map<MonitoringRow>((r) => {
          const st = s.stations.find((x) => x.id === r.stationId)
          const det = s.detections.find((x) => x.id === r.detectionId)
          return {
            ...r,
            stationCode: st?.code ?? '—',
            stationName: st?.name ?? '—',
            plotName: s.plots.find((p) => p.id === r.plotId)?.name ?? '—',
            sessionCode: s.trapSessions.find((t) => t.id === r.trapSessionId)?.code ?? '—',
            imageRef: s.images.find((i) => i.id === r.imageId)?.imageRef ?? '',
            avgConfidence: det?.avgConfidence ?? 0,
          }
        })
        .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
    }),

  getStats: (filter = {}) =>
    handle(() => {
      currentUser()
      return monitoringStats(db.read(), filter)
    }),

  comparePlots: (filter = {}) =>
    handle(() => {
      currentUser()
      const s = db.read()
      const plots = s.plots.filter((p) => !filter.farmId || p.farmId === filter.farmId)
      return plots.map<PlotComparisonItem>((p) => {
        const snaps = allSnapshots(s).filter((x) => x.station.plotId === p.id)
        const recs = filterRecords(s, { ...filter, plotId: p.id, stationId: undefined })
        const currentCount = snaps.reduce((sum, x) => sum + x.latestCount, 0)
        const peak = recs.reduce((m, r) => Math.max(m, r.trapCount), 0)
        return {
          plotId: p.id,
          plotCode: p.code,
          plotName: p.name,
          stationCount: snaps.length,
          currentCount,
          newInRange: recs.reduce((sum, r) => sum + (r.newCount ?? 0), 0),
          peakCount: peak,
          riskLevel: levelForCount(Math.max(...snaps.map((x) => x.latestCount), 0), s.settings.thresholds),
        }
      })
    }),

  listActivities: (params = {}) =>
    handle(() => {
      currentUser()
      const list = db.read().activities.filter((a) => !params.farmId || !a.farmId || a.farmId === params.farmId)
      return list.slice(0, params.limit ?? 50)
    }, 250),
}
