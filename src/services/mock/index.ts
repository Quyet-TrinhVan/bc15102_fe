import type { ApiServices } from '../contracts'
import { mockAlertService } from './alertService'
import { mockAuthService } from './authService'
import { mockDetectionService } from './detectionService'
import { mockFarmService } from './farmService'
import { mockJournalService } from './journalService'
import { mockMonitoringService } from './monitoringService'
import { mockNotificationService } from './notificationService'
import { mockPlotService } from './plotService'
import { mockReportService } from './reportService'
import { mockSettingsService } from './settingsService'
import { mockStationService } from './stationService'
import { mockUserService } from './userService'

export const mockServices: ApiServices = {
  authService: mockAuthService,
  userService: mockUserService,
  farmService: mockFarmService,
  plotService: mockPlotService,
  stationService: mockStationService,
  detectionService: mockDetectionService,
  monitoringService: mockMonitoringService,
  alertService: mockAlertService,
  journalService: mockJournalService,
  reportService: mockReportService,
  settingsService: mockSettingsService,
  notificationService: mockNotificationService,
}
