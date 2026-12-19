/**
 * Data models của AgriGuard AI.
 * Toàn bộ ID là chuỗi (string) và được dùng thống nhất để liên kết giữa các entity.
 * Thời gian lưu dưới dạng ISO 8601 (UTC) — hiển thị theo múi giờ trình duyệt.
 */

export type ID = string
export type ISODateTime = string
export type ISODate = string // YYYY-MM-DD

/* ------------------------------------------------------------------ */
/* Người dùng & phân quyền                                              */
/* ------------------------------------------------------------------ */

export type RoleCode = 'ADMIN' | 'FARMER' | 'TECHNICIAN'

export type Permission =
  | 'farm:write'
  | 'farm:delete'
  | 'station:write'
  | 'station:sync'
  | 'detection:run'
  | 'detection:verify'
  | 'alert:manage'
  | 'alert:assign'
  | 'journal:write'
  | 'journal:delete'
  | 'maintenance:write'
  | 'report:export'
  | 'settings:thresholds'
  | 'settings:schedule'
  | 'users:manage'
  | 'demo:reset'

export interface Role {
  id: ID
  code: RoleCode
  name: string
  description: string
  permissions: Permission[]
}

export type UserStatus = 'ACTIVE' | 'INACTIVE'

export interface User {
  id: ID
  email: string
  username: string
  fullName: string
  phone: string
  roleCode: RoleCode
  organization: string
  title: string
  status: UserStatus
  avatarColor: string
  farmIds: ID[]
  createdAt: ISODateTime
  lastLoginAt?: ISODateTime | null
}

/** Bản ghi tài khoản lưu trong mock DB (có mật khẩu dạng thô — CHỈ dành cho demo). */
export interface UserCredential {
  userId: ID
  password: string
}

/** Phiên đăng nhập demo: token opaque + thời điểm hết hạn. Không có refresh token (ADR-012). */
export interface AuthSession {
  accessToken: string
  expiresAt: ISODateTime
  user: User
  role: Role
  remember: boolean
}

/* ------------------------------------------------------------------ */
/* Vùng trồng → Vườn → Lô → Trạm                                       */
/* ------------------------------------------------------------------ */

export interface Region {
  id: ID
  code: string
  name: string
  province: string
  center: GeoPoint
}

export interface GeoPoint {
  lat: number
  lng: number
}

export type FarmStatus = 'ACTIVE' | 'PAUSED' | 'ARCHIVED'

export interface Farm {
  id: ID
  regionId: ID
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
  location: GeoPoint
  /** Ảnh minh họa: tham chiếu nội bộ "illustration:<variant>" hoặc data URL */
  imageRef: string
  description: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export interface Plot {
  id: ID
  farmId: ID
  code: string
  name: string
  areaHa: number
  variety: string
  plantingYear: number
  treeCount: number
  /** Đa giác tương đối (0–1) trên sơ đồ vườn, dùng cho sơ đồ dự phòng (null nếu chưa có) */
  schematic: { x: number; y: number; w: number; h: number } | null
  boundary: GeoPoint[]
  note: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type DeviceStatus = 'ONLINE' | 'OFFLINE' | 'MAINTENANCE' | 'ERROR'
export type SyncStatus = 'SYNCED' | 'PENDING' | 'FAILED' | 'NEVER'

export interface Station {
  id: ID
  code: string
  name: string
  farmId: ID
  plotId: ID
  deviceStatus: DeviceStatus
  syncStatus: SyncStatus
  location: GeoPoint
  /** Vị trí tương đối trên sơ đồ vườn (0–1); null nếu chưa có */
  schematic: { x: number; y: number } | null
  installedAt: ISODateTime
  /** Thời điểm thiết bị chụp ảnh gần nhất — null khi chưa có dữ liệu từ thiết bị */
  lastCaptureAt?: ISODateTime | null
  /** Thời điểm thiết bị đồng bộ gần nhất — null khi chưa từng đồng bộ (không giả lập) */
  lastSyncAt?: ISODateTime | null
  /** Số ảnh đã chụp nhưng chưa đồng bộ */
  pendingImages: number
  /** Pin (%) do thiết bị báo — null khi chưa ghi nhận (KHÔNG hiển thị 0%) */
  batteryPercent: number | null
  /** Tín hiệu do thiết bị báo — null khi chưa ghi nhận */
  signalLabel: string | null
  currentTrapSessionId?: ID | null
  note: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type CaptureFrequency = 'DAILY' | 'TWICE_DAILY' | 'EVERY_6H' | 'EVERY_12H'

export interface StationConfiguration {
  id: ID
  stationId: ID
  deviceCode: string
  firmwareVersion: string | null
  installPosition: string
  poleHeightM: number | null
  captureTimes: string[] // "HH:mm"
  captureFrequency: CaptureFrequency
  flashEnabled: boolean
  syncMethod: string
  updatedAt: ISODateTime
}

/* ------------------------------------------------------------------ */
/* Phiên bẫy, ảnh, kết quả nhận diện, dữ liệu giám sát                  */
/* ------------------------------------------------------------------ */

export type TrapSessionStatus = 'ACTIVE' | 'CLOSED'

/** Một phiên sử dụng tấm bẫy dính: từ lúc lắp tấm bẫy mới đến khi thay. */
export interface TrapSession {
  id: ID
  code: string
  stationId: ID
  startedAt: ISODateTime
  endedAt?: ISODateTime | null
  status: TrapSessionStatus
  trapType: string
  /** Chỉ có ở chế độ mock: hạt giống sinh ảnh minh họa SVG. Backend không trả. */
  imageSeed?: number
  journalId?: ID | null
  note: string
  /**
   * FIELD: phiên bẫy theo vòng đời thông thường. DEMO_HISTORICAL: phiên do máy chủ tự tạo
   * để chứa quan sát lịch sử DEMO (luôn CLOSED, không phải tấm bẫy được ghi nhận tại vườn).
   */
  origin?: TrapSessionOrigin
}

export type TrapSessionOrigin = 'FIELD' | 'DEMO_HISTORICAL'

export type ImageSource = 'STATION' | 'UPLOAD' | 'SAMPLE'

/** DEMO_OBSERVATION: thời điểm quan sát do người dùng chọn ở chế độ quan sát lịch sử DEMO (không phải giờ chụp thật). */
export type CaptureTimeSource = 'CLIENT' | 'UPLOAD_TIME' | 'DEMO_OBSERVATION'

export interface CaptureImage {
  id: ID
  stationId: ID
  trapSessionId?: ID
  source: ImageSource
  /**
   * Tham chiếu ảnh:
   *  - Chế độ http: URL tuyệt đối ký ngắn hạn do backend sinh (/api/v1/images/<token>) — không lưu lại
   *  - Chế độ mock: "trap:<seed>:…" (ảnh SVG) hoặc data URL
   */
  imageRef: string
  fileName: string
  width: number
  height: number
  sizeBytes?: number
  contentType?: string
  capturedAt: ISODateTime
  /** CLIENT = thời điểm chụp do người dùng cung cấp; UPLOAD_TIME = lấy theo giờ tải lên */
  capturedAtSource?: CaptureTimeSource
  /** Thời điểm thiết bị đồng bộ — null với ảnh tải lên thủ công */
  syncedAt?: ISODateTime | null
  uploadedAt?: ISODateTime
  uploadedBy?: ID | null
  createdAt: ISODateTime
  detectionId?: ID | null
  verification?: VerificationStatus | null
}

/** Tọa độ chuẩn hóa 0–1 theo kích thước ảnh (đã áp EXIF orientation). */
export interface BoundingBox {
  id: ID
  x: number
  y: number
  w: number
  h: number
  label: string
  classId?: number
  /** Confidence của mô hình; null với khung người dùng vẽ (không bịa confidence) */
  confidence: number | null
  source: 'MODEL' | 'MANUAL'
  /** Người dùng đánh dấu là nhận diện sai */
  rejected?: boolean
}

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'ADJUSTED' | 'REJECTED'
/** MODEL = inference YOLO thật (backend). DEMO_SEED / SIMULATED chỉ có ở chế độ mock. */
export type DetectionMode = 'MODEL' | 'DEMO_SEED' | 'SIMULATED'

export interface DetectionResult {
  id: ID
  imageId: ID
  stationId: ID
  trapSessionId?: ID
  modelName: string
  mode: DetectionMode
  targetName: string
  scientificName: string
  boxes: BoundingBox[]
  /** Số khung không bị loại hiện tại (trước xác minh = rawCount) */
  count: number
  /** Số rầy mô hình trả về ban đầu — không đổi khi người dùng hiệu chỉnh */
  rawCount: number
  /** Số đã xác minh — chỉ có sau khi xác nhận thành công; null khi PENDING/REJECTED */
  verifiedCount?: number | null
  avgConfidence: number
  processingMs: number
  verification: VerificationStatus
  verifiedBy?: ID | null
  verifiedAt?: ISODateTime | null
  note: string
  modelVersion?: string
  modelSha256?: string
  confidenceThreshold?: number
  iouThreshold?: number
  imageSize?: number
  inferenceDevice?: string
  /** Ảnh đã vẽ khung do backend sinh (URL ký ngắn hạn) */
  annotatedImageRef?: string | null
  processedAt?: ISODateTime
  createdAt: ISODateTime
}

export type RiskLevel = 'NORMAL' | 'WATCH' | 'WARNING' | 'CRITICAL'

/**
 * Một bản ghi giám sát = một ảnh bẫy đã được nhận diện tại một thời điểm.
 *  - trapCount: số rầy đang có trên tấm bẫy tại thời điểm chụp (tích lũy trong phiên).
 *  - newCount: số rầy mới ghi nhận so với ảnh trước đó trong cùng phiên (nếu xác định được).
 */
export interface MonitoringRecord {
  id: ID
  stationId: ID
  farmId: ID
  plotId: ID
  trapSessionId: ID
  imageId: ID
  detectionId: ID
  capturedAt: ISODateTime
  /** Nguồn của capturedAt; DEMO_OBSERVATION = quan sát lịch sử DEMO */
  capturedAtSource?: CaptureTimeSource
  /** Thời điểm thiết bị đồng bộ — null với ảnh tải lên thủ công */
  syncedAt?: ISODateTime | null
  uploadedAt?: ISODateTime
  trapCount: number
  /** null khi không xác định được (số đếm giảm so với ảnh trước trong phiên) */
  newCount: number | null
  riskLevel: RiskLevel
  verification: VerificationStatus
  verifiedAt?: ISODateTime | null
  createdAt: ISODateTime
}

/* ------------------------------------------------------------------ */
/* Cảnh báo                                                            */
/* ------------------------------------------------------------------ */

export type AlertStatus = 'NEW' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED'

export interface AlertHistoryEntry {
  id: ID
  at: ISODateTime
  byUserId?: ID | null
  action: 'CREATED' | 'ACKNOWLEDGED' | 'ASSIGNED' | 'STATUS_CHANGED' | 'NOTE' | 'ATTACHMENT' | 'JOURNAL_LINKED' | 'UPDATED'
  fromStatus?: AlertStatus | null
  toStatus?: AlertStatus | null
  message: string
}

export interface AlertAttachment {
  id: ID
  name: string
  /** Chế độ http: URL ký ngắn hạn (= url). Chế độ mock: data URL. */
  dataUrl: string
  url?: string
  contentType?: string
  sizeBytes?: number
  uploadedBy: ID
  uploadedAt: ISODateTime
}

export interface Alert {
  id: ID
  code: string
  level: RiskLevel
  title: string
  message: string
  stationId: ID
  farmId: ID
  plotId: ID
  trapSessionId?: ID
  recordId?: ID
  detectionId?: ID
  /** Số rầy của quan sát kích hoạt (hoặc nâng mức) cảnh báo — snapshot, không phải số hiện tại */
  pestCount: number
  thresholdLabel: string
  thresholdMinCount?: number
  status: AlertStatus
  assigneeId?: ID | null
  acknowledgedAt?: ISODateTime | null
  createdAt: ISODateTime
  updatedAt: ISODateTime
  resolvedAt?: ISODateTime | null
  resolutionNote?: string | null
  attachments: AlertAttachment[]
  history: AlertHistoryEntry[]
  journalIds: ID[]
}

/* ------------------------------------------------------------------ */
/* Nhật ký canh tác & bảo trì                                          */
/* ------------------------------------------------------------------ */

export type JournalType =
  | 'FIELD_INSPECTION'
  | 'PEST_INSPECTION'
  | 'TRAP_REPLACEMENT'
  | 'DEVICE_INSTALLATION'
  | 'DEVICE_MAINTENANCE'
  | 'PEST_CONTROL'
  | 'PESTICIDE_RECORD'
  | 'OTHER'

export type JournalOutcome = 'COMPLETED' | 'FOLLOW_UP' | 'NOT_COMPLETED'

export interface FarmJournal {
  id: ID
  code: string
  title: string
  type: JournalType
  farmId: ID
  plotId?: ID | null
  stationId?: ID | null
  performedAt: ISODateTime
  performedBy: string
  createdBy: ID
  content: string
  attachments: AlertAttachment[]
  alertId?: ID | null
  outcome: JournalOutcome
  resultNote: string
  /** Với loại thay bẫy: phiên bẫy mới được tạo */
  trapSessionId?: ID | null
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type MaintenanceType = 'INSTALLATION' | 'CAMERA_CLEANING' | 'BATTERY' | 'FIRMWARE' | 'REPAIR' | 'INSPECTION'

export interface MaintenanceRecord {
  id: ID
  stationId: ID
  type: MaintenanceType
  title: string
  description: string
  performedAt: ISODateTime
  performedBy: string
  result: 'OK' | 'NEEDS_FOLLOW_UP'
  createdAt: ISODateTime
}

/* ------------------------------------------------------------------ */
/* Báo cáo, thông báo, hoạt động, cấu hình                             */
/* ------------------------------------------------------------------ */

export type ReportType = 'OVERVIEW' | 'PEST_MONITORING' | 'STATION_ACTIVITY' | 'ALERTS' | 'JOURNALS'

export interface ReportParams {
  type: ReportType
  farmId?: ID | null
  plotId?: ID | null
  stationId?: ID | null
  from: ISODate
  to: ISODate
}

/** Tệp CSV đã lưu khi tạo báo cáo (tải bằng request có xác thực — RPT-06). */
export interface ReportFile {
  fileName: string
  contentType: string
  downloadPath: string
}

export interface Report {
  id: ID
  code: string
  title: string
  params: ReportParams
  createdBy: ID
  createdAt: ISODateTime
  file?: ReportFile | null
}

export type NotificationKind = 'ALERT' | 'SYNC' | 'DETECTION' | 'JOURNAL' | 'SYSTEM'

export interface Notification {
  id: ID
  kind: NotificationKind
  level?: RiskLevel | null
  title: string
  message: string
  link?: string | null
  read: boolean
  createdAt: ISODateTime
}

export type ActivityKind = 'SYNC' | 'DETECTION' | 'ALERT' | 'TRAP_REPLACEMENT' | 'JOURNAL' | 'MAINTENANCE' | 'SYSTEM'

export interface Activity {
  id: ID
  kind: ActivityKind
  title: string
  description: string
  stationId?: ID | null
  farmId?: ID | null
  link?: string | null
  actorName: string
  createdAt: ISODateTime
}

export interface AlertThreshold {
  level: RiskLevel
  label: string
  /** Số rầy tối thiểu trên một tấm bẫy để rơi vào mức này */
  minCount: number
  description?: string
}

export interface NotificationSettings {
  inApp: boolean
  emailSimulated: boolean
  smsSimulated: boolean
  /** Mức cảnh báo tối thiểu để phát sinh cảnh báo mới */
  minAlertLevel: RiskLevel
  dailyDigest: boolean
  digestTime: string
}

export interface MonitoringScheduleSettings {
  defaultCaptureTimes: string[]
  defaultFrequency: CaptureFrequency
  trapReplacementDays: number
  syncReminderHours: number
}

export interface AppSettings {
  thresholds: AlertThreshold[]
  /** true khi ngưỡng còn là giá trị DEMO_DEFAULT (chưa được kiểm chứng khoa học) */
  thresholdsDemoDefault?: boolean
  notifications: NotificationSettings
  schedule: MonitoringScheduleSettings
  updatedAt: ISODateTime
  updatedBy?: ID | null
  /** Cấu hình máy chủ (chỉ đọc): cho phép ghi quan sát tại thời điểm trong quá khứ (DEMO) */
  demoHistoricalObservations?: boolean
}
