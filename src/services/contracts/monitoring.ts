import type {
  Activity,
  DashboardMetrics,
  Granularity,
  ID,
  MonitoringFilter,
  MonitoringRecord,
  MonitoringStats,
  PlotComparisonItem,
  TrendData,
} from '@/types'

export type TrendMetric = 'trap' | 'new'

export interface TrendQuery extends MonitoringFilter {
  granularity: Granularity
  metric: TrendMetric
  stationIds?: ID[]
}

export interface MonitoringRow extends MonitoringRecord {
  stationCode: string
  stationName: string
  plotName: string
  sessionCode: string
  imageRef: string
  avgConfidence: number
}

/** /monitoring/summary, /monitoring/trend, /monitoring/records, /monitoring/stats, /activities */
export interface MonitoringService {
  getDashboardMetrics(farmId?: ID): Promise<DashboardMetrics>
  getTrend(query: TrendQuery): Promise<TrendData>
  listRecords(filter?: MonitoringFilter): Promise<MonitoringRow[]>
  getStats(filter?: MonitoringFilter): Promise<MonitoringStats>
  comparePlots(filter?: MonitoringFilter): Promise<PlotComparisonItem[]>
  listActivities(params?: { farmId?: ID; limit?: number }): Promise<Activity[]>
}
