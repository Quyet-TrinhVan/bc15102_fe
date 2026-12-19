import type {
  CaptureImage,
  ID,
  MaintenanceInput,
  MaintenanceRecord,
  StationConfigInput,
  StationConfiguration,
  StationFilter,
  StationInput,
  StationSnapshot,
  Station,
  SyncResult,
  TrapCloseInput,
  TrapReplaceInput,
  TrapSession,
  TrapSessionSummary,
} from '@/types'

/** /stations, /stations/{id}/configuration, /stations/{id}/sync, /stations/{id}/images ... */
export interface StationService {
  list(filter?: StationFilter): Promise<StationSnapshot[]>
  get(id: ID): Promise<StationSnapshot>
  create(input: StationInput): Promise<Station>
  update(id: ID, input: StationInput): Promise<Station>
  remove(id: ID): Promise<void>
  getConfiguration(id: ID): Promise<StationConfiguration>
  updateConfiguration(id: ID, input: StationConfigInput): Promise<StationConfiguration>
  /** Mô phỏng đồng bộ dữ liệu từ thiết bị (kết nối tầm ngắn → gateway) */
  sync(id: ID): Promise<SyncResult>
  listImages(id: ID): Promise<CaptureImage[]>
  listTrapSessions(id: ID): Promise<TrapSessionSummary[]>
  listMaintenance(id: ID): Promise<MaintenanceRecord[]>
  addMaintenance(input: MaintenanceInput): Promise<MaintenanceRecord>
  removeMaintenance(id: ID): Promise<void>
  /** TRAP-01 — thay tấm bẫy: đóng phiên ACTIVE và mở phiên mới */
  replaceTrap(stationId: ID, input?: TrapReplaceInput): Promise<TrapSession>
  /** TRAP-02 — kết thúc phiên bẫy, không mở phiên mới */
  closeTrapSession(sessionId: ID, input?: TrapCloseInput): Promise<TrapSession>
}
