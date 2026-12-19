/**
 * HTTP adapter — ánh xạ từng phương thức service sang REST endpoint của backend FastAPI (BE-09).
 * Endpoint ID theo bc15102_be/docs/api/API_SPECIFICATION.md; xem docs/FRONTEND_INTEGRATION_REPORT.md.
 *
 * 11 phương thức DEFERRED / REMOVED_FROM_DEMO (quên/đặt lại/đổi mật khẩu, sửa hồ sơ, CRUD người dùng,
 * sửa quyền vai trò, đồng bộ thiết bị, thông tin lưu trữ, khôi phục dữ liệu demo) KHÔNG gọi mạng:
 * chúng từ chối ngay với ApiError NOT_IMPLEMENTED — giao diện đã ẩn các thao tác này.
 */
import type { AlertCounts, AlertRow, ApiServices, DownloadedFile, MonitoringRow, SampleImage, StorageInfo } from '../contracts'
import type {
  Activity,
  Alert,
  AlertAttachment,
  AlertDetailBundle,
  AnalyzeImageResult,
  AppSettings,
  AuthSession,
  CaptureImage,
  DashboardMetrics,
  DetectionWithContext,
  Farm,
  FarmJournal,
  FarmSummary,
  ForgotPasswordResult,
  LatestDetectionItem,
  MaintenanceRecord,
  MonitoringStats,
  Notification,
  Plot,
  PlotComparisonItem,
  Region,
  Report,
  ReportData,
  Role,
  SaveDetectionResult,
  Station,
  StationConfiguration,
  StationSnapshot,
  SyncResult,
  TrapSession,
  TrapSessionSummary,
  TrendData,
  User,
} from '@/types'
import { ApiError } from '@/types'
import { env } from '@/config/env'
import { tokenStorage } from '../tokenStorage'
import { del, get, getBlob, patch, post, put } from './httpClient'

/** Từ chối tính năng không có trong bản demo — không gọi backend, không trả thành công giả. */
function deferred<T>(feature: string): Promise<T> {
  return Promise.reject(new ApiError('NOT_IMPLEMENTED', `${feature} không có trong bản demo.`, 501))
}

function toFormData(fields: Record<string, string | Blob | undefined>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === '') continue
    if (v instanceof File) fd.append(k, v, v.name)
    else fd.append(k, v)
  }
  return fd
}

export const httpServices: ApiServices = {
  authService: {
    async login(payload) {
      // AUTH-01: thông tin đăng nhập do người dùng nhập; không có mật khẩu nào trong mã nguồn frontend.
      const session = await post<AuthSession>('/auth/login', payload, { anonymous: true })
      tokenStorage.set({ ...session, remember: payload.remember })
      return session
    },
    async logout() {
      // AUTH-03: hủy phiên phía máy chủ; luôn xóa phiên cục bộ kể cả khi máy chủ không phản hồi.
      try {
        await post('/auth/logout', undefined, { timeoutMs: 8_000 })
      } finally {
        tokenStorage.clear()
      }
    },
    async me() {
      // AUTH-02: token tồn tại KHÔNG chứng minh đã đăng nhập — luôn xác minh với máy chủ.
      if (!tokenStorage.get()) return null
      try {
        const session = await get<Omit<AuthSession, 'accessToken'> & { accessToken?: string }>('/auth/me')
        const stored = tokenStorage.get()
        if (!stored) return null
        const merged: AuthSession = { ...session, accessToken: stored.accessToken, remember: stored.remember }
        tokenStorage.set(merged)
        return merged
      } catch (e) {
        if (e instanceof ApiError && e.code === 'UNAUTHORIZED') {
          tokenStorage.clear()
          return null
        }
        throw e
      }
    },
    forgotPassword: () => deferred<ForgotPasswordResult>('Quên mật khẩu'),
    resetPassword: () => deferred<void>('Đặt lại mật khẩu'),
    changePassword: () => deferred<void>('Đổi mật khẩu'),
    updateProfile: () => deferred<User>('Cập nhật hồ sơ'),
  },
  userService: {
    list: () => get<User[]>('/users'),
    get: (id) => get<User>(`/users/${id}`),
    create: () => deferred<User>('Thêm người dùng'),
    update: () => deferred<User>('Sửa người dùng'),
    remove: () => deferred<void>('Xóa người dùng'),
    listRoles: () => get<Role[]>('/roles'),
    updateRolePermissions: () => deferred<Role>('Sửa quyền vai trò'),
  },
  farmService: {
    listRegions: () => get<Region[]>('/regions'),
    list: (filter) => get<FarmSummary[]>('/farms', { search: filter?.search, status: filter?.status }),
    get: (id) => get<FarmSummary>(`/farms/${id}`),
    create: (input) => post<Farm>('/farms', input),
    update: (id, input) => put<Farm>(`/farms/${id}`, input),
    updateImage: (id, imageRef) => patch<Farm>(`/farms/${id}/image`, { imageRef }),
    remove: (id) => del(`/farms/${id}`),
  },
  plotService: {
    list: (farmId) => get<Plot[]>('/plots', { farmId }),
    get: (id) => get<Plot>(`/plots/${id}`),
    create: (input) => post<Plot>('/plots', input),
    update: (id, input) => put<Plot>(`/plots/${id}`, input),
    remove: (id) => del(`/plots/${id}`),
  },
  stationService: {
    list: (filter) =>
      get<StationSnapshot[]>('/stations', {
        search: filter?.search,
        farmId: filter?.farmId,
        plotId: filter?.plotId,
        deviceStatus: filter?.deviceStatus,
        riskLevel: filter?.riskLevel,
      }),
    get: (id) => get<StationSnapshot>(`/stations/${id}`),
    create: (input) => post<Station>('/stations', input),
    update: (id, input) => put<Station>(`/stations/${id}`, input),
    remove: (id) => del(`/stations/${id}`),
    getConfiguration: (id) => get<StationConfiguration>(`/stations/${id}/configuration`),
    updateConfiguration: (id, input) => put<StationConfiguration>(`/stations/${id}/configuration`, input),
    sync: () => deferred<SyncResult>('Đồng bộ thiết bị'),
    listImages: (id) => get<CaptureImage[]>(`/stations/${id}/images`, { limit: 200 }),
    listTrapSessions: (id) => get<TrapSessionSummary[]>(`/stations/${id}/trap-sessions`),
    listMaintenance: (id) => get<MaintenanceRecord[]>(`/stations/${id}/maintenance`),
    addMaintenance: (input) => post<MaintenanceRecord>(`/stations/${input.stationId}/maintenance`, input),
    removeMaintenance: (id) => del(`/maintenance/${id}`),
    replaceTrap: (stationId, input) => post<TrapSession>(`/stations/${stationId}/trap-sessions`, input ?? {}),
    closeTrapSession: (sessionId, input) => post<TrapSession>(`/trap-sessions/${sessionId}/close`, input ?? {}),
  },
  detectionService: {
    listSamples: () => get<SampleImage[]>('/detections/samples'),
    analyze: (payload, signal) =>
      post<AnalyzeImageResult>(
        '/detections/analyze',
        toFormData({
          stationId: payload.stationId,
          capturedAt: payload.capturedAt,
          file: payload.file,
          sampleId: payload.sampleId,
          source: payload.file ? 'UPLOAD' : 'SAMPLE',
        }),
        { signal, timeoutMs: env.inferenceTimeoutMs },
      ),
    save: (payload) => post<SaveDetectionResult>(`/detections/${payload.detectionId}/confirm`, payload),
    discard: (id) => del(`/detections/${id}`),
    list: (filter) =>
      get<LatestDetectionItem[]>('/detections', {
        farmId: filter?.farmId,
        plotId: filter?.plotId,
        stationId: filter?.stationId,
        trapSessionId: filter?.trapSessionId,
        verification: filter?.verification,
        from: filter?.from,
        to: filter?.to,
        limit: filter?.limit,
      }),
    get: (id) => get<DetectionWithContext>(`/detections/${id}`),
  },
  monitoringService: {
    getDashboardMetrics: (farmId) => get<DashboardMetrics>('/monitoring/summary', { farmId }),
    getTrend: (q) =>
      get<TrendData>('/monitoring/trend', {
        granularity: q.granularity,
        metric: q.metric,
        farmId: q.farmId,
        plotId: q.plotId,
        stationIds: q.stationIds ?? (q.stationId ? [q.stationId] : undefined),
        from: q.from,
        to: q.to,
      }),
    listRecords: (filter) => get<MonitoringRow[]>('/monitoring/records', { ...filter }),
    getStats: (filter) => get<MonitoringStats>('/monitoring/stats', { ...filter }),
    comparePlots: (filter) => get<PlotComparisonItem[]>('/monitoring/plots', { ...filter }),
    listActivities: (params) => get<Activity[]>('/activities', { farmId: params?.farmId, limit: params?.limit }),
  },
  alertService: {
    list: (filter) =>
      get<AlertRow[]>('/alerts', {
        search: filter?.search,
        farmId: filter?.farmId,
        stationId: filter?.stationId,
        level: filter?.level,
        status: filter?.status,
        assigneeId: filter?.assigneeId,
        from: filter?.from,
        to: filter?.to,
      }),
    counts: (farmId) => get<AlertCounts>('/alerts/counts', { farmId }),
    get: (id) => get<AlertDetailBundle>(`/alerts/${id}`),
    acknowledge: (id) => post<Alert>(`/alerts/${id}/acknowledge`),
    assign: (id, userId) => post<Alert>(`/alerts/${id}/assign`, { userId }),
    updateStatus: (id, payload) => post<Alert>(`/alerts/${id}/status`, payload),
    addNote: (id, note) => post<Alert>(`/alerts/${id}/notes`, { note }),
    addAttachment: (id, file) => post<Alert>(`/alerts/${id}/attachments`, toFormData({ file })),
  },
  journalService: {
    list: (filter) =>
      get<FarmJournal[]>('/journals', {
        search: filter?.search,
        farmId: filter?.farmId,
        plotId: filter?.plotId,
        stationId: filter?.stationId,
        type: filter?.type,
        alertId: filter?.alertId,
        from: filter?.from,
        to: filter?.to,
      }),
    get: (id) => get<FarmJournal>(`/journals/${id}`),
    // FD-22/FD-50: ảnh đính kèm quản lý riêng (JRN-06/07) — payload luôn gửi attachments: [].
    create: (input) => post<FarmJournal>('/journals', { ...input, attachments: [] }),
    update: (id, input) => put<FarmJournal>(`/journals/${id}`, { ...input, attachments: [] }),
    remove: (id) => del(`/journals/${id}`),
    addAttachment: (journalId, file) => post<AlertAttachment>(`/journals/${journalId}/attachments`, toFormData({ file })),
    removeAttachment: (journalId, attachmentId) => del(`/journals/${journalId}/attachments/${attachmentId}`),
  },
  reportService: {
    list: () => get<Report[]>('/reports'),
    generate: (payload) => post<ReportData>('/reports', payload),
    getData: (id) => get<ReportData>(`/reports/${id}`),
    preview: (payload) => post<ReportData>('/reports/preview', payload),
    remove: (id) => del(`/reports/${id}`),
    async download(id, fallbackFileName): Promise<DownloadedFile> {
      const res = await getBlob(`/reports/${id}/download`)
      return { blob: res.blob, contentType: res.contentType, fileName: res.fileName || fallbackFileName || `bao-cao-${id}.csv` }
    },
  },
  settingsService: {
    get: () => get<AppSettings>('/settings'),
    updateThresholds: (thresholds) => put<AppSettings>('/settings/thresholds', { thresholds }),
    updateNotifications: (input) => put<AppSettings>('/settings/notifications', input),
    updateSchedule: (input) => put<AppSettings>('/settings/schedule', input),
    getStorageInfo: () => deferred<StorageInfo>('Thông tin lưu trữ'),
    resetDemoData: () => deferred<void>('Khôi phục dữ liệu demo'),
  },
  notificationService: {
    list: () => get<Notification[]>('/notifications'),
    markRead: (id) => post(`/notifications/${id}/read`),
    markAllRead: () => post('/notifications/read-all'),
    unreadCount: () => get<{ unread: number }>('/notifications/unread-count'),
  },
}
