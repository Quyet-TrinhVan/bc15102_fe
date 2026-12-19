import type {
  ActivityKind,
  AlertStatus,
  CaptureFrequency,
  DeviceStatus,
  FarmStatus,
  JournalOutcome,
  JournalType,
  MaintenanceType,
  Permission,
  ReportType,
  RiskLevel,
  RoleCode,
  SyncStatus,
  VerificationStatus,
} from '@/types'

export const RISK_LEVELS: RiskLevel[] = ['NORMAL', 'WATCH', 'WARNING', 'CRITICAL']

export const RISK_META: Record<
  RiskLevel,
  { label: string; short: string; color: string; soft: string; text: string; order: number }
> = {
  NORMAL: { label: 'Bình thường', short: 'Bình thường', color: '#16A34A', soft: '#DCFCE7', text: '#166534', order: 0 },
  WATCH: { label: 'Cần theo dõi', short: 'Theo dõi', color: '#EAB308', soft: '#FEF9C3', text: '#854D0E', order: 1 },
  WARNING: { label: 'Cảnh báo', short: 'Cảnh báo', color: '#EA580C', soft: '#FFEDD5', text: '#9A3412', order: 2 },
  CRITICAL: { label: 'Cảnh báo cao', short: 'Cao', color: '#DC2626', soft: '#FEE2E2', text: '#991B1B', order: 3 },
}

export const ALERT_STATUS_META: Record<AlertStatus, { label: string; tone: Tone }> = {
  NEW: { label: 'Mới', tone: 'danger' },
  ACKNOWLEDGED: { label: 'Đã tiếp nhận', tone: 'info' },
  IN_PROGRESS: { label: 'Đang xử lý', tone: 'warning' },
  RESOLVED: { label: 'Đã xử lý', tone: 'success' },
}
export const ALERT_FLOW: AlertStatus[] = ['NEW', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED']

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'orange'

export const DEVICE_STATUS_META: Record<DeviceStatus, { label: string; tone: Tone }> = {
  ONLINE: { label: 'Hoạt động', tone: 'success' },
  OFFLINE: { label: 'Mất kết nối', tone: 'neutral' },
  MAINTENANCE: { label: 'Đang bảo trì', tone: 'warning' },
  ERROR: { label: 'Lỗi thiết bị', tone: 'danger' },
}

export const SYNC_STATUS_META: Record<SyncStatus, { label: string; tone: Tone }> = {
  SYNCED: { label: 'Đã đồng bộ', tone: 'success' },
  PENDING: { label: 'Chờ đồng bộ', tone: 'warning' },
  FAILED: { label: 'Đồng bộ lỗi', tone: 'danger' },
  NEVER: { label: 'Chưa đồng bộ', tone: 'neutral' },
}

export const FARM_STATUS_META: Record<FarmStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Đang giám sát', tone: 'success' },
  PAUSED: { label: 'Tạm dừng', tone: 'warning' },
  ARCHIVED: { label: 'Lưu trữ', tone: 'neutral' },
}

export const VERIFICATION_META: Record<VerificationStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ xác minh', tone: 'warning' },
  VERIFIED: { label: 'Đã xác minh', tone: 'success' },
  ADJUSTED: { label: 'Đã hiệu chỉnh', tone: 'info' },
  REJECTED: { label: 'Không hợp lệ', tone: 'danger' },
}

export const JOURNAL_TYPE_META: Record<JournalType, { label: string; tone: Tone }> = {
  FIELD_INSPECTION: { label: 'Kiểm tra vườn', tone: 'primary' },
  PEST_INSPECTION: { label: 'Kiểm tra dịch hại', tone: 'orange' },
  TRAP_REPLACEMENT: { label: 'Thay bẫy dính', tone: 'warning' },
  DEVICE_INSTALLATION: { label: 'Lắp đặt thiết bị', tone: 'info' },
  DEVICE_MAINTENANCE: { label: 'Bảo trì thiết bị', tone: 'info' },
  PEST_CONTROL: { label: 'Hoạt động phòng trừ', tone: 'success' },
  PESTICIDE_RECORD: { label: 'Ghi nhận sử dụng thuốc BVTV', tone: 'danger' },
  OTHER: { label: 'Ghi chú khác', tone: 'neutral' },
}
export const JOURNAL_TYPES = Object.keys(JOURNAL_TYPE_META) as JournalType[]

export const JOURNAL_OUTCOME_META: Record<JournalOutcome, { label: string; tone: Tone }> = {
  COMPLETED: { label: 'Hoàn thành', tone: 'success' },
  FOLLOW_UP: { label: 'Cần theo dõi tiếp', tone: 'warning' },
  NOT_COMPLETED: { label: 'Chưa hoàn thành', tone: 'neutral' },
}

export const MAINTENANCE_TYPE_META: Record<MaintenanceType, string> = {
  INSTALLATION: 'Lắp đặt',
  CAMERA_CLEANING: 'Vệ sinh camera',
  BATTERY: 'Pin & nguồn',
  FIRMWARE: 'Cập nhật firmware',
  REPAIR: 'Sửa chữa',
  INSPECTION: 'Kiểm tra định kỳ',
}

export const CAPTURE_FREQUENCY_META: Record<CaptureFrequency, string> = {
  DAILY: '1 lần/ngày',
  TWICE_DAILY: '2 lần/ngày',
  EVERY_12H: 'Mỗi 12 giờ',
  EVERY_6H: 'Mỗi 6 giờ',
}

export const ACTIVITY_KIND_META: Record<ActivityKind, { label: string; tone: Tone }> = {
  SYNC: { label: 'Đồng bộ dữ liệu', tone: 'info' },
  DETECTION: { label: 'Nhận diện AI', tone: 'primary' },
  ALERT: { label: 'Cảnh báo', tone: 'danger' },
  TRAP_REPLACEMENT: { label: 'Thay bẫy', tone: 'warning' },
  JOURNAL: { label: 'Nhật ký canh tác', tone: 'success' },
  MAINTENANCE: { label: 'Bảo trì', tone: 'neutral' },
  SYSTEM: { label: 'Hệ thống', tone: 'neutral' },
}

export const REPORT_TYPE_META: Record<ReportType, { label: string; description: string }> = {
  OVERVIEW: {
    label: 'Báo cáo tổng quan vùng trồng',
    description: 'Tình hình chung: vườn, lô, trạm, mật độ rầy và cảnh báo trong kỳ.',
  },
  PEST_MONITORING: {
    label: 'Báo cáo giám sát dịch hại',
    description: 'Diễn biến số lượng rầy theo ngày và theo phiên sử dụng bẫy.',
  },
  STATION_ACTIVITY: {
    label: 'Báo cáo hoạt động trạm',
    description: 'Số ảnh, lần đồng bộ, thay bẫy và bảo trì của từng trạm.',
  },
  ALERTS: {
    label: 'Báo cáo cảnh báo',
    description: 'Thống kê cảnh báo theo mức độ, trạng thái và thời gian xử lý.',
  },
  JOURNALS: {
    label: 'Báo cáo nhật ký canh tác',
    description: 'Tổng hợp các hoạt động canh tác, kiểm tra và phòng trừ đã ghi nhận.',
  },
}

export const ROLE_META: Record<RoleCode, { label: string; tone: Tone }> = {
  ADMIN: { label: 'Quản trị viên', tone: 'primary' },
  FARMER: { label: 'Chủ vườn', tone: 'success' },
  TECHNICIAN: { label: 'Cán bộ kỹ thuật', tone: 'info' },
}

export const PERMISSION_META: Record<Permission, { label: string; group: string }> = {
  'farm:write': { label: 'Thêm / sửa vườn, lô sản xuất', group: 'Vùng trồng' },
  'farm:delete': { label: 'Xóa vườn, lô sản xuất', group: 'Vùng trồng' },
  'station:write': { label: 'Thêm / sửa trạm giám sát, cấu hình', group: 'Trạm giám sát' },
  'station:sync': { label: 'Đồng bộ dữ liệu trạm', group: 'Trạm giám sát' },
  'maintenance:write': { label: 'Ghi nhận bảo trì thiết bị', group: 'Trạm giám sát' },
  'detection:run': { label: 'Chạy nhận diện AI', group: 'Nhận diện AI' },
  'detection:verify': { label: 'Xác minh / hiệu chỉnh kết quả AI', group: 'Nhận diện AI' },
  'alert:manage': { label: 'Tiếp nhận, cập nhật cảnh báo', group: 'Cảnh báo' },
  'alert:assign': { label: 'Giao người phụ trách cảnh báo', group: 'Cảnh báo' },
  'journal:write': { label: 'Thêm / sửa nhật ký canh tác', group: 'Nhật ký' },
  'journal:delete': { label: 'Xóa nhật ký canh tác', group: 'Nhật ký' },
  'report:export': { label: 'Xuất báo cáo, CSV', group: 'Báo cáo' },
  'settings:thresholds': { label: 'Cấu hình ngưỡng cảnh báo', group: 'Cài đặt' },
  'settings:schedule': { label: 'Cấu hình lịch giám sát', group: 'Cài đặt' },
  'users:manage': { label: 'Quản lý người dùng', group: 'Cài đặt' },
  'demo:reset': { label: 'Khôi phục dữ liệu demo', group: 'Cài đặt' },
}
export const ALL_PERMISSIONS = Object.keys(PERMISSION_META) as Permission[]

export const DETECTION_TARGET = {
  name: 'Rầy chổng cánh',
  scientificName: 'Diaphorina citri',
  modelName: 'YOLO Demo',
} as const

export const DEMO_DISCLAIMER = 'Dữ liệu demo — chỉ phục vụ trình diễn sản phẩm'

/** Khoảng thời gian (giờ) coi là "đồng bộ gần đây" */
export const RECENT_SYNC_HOURS = 24
