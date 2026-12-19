import type { AlertThreshold, AppSettings, Permission, Role } from '@/types'

/** ID cố định của dữ liệu seed — dùng chung giữa các entity để liên kết nhất quán. */
export const IDS = {
  region: 'reg_caophong',
  farm: 'farm_cp001',
  plotA: 'plot_cp_a',
  plotB: 'plot_cp_b',
  stationCP01: 'st_cp01',
  stationCP02: 'st_cp02',
  userAdmin: 'usr_admin',
  userFarmer: 'usr_farmer',
  userTech: 'usr_technician',
} as const

export const DEFAULT_THRESHOLDS: AlertThreshold[] = [
  { level: 'NORMAL', label: 'Bình thường', minCount: 0, description: 'Mật độ thấp, tiếp tục giám sát định kỳ.' },
  {
    level: 'WATCH',
    label: 'Cần theo dõi',
    minCount: 3,
    description: 'Mật độ bắt đầu tăng, kiểm tra lộc non và theo dõi sát diễn biến.',
  },
  {
    level: 'WARNING',
    label: 'Cảnh báo',
    minCount: 5,
    description: 'Mật độ tăng rõ, cần kiểm tra và xác minh thực địa.',
  },
  {
    level: 'CRITICAL',
    label: 'Cảnh báo cao',
    minCount: 7,
    description: 'Vượt ngưỡng giám sát demo, ưu tiên kiểm tra thực địa và tham vấn cán bộ BVTV.',
  },
]

export function defaultSettings(nowIso: string): AppSettings {
  return {
    thresholds: DEFAULT_THRESHOLDS.map((t) => ({ ...t })),
    notifications: {
      inApp: true,
      emailSimulated: true,
      smsSimulated: false,
      minAlertLevel: 'WATCH',
      dailyDigest: true,
      digestTime: '18:00',
    },
    schedule: {
      defaultCaptureTimes: ['07:00'],
      defaultFrequency: 'DAILY',
      trapReplacementDays: 10,
      syncReminderHours: 24,
    },
    updatedAt: nowIso,
  }
}

const ALL: Permission[] = [
  'farm:write',
  'farm:delete',
  'station:write',
  'station:sync',
  'maintenance:write',
  'detection:run',
  'detection:verify',
  'alert:manage',
  'alert:assign',
  'journal:write',
  'journal:delete',
  'report:export',
  'settings:thresholds',
  'settings:schedule',
  'users:manage',
  'demo:reset',
]

export const DEFAULT_ROLES: Role[] = [
  {
    id: 'role_admin',
    code: 'ADMIN',
    name: 'Quản trị viên',
    description: 'Toàn quyền cấu hình hệ thống, người dùng, vùng trồng và dữ liệu demo.',
    permissions: ALL,
  },
  {
    id: 'role_farmer',
    code: 'FARMER',
    name: 'Chủ vườn',
    description: 'Theo dõi vườn của mình, tiếp nhận cảnh báo, ghi nhật ký canh tác và xem báo cáo.',
    permissions: [
      'farm:write',
      'station:sync',
      'detection:run',
      'detection:verify',
      'alert:manage',
      'journal:write',
      'journal:delete',
      'report:export',
      'demo:reset',
    ],
  },
  {
    id: 'role_technician',
    code: 'TECHNICIAN',
    name: 'Cán bộ kỹ thuật',
    description: 'Vận hành trạm, xác minh kết quả AI, xử lý cảnh báo và cấu hình ngưỡng giám sát.',
    permissions: [
      'station:write',
      'station:sync',
      'maintenance:write',
      'detection:run',
      'detection:verify',
      'alert:manage',
      'alert:assign',
      'journal:write',
      'report:export',
      'settings:thresholds',
      'settings:schedule',
      'demo:reset',
    ],
  },
]

export { DEMO_ACCOUNTS } from '@/config/demoAccounts'
