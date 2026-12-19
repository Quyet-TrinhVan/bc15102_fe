import type { Alert, AttachmentUpload, AlertDetailBundle, AlertFilter, AlertStatusPayload, ID, RiskLevel } from '@/types'

export interface AlertRow extends Alert {
  stationCode: string
  stationName: string
  farmName: string
  plotName: string
  assigneeName?: string | null
}

export interface AlertCounts {
  total: number
  open: number
  byStatus: Record<Alert['status'], number>
  byLevel: Record<RiskLevel, number>
}

/** /alerts, /alerts/{id}/acknowledge, /alerts/{id}/assign, /alerts/{id}/status, /alerts/{id}/notes ... */
export interface AlertService {
  list(filter?: AlertFilter): Promise<AlertRow[]>
  counts(farmId?: ID): Promise<AlertCounts>
  get(id: ID): Promise<AlertDetailBundle>
  acknowledge(id: ID): Promise<Alert>
  assign(id: ID, userId: ID): Promise<Alert>
  updateStatus(id: ID, payload: AlertStatusPayload): Promise<Alert>
  addNote(id: ID, note: string): Promise<Alert>
  /** ALT-08 — multipart `file` (JPEG/PNG), tối đa 6 ảnh mỗi cảnh báo */
  addAttachment(id: ID, file: AttachmentUpload): Promise<Alert>
}
