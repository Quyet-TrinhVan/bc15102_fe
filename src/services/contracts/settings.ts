import type { AlertThreshold, AppSettings, MonitoringScheduleSettings, NotificationSettings } from '@/types'

export interface StorageInfo {
  bytes: number
  seededAt: string
  anchorDate: string
  counts: Record<string, number>
}

/** /settings */
export interface SettingsService {
  get(): Promise<AppSettings>
  updateThresholds(thresholds: AlertThreshold[]): Promise<AppSettings>
  updateNotifications(input: NotificationSettings): Promise<AppSettings>
  updateSchedule(input: MonitoringScheduleSettings): Promise<AppSettings>
  getStorageInfo(): Promise<StorageInfo>
  /** Chỉ có ở chế độ mock: khôi phục dữ liệu demo ban đầu */
  resetDemoData(): Promise<void>
}
