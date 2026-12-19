/** Ghi nhận hoạt động, thông báo và cảnh báo — dùng trong transaction db.write. */
import { RISK_META } from '@/config/constants'
import type { DbState } from '@/mocks/storage/db'
import type { Activity, Alert, MonitoringRecord, Notification, Station } from '@/types'
import { alertMessage, alertTitle, evaluateAlertRule } from '@/utils/alertRules'
import { uid } from '@/utils/random'
import { thresholdRangeLabel } from '@/utils/risk'

export function pushActivity(d: DbState, a: Omit<Activity, 'id' | 'createdAt'> & { createdAt?: string }) {
  d.activities.unshift({ id: uid('act'), createdAt: a.createdAt ?? new Date().toISOString(), ...a })
  if (d.activities.length > 400) d.activities.length = 400
}

export function pushNotification(d: DbState, n: Omit<Notification, 'id' | 'createdAt' | 'read'>) {
  if (!d.settings.notifications.inApp) return
  d.notifications.unshift({ id: uid('ntf'), createdAt: new Date().toISOString(), read: false, ...n })
  if (d.notifications.length > 100) d.notifications.length = 100
}

/** Đánh giá quy tắc cảnh báo cho một bản ghi giám sát mới; tạo cảnh báo nếu đủ điều kiện. */
export function maybeCreateAlert(d: DbState, record: MonitoringRecord, station: Station, actorName: string): Alert | undefined {
  const sessionAlerts = d.alerts.filter((a) => a.trapSessionId === record.trapSessionId)
  const result = evaluateAlertRule({
    count: record.trapCount,
    thresholds: d.settings.thresholds,
    minLevel: d.settings.notifications.minAlertLevel,
    sessionAlerts,
  })
  if (!result.create) return undefined
  const plot = d.plots.find((p) => p.id === station.plotId)
  const thresholdLabel = thresholdRangeLabel(result.level, d.settings.thresholds)
  const n = (d.counters.alert ?? d.alerts.length) + 1
  d.counters.alert = n
  const now = new Date().toISOString()
  const alert: Alert = {
    id: uid('alt'),
    code: `CB-${new Date().getFullYear()}-${n.toString().padStart(4, '0')}`,
    level: result.level,
    title: alertTitle(result.level, station.code, record.trapCount),
    message: alertMessage(result.level, station.name, plot?.name ?? '', record.trapCount, thresholdLabel),
    stationId: station.id,
    farmId: station.farmId,
    plotId: station.plotId,
    trapSessionId: record.trapSessionId,
    recordId: record.id,
    detectionId: record.detectionId,
    pestCount: record.trapCount,
    thresholdLabel,
    status: 'NEW',
    createdAt: now,
    updatedAt: now,
    attachments: [],
    history: [
      {
        id: uid('ah'),
        at: now,
        action: 'CREATED',
        toStatus: 'NEW',
        message: `Hệ thống tạo cảnh báo tự động (${result.reason}).`,
      },
    ],
    journalIds: [],
  }
  d.alerts.push(alert)
  pushNotification(d, {
    kind: 'ALERT',
    level: alert.level,
    title: `${alert.code} — ${RISK_META[alert.level].label}`,
    message: alert.title,
    link: `/alerts/${alert.id}`,
  })
  pushActivity(d, {
    kind: 'ALERT',
    title: `Phát sinh cảnh báo ${alert.code}`,
    description: alert.title,
    stationId: station.id,
    farmId: station.farmId,
    link: `/alerts/${alert.id}`,
    actorName,
  })
  return alert
}

/** Tính lại mức rủi ro các bản ghi khi thay đổi ngưỡng. */
export function recomputeRecordLevels(d: DbState, levelFor: (count: number) => MonitoringRecord['riskLevel']) {
  d.records.forEach((r) => {
    r.riskLevel = levelFor(r.trapCount)
  })
}
