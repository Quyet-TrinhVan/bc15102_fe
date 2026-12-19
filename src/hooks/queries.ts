/**
 * TanStack Query hooks — lớp kết nối giữa UI và tầng service.
 * Component KHÔNG gọi trực tiếp mock data; mọi dữ liệu đi qua các hook này.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  alertService,
  detectionService,
  farmService,
  journalService,
  monitoringService,
  notificationService,
  plotService,
  reportService,
  settingsService,
  stationService,
  userService,
  type TrendQuery,
} from '@/services'
import type { AlertFilter, FarmFilter, ID, JournalFilter, MonitoringFilter, ReportParams, StationFilter } from '@/types'

export const qk = {
  regions: ['regions'] as const,
  farms: (f?: FarmFilter) => ['farms', f ?? {}] as const,
  farm: (id: ID) => ['farm', id] as const,
  plots: (farmId?: ID) => ['plots', farmId ?? 'all'] as const,
  stations: (f?: StationFilter) => ['stations', f ?? {}] as const,
  station: (id: ID) => ['station', id] as const,
  stationConfig: (id: ID) => ['station', id, 'config'] as const,
  stationImages: (id: ID) => ['station', id, 'images'] as const,
  stationSessions: (id: ID) => ['station', id, 'sessions'] as const,
  stationMaintenance: (id: ID) => ['station', id, 'maintenance'] as const,
  metrics: (farmId?: ID) => ['metrics', farmId ?? 'all'] as const,
  trend: (q: TrendQuery) => ['trend', q] as const,
  records: (f?: MonitoringFilter) => ['records', f ?? {}] as const,
  monitoringStats: (f?: MonitoringFilter) => ['monitoring-stats', f ?? {}] as const,
  plotCompare: (f?: MonitoringFilter) => ['plot-compare', f ?? {}] as const,
  activities: (farmId?: ID, limit?: number) => ['activities', farmId ?? 'all', limit ?? 50] as const,
  detections: (f?: MonitoringFilter & { limit?: number }) => ['detections', f ?? {}] as const,
  detection: (id: ID) => ['detection', id] as const,
  samples: ['detection-samples'] as const,
  alerts: (f?: AlertFilter) => ['alerts', f ?? {}] as const,
  alertCounts: (farmId?: ID) => ['alert-counts', farmId ?? 'all'] as const,
  alert: (id: ID) => ['alert', id] as const,
  journals: (f?: JournalFilter) => ['journals', f ?? {}] as const,
  reports: ['reports'] as const,
  reportData: (id: ID) => ['report', id] as const,
  reportPreview: (p: ReportParams) => ['report-preview', p] as const,
  settings: ['settings'] as const,
  storage: ['storage-info'] as const,
  users: ['users'] as const,
  roles: ['roles'] as const,
  notifications: ['notifications'] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
}

export const useRegions = () => useQuery({ queryKey: qk.regions, queryFn: () => farmService.listRegions() })
export const useFarms = (f?: FarmFilter) =>
  useQuery({ queryKey: qk.farms(f), queryFn: () => farmService.list(f), placeholderData: keepPreviousData })
export const useFarm = (id?: ID) =>
  useQuery({ queryKey: qk.farm(id ?? ''), queryFn: () => farmService.get(id ?? ''), enabled: !!id })
export const usePlots = (farmId?: ID) => useQuery({ queryKey: qk.plots(farmId), queryFn: () => plotService.list(farmId) })

export const useStations = (f?: StationFilter) =>
  useQuery({ queryKey: qk.stations(f), queryFn: () => stationService.list(f), placeholderData: keepPreviousData })
export const useStation = (id?: ID) =>
  useQuery({ queryKey: qk.station(id ?? ''), queryFn: () => stationService.get(id ?? ''), enabled: !!id })
export const useStationConfig = (id?: ID) =>
  useQuery({ queryKey: qk.stationConfig(id ?? ''), queryFn: () => stationService.getConfiguration(id ?? ''), enabled: !!id })
export const useStationImages = (id?: ID) =>
  useQuery({ queryKey: qk.stationImages(id ?? ''), queryFn: () => stationService.listImages(id ?? ''), enabled: !!id })
export const useStationSessions = (id?: ID) =>
  useQuery({ queryKey: qk.stationSessions(id ?? ''), queryFn: () => stationService.listTrapSessions(id ?? ''), enabled: !!id })
export const useStationMaintenance = (id?: ID) =>
  useQuery({ queryKey: qk.stationMaintenance(id ?? ''), queryFn: () => stationService.listMaintenance(id ?? ''), enabled: !!id })

export const useDashboardMetrics = (farmId?: ID) =>
  useQuery({ queryKey: qk.metrics(farmId), queryFn: () => monitoringService.getDashboardMetrics(farmId) })
export const useTrend = (q: TrendQuery) =>
  useQuery({ queryKey: qk.trend(q), queryFn: () => monitoringService.getTrend(q), placeholderData: keepPreviousData })
export const useRecords = (f?: MonitoringFilter) =>
  useQuery({ queryKey: qk.records(f), queryFn: () => monitoringService.listRecords(f), placeholderData: keepPreviousData })
export const useMonitoringStats = (f?: MonitoringFilter) =>
  useQuery({ queryKey: qk.monitoringStats(f), queryFn: () => monitoringService.getStats(f), placeholderData: keepPreviousData })
export const usePlotComparison = (f?: MonitoringFilter) =>
  useQuery({ queryKey: qk.plotCompare(f), queryFn: () => monitoringService.comparePlots(f), placeholderData: keepPreviousData })
export const useActivities = (farmId?: ID, limit?: number) =>
  useQuery({ queryKey: qk.activities(farmId, limit), queryFn: () => monitoringService.listActivities({ farmId, limit }) })

export const useDetections = (f?: MonitoringFilter & { limit?: number }) =>
  useQuery({ queryKey: qk.detections(f), queryFn: () => detectionService.list(f), placeholderData: keepPreviousData })
export const useDetection = (id?: ID) =>
  useQuery({ queryKey: qk.detection(id ?? ''), queryFn: () => detectionService.get(id ?? ''), enabled: !!id })
export const useSampleImages = () => useQuery({ queryKey: qk.samples, queryFn: () => detectionService.listSamples() })

export const useAlerts = (f?: AlertFilter) =>
  useQuery({ queryKey: qk.alerts(f), queryFn: () => alertService.list(f), placeholderData: keepPreviousData })
export const useAlertCounts = (farmId?: ID) =>
  useQuery({ queryKey: qk.alertCounts(farmId), queryFn: () => alertService.counts(farmId) })
export const useAlert = (id?: ID) =>
  useQuery({ queryKey: qk.alert(id ?? ''), queryFn: () => alertService.get(id ?? ''), enabled: !!id })

export const useJournals = (f?: JournalFilter) =>
  useQuery({ queryKey: qk.journals(f), queryFn: () => journalService.list(f), placeholderData: keepPreviousData })

export const useReports = () => useQuery({ queryKey: qk.reports, queryFn: () => reportService.list() })
export const useReportData = (id?: ID) =>
  useQuery({ queryKey: qk.reportData(id ?? ''), queryFn: () => reportService.getData(id ?? ''), enabled: !!id })

export const useSettings = () => useQuery({ queryKey: qk.settings, queryFn: () => settingsService.get() })
export const useStorageInfo = () => useQuery({ queryKey: qk.storage, queryFn: () => settingsService.getStorageInfo() })
export const useUsers = () => useQuery({ queryKey: qk.users, queryFn: () => userService.list() })
export const useRoles = () => useQuery({ queryKey: qk.roles, queryFn: () => userService.listRoles() })
export const useNotifications = () =>
  useQuery({ queryKey: qk.notifications, queryFn: () => notificationService.list(), refetchInterval: 60_000 })
/** Số chưa đọc do máy chủ đếm (danh sách có thể bị giới hạn số mục). */
export const useUnreadCount = () =>
  useQuery({ queryKey: qk.unreadCount, queryFn: () => notificationService.unreadCount(), refetchInterval: 60_000 })
