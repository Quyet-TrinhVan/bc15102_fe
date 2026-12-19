import type { ReportService } from '../contracts'
import {
  ALERT_STATUS_META,
  DEVICE_STATUS_META,
  JOURNAL_OUTCOME_META,
  JOURNAL_TYPE_META,
  REPORT_TYPE_META,
  RISK_LEVELS,
  RISK_META,
  VERIFICATION_META,
} from '@/config/constants'
import type { DbState } from '@/mocks/storage/db'
import { ApiError, type Report, type ReportData, type ReportParams } from '@/types'
import { enumeratePeriods, formatDate, formatDateTime, fromISODate, inRange, periodLabel } from '@/utils/date'
import { formatArea, formatNumber } from '@/utils/format'
import { uid } from '@/utils/random'
import { levelForCount } from '@/utils/risk'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'
import { aggregateByPeriod, allSnapshots, filterRecords, monitoringStats, userName } from './selectors'

function scope(s: DbState, p: ReportParams) {
  const farm = s.farms.find((f) => f.id === p.farmId)
  const plot = s.plots.find((x) => x.id === p.plotId)
  const station = s.stations.find((x) => x.id === p.stationId)
  const stations = s.stations
    .filter((x) => !p.farmId || x.farmId === p.farmId)
    .filter((x) => !p.plotId || x.plotId === p.plotId)
    .filter((x) => !p.stationId || x.id === p.stationId)
  const parts = [farm?.name ?? 'Tất cả vườn', plot?.name, station ? `${station.code} — ${station.name}` : undefined].filter(Boolean)
  return { farm, plot, station, stations, label: parts.join(' · ') }
}

function trendChart(s: DbState, p: ReportParams, stations: DbState['stations'], metric: 'trap' | 'new') {
  const ids = new Set(stations.map((x) => x.id))
  const recs = filterRecords(s, { from: p.from, to: p.to }).filter((r) => ids.has(r.stationId))
  const days = enumeratePeriods(fromISODate(p.from), fromISODate(p.to), 'day')
  const g = days.length > 62 ? 'week' : 'day'
  const keys = g === 'day' ? days : enumeratePeriods(fromISODate(p.from), fromISODate(p.to), 'week')
  const agg = aggregateByPeriod(recs, g, metric)
  return {
    kind: 'line' as const,
    xKey: 'label',
    series: stations.map((x) => ({ key: x.id, name: x.code })),
    data: keys.map((k) => {
      const row: Record<string, string | number | null> = { label: periodLabel(k, g) }
      for (const st of stations) row[st.id] = agg.get(k)?.get(st.id) ?? null
      return row
    }),
    referenceLines: s.settings.thresholds
      .filter((t) => t.level !== 'NORMAL')
      .map((t) => ({ value: t.minCount, label: t.label, level: t.level })),
  }
}

function build(s: DbState, report: Report): ReportData {
  const p = report.params
  const sc = scope(s, p)
  const stationIds = new Set(sc.stations.map((x) => x.id))
  const recs = filterRecords(s, { from: p.from, to: p.to }).filter((r) => stationIds.has(r.stationId))
  const alerts = s.alerts.filter((a) => stationIds.has(a.stationId) && inRange(a.createdAt, p.from, p.to))
  const journals = s.journals
    .filter((j) => (!p.farmId || j.farmId === p.farmId) && (!p.plotId || !j.plotId || j.plotId === p.plotId))
    .filter((j) => !p.stationId || j.stationId === p.stationId)
    .filter((j) => inRange(j.performedAt, p.from, p.to))
  const stats = monitoringStats(s, { from: p.from, to: p.to, farmId: p.farmId ?? undefined, plotId: p.plotId ?? undefined, stationId: p.stationId ?? undefined })
  const snaps = allSnapshots(s).filter((x) => stationIds.has(x.station.id))
  const period = `${formatDate(p.from)} – ${formatDate(p.to)}`
  const base = {
    report,
    title: report.title,
    subtitle: `${REPORT_TYPE_META[p.type].label} · Kỳ báo cáo ${period}`,
    params: p,
    scopeLabel: sc.label,
    generatedAt: nowIso(),
  }
  const peak = recs.reduce((m, r) => Math.max(m, r.trapCount), 0)
  const peakRec = recs.find((r) => r.trapCount === peak)
  const peakStation = s.stations.find((x) => x.id === peakRec?.stationId)
  const thresholdsText = s.settings.thresholds.map((t) => `${t.label} ≥ ${t.minCount}`).join(', ')

  switch (p.type) {
    case 'OVERVIEW': {
      const farms = s.farms.filter((f) => !p.farmId || f.id === p.farmId)
      const plots = s.plots.filter((x) => farms.some((f) => f.id === x.farmId)).filter((x) => !p.plotId || x.id === p.plotId)
      const open = alerts.filter((a) => a.status !== 'RESOLVED').length
      return {
        ...base,
        kpis: [
          { label: 'Vườn / lô / trạm', value: `${farms.length} / ${plots.length} / ${sc.stations.length}` },
          { label: 'Diện tích giám sát', value: formatArea(plots.reduce((sum, x) => sum + x.areaHa, 0)) },
          { label: 'Rầy trên bẫy hiện tại', value: formatNumber(stats.currentTrapTotal), hint: 'Tổng ảnh mới nhất của mỗi trạm' },
          { label: 'Rầy mới ghi nhận trong kỳ', value: formatNumber(stats.newInRange) },
          { label: 'Cảnh báo phát sinh', value: formatNumber(alerts.length), hint: `${open} chưa xử lý` },
          { label: 'Nhật ký canh tác', value: formatNumber(journals.length) },
        ],
        chart: trendChart(s, p, sc.stations, 'trap'),
        table: {
          columns: [
            { key: 'code', label: 'Trạm' },
            { key: 'plot', label: 'Lô' },
            { key: 'records', label: 'Số ảnh', align: 'right' },
            { key: 'current', label: 'Rầy hiện tại', align: 'right' },
            { key: 'peak', label: 'Cao nhất trong kỳ', align: 'right' },
            { key: 'alerts', label: 'Cảnh báo', align: 'right' },
            { key: 'level', label: 'Mức hiện tại' },
          ],
          rows: snaps.map((x) => {
            const r = recs.filter((y) => y.stationId === x.station.id)
            return {
              code: x.station.code,
              plot: x.plot?.name ?? '—',
              records: r.length,
              current: x.latestCount,
              peak: r.reduce((m, y) => Math.max(m, y.trapCount), 0),
              alerts: alerts.filter((a) => a.stationId === x.station.id).length,
              level: RISK_META[x.riskLevel].label,
            }
          }),
        },
        insights: [
          `Trong kỳ, hệ thống ghi nhận ${recs.length} ảnh bẫy từ ${sc.stations.length} trạm, ${stats.verifiedRecords} ảnh đã được xác minh.`,
          peakStation
            ? `Mật độ cao nhất: ${peak} con/bẫy tại ${peakStation.code} ngày ${formatDate(peakRec?.capturedAt)}.`
            : 'Chưa có dữ liệu mật độ trong kỳ.',
          `Phát sinh ${alerts.length} cảnh báo (${open} chưa xử lý). Ngưỡng demo đang áp dụng: ${thresholdsText}.`,
          'Số liệu là dữ liệu demo, phục vụ trình diễn; quyết định xử lý cần dựa trên kiểm tra thực địa và khuyến cáo của cơ quan BVTV.',
        ],
      }
    }
    case 'PEST_MONITORING': {
      return {
        ...base,
        kpis: [
          { label: 'Ảnh bẫy đã phân tích', value: formatNumber(recs.length) },
          { label: 'Rầy mới ghi nhận', value: formatNumber(stats.newInRange), hint: 'Cộng chênh lệch giữa các ảnh liên tiếp' },
          { label: 'Tổng theo phiên bẫy', value: formatNumber(stats.sessionTotal), hint: 'Số lớn nhất của mỗi phiên trong kỳ' },
          { label: 'Mật độ cao nhất', value: `${peak} con/bẫy` },
          { label: 'Phiên bẫy trong kỳ', value: formatNumber(stats.sessions.length) },
          { label: 'Chờ xác minh', value: formatNumber(stats.pendingRecords) },
        ],
        chart: trendChart(s, p, sc.stations, 'trap'),
        table: {
          columns: [
            { key: 'date', label: 'Thời gian chụp' },
            { key: 'station', label: 'Trạm' },
            { key: 'session', label: 'Phiên bẫy' },
            { key: 'trap', label: 'Rầy trên bẫy', align: 'right' },
            { key: 'new', label: 'Rầy mới', align: 'right' },
            { key: 'level', label: 'Mức' },
            { key: 'verify', label: 'Xác minh' },
          ],
          rows: [...recs]
            .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
            .map((r) => ({
              date: formatDateTime(r.capturedAt),
              station: s.stations.find((x) => x.id === r.stationId)?.code ?? '—',
              session: s.trapSessions.find((t) => t.id === r.trapSessionId)?.code ?? '—',
              trap: r.trapCount,
              new: r.newCount ?? '—',
              level: RISK_META[r.riskLevel].label,
              verify: VERIFICATION_META[r.verification].label,
            })),
        },
        insights: [
          `Số rầy trên ảnh là số đang bám trên tấm bẫy; báo cáo không cộng trực tiếp các ảnh của cùng một tấm bẫy để tránh đếm trùng.`,
          `Tổng số rầy mới ghi nhận trong kỳ: ${stats.newInRange} con, qua ${stats.sessions.length} phiên sử dụng bẫy.`,
          ...stats.sessions
            .slice(0, 4)
            .map(
              (x) =>
                `Phiên ${x.session.code} (${x.station?.code ?? ''}): ${x.recordCount} ảnh, cao nhất ${x.finalCount} con/bẫy — ${RISK_META[x.peakLevel].label}.`,
            ),
        ],
      }
    }
    case 'STATION_ACTIVITY': {
      const maint = s.maintenance.filter((m) => stationIds.has(m.stationId) && inRange(m.performedAt, p.from, p.to))
      const traps = journals.filter((j) => j.type === 'TRAP_REPLACEMENT')
      const days = enumeratePeriods(fromISODate(p.from), fromISODate(p.to), 'day').length
      return {
        ...base,
        kpis: [
          { label: 'Số trạm', value: formatNumber(sc.stations.length) },
          { label: 'Ảnh đã đồng bộ', value: formatNumber(recs.length) },
          {
            label: 'Tỷ lệ ảnh/ngày dự kiến',
            value: `${Math.round((recs.length / Math.max(1, days * sc.stations.length)) * 100)}%`,
            hint: 'So với lịch chụp 1 ảnh/ngày',
          },
          { label: 'Lần thay bẫy', value: formatNumber(traps.length) },
          { label: 'Lần bảo trì', value: formatNumber(maint.length) },
        ],
        chart: {
          kind: 'bar',
          xKey: 'code',
          series: [
            { key: 'images', name: 'Ảnh đồng bộ' },
            { key: 'traps', name: 'Thay bẫy' },
            { key: 'maintenance', name: 'Bảo trì' },
          ],
          data: sc.stations.map((x) => ({
            code: x.code,
            images: recs.filter((r) => r.stationId === x.id).length,
            traps: traps.filter((j) => j.stationId === x.id).length,
            maintenance: maint.filter((m) => m.stationId === x.id).length,
          })),
        },
        table: {
          columns: [
            { key: 'code', label: 'Trạm' },
            { key: 'status', label: 'Thiết bị' },
            { key: 'images', label: 'Ảnh', align: 'right' },
            { key: 'lastCapture', label: 'Chụp gần nhất' },
            { key: 'lastSync', label: 'Đồng bộ gần nhất' },
            { key: 'battery', label: 'Pin', align: 'right' },
            { key: 'traps', label: 'Thay bẫy', align: 'right' },
            { key: 'maintenance', label: 'Bảo trì', align: 'right' },
          ],
          rows: sc.stations.map((x) => ({
            code: x.code,
            status: DEVICE_STATUS_META[x.deviceStatus].label,
            images: recs.filter((r) => r.stationId === x.id).length,
            lastCapture: formatDateTime(x.lastCaptureAt),
            lastSync: formatDateTime(x.lastSyncAt),
            battery: `${x.batteryPercent}%`,
            traps: traps.filter((j) => j.stationId === x.id).length,
            maintenance: maint.filter((m) => m.stationId === x.id).length,
          })),
        },
        insights: [
          `Các trạm chụp ảnh theo lịch và đồng bộ qua kết nối tầm ngắn; thời gian chụp và thời gian đồng bộ được ghi nhận riêng.`,
          `Trong kỳ có ${traps.length} lần thay bẫy (mỗi lần tạo một phiên bẫy mới) và ${maint.length} lần bảo trì thiết bị.`,
          ...sc.stations.map((x) => `${x.code}: pin ${x.batteryPercent}%, trạng thái ${DEVICE_STATUS_META[x.deviceStatus].label.toLowerCase()}.`),
        ],
      }
    }
    case 'ALERTS': {
      const resolved = alerts.filter((a) => a.status === 'RESOLVED' && a.resolvedAt)
      const avgHours = resolved.length
        ? resolved.reduce((sum, a) => sum + (new Date(a.resolvedAt ?? a.createdAt).getTime() - new Date(a.createdAt).getTime()), 0) /
          resolved.length /
          3_600_000
        : 0
      return {
        ...base,
        kpis: [
          { label: 'Tổng cảnh báo', value: formatNumber(alerts.length) },
          { label: 'Cảnh báo cao', value: formatNumber(alerts.filter((a) => a.level === 'CRITICAL').length) },
          { label: 'Chưa xử lý', value: formatNumber(alerts.filter((a) => a.status !== 'RESOLVED').length) },
          { label: 'Thời gian xử lý TB', value: resolved.length ? `${avgHours.toFixed(1)} giờ` : '—' },
        ],
        chart: {
          kind: 'bar',
          xKey: 'level',
          series: [
            { key: 'open', name: 'Chưa xử lý' },
            { key: 'resolved', name: 'Đã xử lý' },
          ],
          data: RISK_LEVELS.filter((l) => l !== 'NORMAL').map((l) => ({
            level: RISK_META[l].label,
            open: alerts.filter((a) => a.level === l && a.status !== 'RESOLVED').length,
            resolved: alerts.filter((a) => a.level === l && a.status === 'RESOLVED').length,
          })),
        },
        table: {
          columns: [
            { key: 'code', label: 'Mã' },
            { key: 'date', label: 'Thời gian' },
            { key: 'station', label: 'Trạm' },
            { key: 'level', label: 'Mức độ' },
            { key: 'count', label: 'Số rầy', align: 'right' },
            { key: 'assignee', label: 'Phụ trách' },
            { key: 'status', label: 'Trạng thái' },
          ],
          rows: [...alerts]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((a) => ({
              code: a.code,
              date: formatDateTime(a.createdAt),
              station: s.stations.find((x) => x.id === a.stationId)?.code ?? '—',
              level: RISK_META[a.level].label,
              count: a.pestCount,
              assignee: userName(s, a.assigneeId ?? undefined) ?? '—',
              status: ALERT_STATUS_META[a.status].label,
            })),
        },
        insights: [
          `Trong kỳ phát sinh ${alerts.length} cảnh báo; ${resolved.length} đã xử lý${resolved.length ? `, thời gian xử lý trung bình ${avgHours.toFixed(1)} giờ` : ''}.`,
          `Cảnh báo được tạo khi mật độ trên một tấm bẫy tăng lên mức cao hơn trong cùng phiên bẫy (ngưỡng demo: ${thresholdsText}).`,
          'Hệ thống chỉ đưa ra khuyến nghị kiểm tra và xác minh thực địa, không chỉ định thuốc hay liều lượng.',
        ],
      }
    }
    case 'JOURNALS': {
      const byType = Object.entries(JOURNAL_TYPE_META).map(([k, v]) => ({
        type: v.label,
        count: journals.filter((j) => j.type === k).length,
      }))
      return {
        ...base,
        kpis: [
          { label: 'Tổng nhật ký', value: formatNumber(journals.length) },
          { label: 'Kiểm tra vườn / dịch hại', value: formatNumber(journals.filter((j) => j.type === 'FIELD_INSPECTION' || j.type === 'PEST_INSPECTION').length) },
          { label: 'Thay bẫy', value: formatNumber(journals.filter((j) => j.type === 'TRAP_REPLACEMENT').length) },
          { label: 'Phòng trừ / ghi nhận thuốc', value: formatNumber(journals.filter((j) => j.type === 'PEST_CONTROL' || j.type === 'PESTICIDE_RECORD').length) },
        ],
        chart: {
          kind: 'bar',
          xKey: 'type',
          series: [{ key: 'count', name: 'Số nhật ký' }],
          data: byType.filter((x) => x.count > 0),
        },
        table: {
          columns: [
            { key: 'code', label: 'Mã' },
            { key: 'date', label: 'Ngày thực hiện' },
            { key: 'type', label: 'Loại hoạt động' },
            { key: 'title', label: 'Tiêu đề' },
            { key: 'by', label: 'Người thực hiện' },
            { key: 'outcome', label: 'Kết quả' },
          ],
          rows: journals.map((j) => ({
            code: j.code,
            date: formatDateTime(j.performedAt),
            type: JOURNAL_TYPE_META[j.type].label,
            title: j.title,
            by: j.performedBy,
            outcome: JOURNAL_OUTCOME_META[j.outcome].label,
          })),
        },
        insights: [
          `Ghi nhận ${journals.length} hoạt động canh tác trong kỳ, trong đó ${journals.filter((j) => j.alertId).length} nhật ký liên kết với cảnh báo.`,
          `${journals.filter((j) => j.outcome === 'FOLLOW_UP').length} hoạt động cần theo dõi tiếp.`,
          'Nhật ký điện tử phục vụ truy xuất nguồn gốc và đánh giá hiệu quả giám sát theo mùa vụ.',
        ],
      }
    }
    default: {
      const level = levelForCount(peak, s.settings.thresholds)
      return { ...base, kpis: [{ label: 'Mức cao nhất', value: RISK_META[level].label }], table: { columns: [], rows: [] }, insights: [] }
    }
  }
}

function validate(p: ReportParams) {
  if (!p.from || !p.to) throw new ApiError('VALIDATION', 'Vui lòng chọn khoảng thời gian.', 400)
  if (p.from > p.to) throw new ApiError('VALIDATION', 'Ngày bắt đầu phải trước ngày kết thúc.', 400)
}

export const mockReportService: ReportService = {
  list: () =>
    handle(() => {
      currentUser()
      return [...db.read().reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }, 200),

  preview: (params) =>
    handle(() => {
      const { user } = currentUser()
      validate(params)
      const draft: Report = {
        id: 'preview',
        code: 'XEM-TRUOC',
        title: REPORT_TYPE_META[params.type].label,
        params,
        createdBy: user.id,
        createdAt: nowIso(),
      }
      return build(db.read(), draft)
    }, 600),

  generate: (params) =>
    handle(() => {
      const { user } = requirePermission('report:export')
      validate(params)
      const report = db.write((d) => {
        const n = (d.counters.report ?? d.reports.length) + 1
        d.counters.report = n
        const r: Report = {
          id: uid('rpt'),
          code: `BC-${n.toString().padStart(4, '0')}`,
          title: REPORT_TYPE_META[params.type].label,
          params,
          createdBy: user.id,
          createdAt: nowIso(),
        }
        d.reports.push(r)
        return r
      })
      return build(db.read(), report)
    }, 800),

  getData: (id) =>
    handle(() => {
      currentUser()
      const s = db.read()
      const r = s.reports.find((x) => x.id === id) ?? notFound('báo cáo')
      return build(s, r)
    }, 500),

  remove: (id) =>
    handle(() => {
      requirePermission('report:export')
      db.write((d) => {
        d.reports = d.reports.filter((r) => r.id !== id)
      })
    }),

  // Chế độ mock không lưu tệp báo cáo: không tạo tệp giả.
  download: () => Promise.reject(new ApiError('NOT_IMPLEMENTED', 'Chế độ mock không lưu tệp báo cáo.', 501)),
}
