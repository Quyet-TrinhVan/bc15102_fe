import type {
  Activity,
  Alert,
  CaptureImage,
  DetectionResult,
  Farm,
  FarmJournal,
  ID,
  MonitoringRecord,
  Plot,
  RiskLevel,
  Station,
  TrapSession,
  ReportParams,
  Report,
} from './entities'

/** Ảnh chụp nhanh trạng thái một trạm — được tính từ dữ liệu, không lưu trữ. */
export interface StationSnapshot {
  station: Station
  farm?: Farm | null
  plot?: Plot | null
  currentSession?: TrapSession | null
  /** Quan sát VERIFIED/ADJUSTED mới nhất của trạm (mọi phiên) — có thể thuộc phiên bẫy cũ */
  latestRecord?: MonitoringRecord | null
  latestImage?: CaptureImage | null
  /** Số rầy trên tấm bẫy hiện tại (quan sát mới nhất của phiên ACTIVE); 0 khi chưa có dữ liệu — xem hasCurrentData */
  latestCount: number
  /** true khi phiên ACTIVE đã có ít nhất một quan sát (phân biệt "chưa có dữ liệu" với 0) */
  hasCurrentData?: boolean
  riskLevel: RiskLevel
  syncedRecently: boolean
}

export interface FarmSummary {
  farm: Farm
  plotCount: number
  stationCount: number
  riskLevel: RiskLevel
  openAlerts: number
  latestTotalCount: number
}

export interface DashboardMetrics {
  regionCount: number
  farmCount: number
  plotCount: number
  stationCount: number
  syncedRecentlyCount: number
  latestTotalCount: number
  /** Số trạm có quan sát trong phiên bẫy hiện tại */
  stationsWithData?: number
  stationsWithAlert: number
  openAlerts: number
  newAlerts: number
  generatedAt: string
}

export interface TrendPoint {
  /** Nhãn kỳ (ngày/tuần/tháng) */
  key: string
  label: string
  /** Giá trị theo trạm: stationId → số rầy */
  [stationId: string]: number | string | null
}

export interface TrendSeries {
  id: ID
  code: string
  name: string
}

export interface TrendData {
  points: TrendPoint[]
  series: TrendSeries[]
  /** Ngưỡng cảnh báo hiện hành, để vẽ reference line */
  thresholds: { level: RiskLevel; minCount: number; label: string }[]
  thresholdsDemoDefault?: boolean
  note: string
}

export interface LatestDetectionItem {
  detection: DetectionResult
  image: CaptureImage
  station?: Station | null
  record?: MonitoringRecord | null
}

export interface TrapSessionSummary {
  session: TrapSession
  station?: Station | null
  recordCount: number
  /** Số rầy cuối phiên (số lớn nhất ghi nhận trên tấm bẫy) */
  finalCount: number
  peakLevel: RiskLevel
  days: number
}

export interface MonitoringStats {
  totalRecords: number
  verifiedRecords: number
  pendingRecords: number
  /** Tổng số rầy trên các tấm bẫy hiện tại (ảnh mới nhất của mỗi trạm) */
  currentTrapTotal: number
  /** Tổng số rầy mới ghi nhận trong kỳ (cộng newCount — không cộng trùng ảnh) */
  newInRange: number
  /** Tổng theo phiên bẫy: cộng số cuối của từng phiên có dữ liệu trong kỳ */
  sessionTotal: number
  sessions: TrapSessionSummary[]
}

export interface PlotComparisonItem {
  plotId: ID
  plotCode: string
  plotName: string
  stationCount: number
  currentCount: number
  newInRange: number
  peakCount: number
  riskLevel: RiskLevel
  /** Số quan sát trong phạm vi lọc */
  observationCount?: number
  /** Lô có quan sát trong phiên bẫy hiện tại (phân biệt với 0) */
  hasCurrentData?: boolean
}

export interface AlertDetailBundle {
  alert: Alert
  station?: Station | null
  farm?: Farm | null
  plot?: Plot | null
  /** Quan sát kích hoạt cảnh báo */
  record?: MonitoringRecord | null
  detection?: DetectionResult | null
  image?: CaptureImage | null
  journals: FarmJournal[]
  recentRecords: MonitoringRecord[]
}

export interface ReportTableColumn {
  key: string
  label: string
  align?: 'left' | 'right' | 'center' | null
}

export interface ReportData {
  report: Report
  title: string
  subtitle: string
  params: ReportParams
  scopeLabel: string
  kpis: { label: string; value: string; hint?: string }[]
  chart?: {
    kind: 'line' | 'bar'
    xKey: string
    series: { key: string; name: string }[]
    data: Record<string, string | number | null>[]
    referenceLines?: { value: number; label: string; level: RiskLevel }[] | null
  } | null
  table: {
    columns: ReportTableColumn[]
    rows: Record<string, string | number | null>[]
  }
  insights: string[]
  /** Cách tính và lưu ý (ngưỡng DEMO_DEFAULT chưa kiểm chứng khoa học) */
  disclaimer?: string[]
  generatedAt: string
}

export type { Activity }
