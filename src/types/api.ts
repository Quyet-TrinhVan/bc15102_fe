import type {
  Activity,
  Alert,
  AlertStatus,
  CaptureImage,
  DetectionResult,
  Farm,
  FarmJournal,
  FarmStatus,
  ID,
  ISODate,
  JournalOutcome,
  JournalType,
  MaintenanceType,
  MonitoringRecord,
  Plot,
  RiskLevel,
  Station,
  StationConfiguration,
  TrapSession,
  DeviceStatus,
  User,
  RoleCode,
  UserStatus,
  VerificationStatus,
  BoundingBox,
  ReportParams,
} from './entities'

/* ------------------------------------------------------------------ */
/* Lỗi API thống nhất                                                  */
/* ------------------------------------------------------------------ */

/** Nhóm lỗi phía frontend, suy ra từ HTTP status (hoặc lỗi mạng/hủy/hết thời gian). */
export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'CONFLICT'
  | 'LENGTH_REQUIRED'
  | 'TOO_LARGE'
  | 'UNSUPPORTED_MEDIA'
  | 'RATE_LIMITED'
  | 'SERVER'
  | 'UNAVAILABLE'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'NOT_IMPLEMENTED'
  | 'UNKNOWN'

export interface ApiErrorExtra {
  /** Mã lỗi ổn định của backend (error.code), ví dụ INVALID_CREDENTIALS, IMAGE_ALREADY_PROCESSED */
  errorCode?: string
  /** Request ID (header X-Request-ID / error.request_id) để đối chiếu log backend */
  requestId?: string
}

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number
  readonly details?: Record<string, string>
  readonly errorCode?: string
  readonly requestId?: string

  constructor(code: ApiErrorCode, message: string, status = 400, details?: Record<string, string>, extra: ApiErrorExtra = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
    this.errorCode = extra.errorCode
    this.requestId = extra.requestId
  }
}

/* ------------------------------------------------------------------ */
/* Khoảng thời gian & bộ lọc                                           */
/* ------------------------------------------------------------------ */

export interface DateRange {
  from: ISODate
  to: ISODate
}

export type Granularity = 'day' | 'week' | 'month'

export interface FarmFilter {
  search?: string
  status?: FarmStatus | 'ALL'
}

export interface StationFilter {
  search?: string
  farmId?: ID
  plotId?: ID
  deviceStatus?: DeviceStatus | 'ALL'
  riskLevel?: RiskLevel | 'ALL'
}

export interface MonitoringFilter extends Partial<DateRange> {
  farmId?: ID
  plotId?: ID
  stationId?: ID
  trapSessionId?: ID
  verification?: VerificationStatus | 'ALL'
  riskLevel?: RiskLevel | 'ALL'
}

export interface AlertFilter extends Partial<DateRange> {
  search?: string
  farmId?: ID
  stationId?: ID
  level?: RiskLevel | 'ALL'
  status?: AlertStatus | 'ALL' | 'OPEN'
  assigneeId?: ID
}

export interface JournalFilter extends Partial<DateRange> {
  search?: string
  farmId?: ID
  plotId?: ID
  stationId?: ID
  type?: JournalType | 'ALL'
  alertId?: ID
}

/* ------------------------------------------------------------------ */
/* Payload tạo / cập nhật                                              */
/* ------------------------------------------------------------------ */

export interface LoginPayload {
  identifier: string
  password: string
  remember: boolean
}

export interface ForgotPasswordResult {
  requestId: string
  maskedEmail: string
  /** Mã xác nhận giả lập — hiển thị trực tiếp vì không gửi email thật */
  demoCode: string
  expiresAt: string
}

export interface ResetPasswordPayload {
  requestId: string
  code: string
  newPassword: string
}

export interface UserInput {
  email: string
  username: string
  fullName: string
  phone: string
  roleCode: RoleCode
  organization: string
  title: string
  status: UserStatus
  password?: string
}

export interface ProfileInput {
  fullName: string
  phone: string
  organization: string
  title: string
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

export interface FarmInput {
  code: string
  name: string
  address: string
  province: string
  areaHa: number
  crop: string
  varieties: string[]
  ownerName: string
  ownerPhone: string
  status: FarmStatus
  description: string
  lat: number
  lng: number
}

export interface PlotInput {
  farmId: ID
  code: string
  name: string
  areaHa: number
  variety: string
  plantingYear: number
  treeCount: number
  note: string
}

export interface StationInput {
  code: string
  name: string
  farmId: ID
  plotId: ID
  deviceStatus: DeviceStatus
  lat: number
  lng: number
  note: string
  deviceCode: string
  installPosition: string
  captureTimes: string[]
}

export type StationConfigInput = Omit<StationConfiguration, 'id' | 'stationId' | 'updatedAt'>

export interface SyncResult {
  station: Station
  importedRecords: number
  message: string
}

export interface MaintenanceInput {
  stationId: ID
  type: MaintenanceType
  title: string
  description: string
  performedAt: string
  performedBy: string
  result: 'OK' | 'NEEDS_FOLLOW_UP'
}

/**
 * DET-02 — multipart/form-data: đúng một trong `file` (ảnh gốc, không nén) hoặc `sampleId`.
 */
export type AnalyzeImagePayload = {
  stationId: ID
  /** ISO 8601 có offset; bỏ trống → backend dùng giờ nhận (capturedAtSource = UPLOAD_TIME) */
  capturedAt?: string
} & ({ file: File; sampleId?: undefined } | { sampleId: string; file?: undefined })

export interface AnalyzeImageResult {
  image: CaptureImage
  detection: DetectionResult
  /** true khi ảnh trùng với một kết quả nháp còn PENDING (cùng phiên bẫy; chế độ DEMO: cùng trạm và thời điểm quan sát) */
  duplicate?: boolean
  /** Phiên bẫy máy chủ đã xác định cho ảnh (origin DEMO_HISTORICAL nếu được tạo tự động) */
  trapSession?: TrapSession | null
}

export interface SaveDetectionPayload {
  imageId: ID
  detectionId: ID
  boxes: (BoundingBox | BoundingBoxInput)[]
  verification: Exclude<VerificationStatus, 'PENDING'>
  note: string
}

/** Khung gửi lên khi xác nhận: khung MODEL giữ id (chỉ đổi `rejected`); khung thủ công mới KHÔNG có id, confidence = null. */
export interface BoundingBoxInput {
  id?: ID
  x: number
  y: number
  w: number
  h: number
  label?: string
  confidence?: number | null
  source?: 'MODEL' | 'MANUAL'
  rejected?: boolean
}

export interface SaveDetectionResult {
  /** null khi REJECTED (ảnh bị loại không phải quan sát) */
  record: MonitoringRecord | null
  detection: DetectionResult
  /** Cảnh báo vừa tạo hoặc vừa nâng mức do quan sát này; null nếu không có */
  alert?: Alert | null
  /** true khi gửi lại y hệt quyết định đã lưu (không tạo dữ liệu mới) */
  unchanged?: boolean
}

export interface AlertStatusPayload {
  status: AlertStatus
  note?: string
}

/** ALT-08 / JRN-06: một tệp ảnh JPEG/PNG gửi bằng multipart (field `file`). */
export type AttachmentUpload = File

export interface JournalInput {
  title: string
  type: JournalType
  farmId: ID
  plotId?: ID
  stationId?: ID
  performedAt: string
  performedBy: string
  content: string
  alertId?: ID
  outcome: JournalOutcome
  resultNote: string
}

/** TRAP-01: thay tấm bẫy — đóng phiên ACTIVE và mở phiên mới. */
export interface TrapReplaceInput {
  startedAt?: string
  trapType?: string
  note?: string
}

/** TRAP-02: kết thúc phiên bẫy (không mở phiên mới). */
export interface TrapCloseInput {
  endedAt?: string
  note?: string
}

export interface DetectionWithContext {
  detection: DetectionResult
  image: CaptureImage
  record?: MonitoringRecord | null
  station?: Station | null
}

export interface StationDetailBundle {
  station: Station
  configuration: StationConfiguration
  sessions: TrapSession[]
}

export interface ActivityList {
  items: Activity[]
}

export type GenerateReportPayload = ReportParams

export type { Farm, Plot, Station, User, Alert, FarmJournal }
