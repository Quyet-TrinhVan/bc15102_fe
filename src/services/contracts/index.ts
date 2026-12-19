export type * from './auth'
export type * from './user'
export type * from './farm'
export type * from './plot'
export type * from './station'
export type * from './detection'
export type * from './monitoring'
export type * from './alert'
export type * from './journal'
export type * from './report'
export type * from './settings'
export type * from './notification'

import type { AlertService } from './alert'
import type { AuthService } from './auth'
import type { DetectionService } from './detection'
import type { FarmService } from './farm'
import type { JournalService } from './journal'
import type { MonitoringService } from './monitoring'
import type { NotificationService } from './notification'
import type { PlotService } from './plot'
import type { ReportService } from './report'
import type { SettingsService } from './settings'
import type { StationService } from './station'
import type { UserService } from './user'

/** Tập hợp toàn bộ service — mock và http adapter đều phải triển khai đầy đủ. */
export interface ApiServices {
  authService: AuthService
  userService: UserService
  farmService: FarmService
  plotService: PlotService
  stationService: StationService
  detectionService: DetectionService
  monitoringService: MonitoringService
  alertService: AlertService
  journalService: JournalService
  reportService: ReportService
  settingsService: SettingsService
  notificationService: NotificationService
}
