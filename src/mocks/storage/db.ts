/**
 * Mock database lưu trong LocalStorage.
 * Chỉ các Mock API Service (src/services/mock) được phép truy cập module này.
 */
import type {
  Activity,
  Alert,
  AppSettings,
  CaptureImage,
  DetectionResult,
  Farm,
  FarmJournal,
  MaintenanceRecord,
  MonitoringRecord,
  Notification,
  Plot,
  Region,
  Report,
  Role,
  Station,
  StationConfiguration,
  TrapSession,
  User,
  UserCredential,
} from '@/types'
import { ApiError } from '@/types'
import { createSeedData } from '../seed/seed'

export const DB_STORAGE_KEY = 'agriguard.demo.db'
export const DB_VERSION = 3

export interface PasswordResetRequest {
  id: string
  userId: string
  code: string
  expiresAt: string
  used: boolean
}

export interface DbState {
  version: number
  seededAt: string
  anchorDate: string
  roles: Role[]
  users: User[]
  credentials: UserCredential[]
  regions: Region[]
  farms: Farm[]
  plots: Plot[]
  stations: Station[]
  stationConfigs: StationConfiguration[]
  trapSessions: TrapSession[]
  images: CaptureImage[]
  detections: DetectionResult[]
  records: MonitoringRecord[]
  alerts: Alert[]
  journals: FarmJournal[]
  maintenance: MaintenanceRecord[]
  reports: Report[]
  notifications: Notification[]
  activities: Activity[]
  settings: AppSettings
  passwordResets: PasswordResetRequest[]
  counters: Record<string, number>
}

let state: DbState | null = null
const listeners = new Set<() => void>()

function hasStorage() {
  try {
    return typeof window !== 'undefined' && !!window.localStorage
  } catch {
    return false
  }
}

function load(): DbState {
  if (hasStorage()) {
    try {
      const raw = window.localStorage.getItem(DB_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as DbState
        if (parsed && parsed.version === DB_VERSION && Array.isArray(parsed.stations)) return parsed
      }
    } catch {
      // dữ liệu hỏng → seed lại
    }
  }
  const seeded = createSeedData()
  persist(seeded)
  return seeded
}

function persist(s: DbState) {
  if (!hasStorage()) return
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(s))
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22)) {
      throw new ApiError(
        'CONFLICT',
        'Bộ nhớ trình duyệt đã đầy. Hãy xóa bớt ảnh tải lên hoặc khôi phục dữ liệu demo tại Cài đặt.',
        507,
      )
    }
    throw err
  }
}

export const db = {
  /** Đọc trạng thái hiện tại (không sửa trực tiếp — dùng db.write) */
  read(): DbState {
    if (!state) state = load()
    return state
  },

  /**
   * Thực hiện thay đổi theo kiểu transaction: thao tác trên bản sao,
   * chỉ ghi vào bộ nhớ và LocalStorage khi thành công.
   */
  write<T>(mutator: (draft: DbState) => T): T {
    const current = db.read()
    const draft = structuredClone(current)
    const result = mutator(draft)
    persist(draft)
    state = draft
    listeners.forEach((l) => l())
    return result
  },

  nextCode(counterKey: string, prefix: string, pad = 4) {
    return db.write((d) => {
      const n = (d.counters[counterKey] ?? 0) + 1
      d.counters[counterKey] = n
      return `${prefix}${n.toString().padStart(pad, '0')}`
    })
  },

  reset() {
    const seeded = createSeedData()
    persist(seeded)
    state = seeded
    listeners.forEach((l) => l())
  },

  /** Đồng bộ khi một tab khác thay đổi LocalStorage */
  reloadFromStorage() {
    state = null
    db.read()
    listeners.forEach((l) => l())
  },

  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },

  sizeInBytes() {
    if (!hasStorage()) return 0
    return (window.localStorage.getItem(DB_STORAGE_KEY) ?? '').length * 2
  },
}

/** Trả bản sao để UI không vô tình sửa dữ liệu trong mock DB. */
export function clone<T>(value: T): T {
  return structuredClone(value)
}
