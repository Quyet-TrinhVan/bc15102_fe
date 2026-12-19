import type {
  AnalyzeImagePayload,
  AnalyzeImageResult,
  DetectionWithContext,
  ID,
  LatestDetectionItem,
  MonitoringFilter,
  SaveDetectionPayload,
  SaveDetectionResult,
} from '@/types'

/** DET-01 — ảnh mẫu thật trong MinIO. `key` là sampleId gửi cho DET-02. */
export interface SampleImage {
  key: string
  title: string
  description: string
  /** Ảnh mẫu không thuộc trạm nào (null) */
  stationId: ID | null
  imageRef: string
  fileName?: string
  width: number
  height: number
  sizeBytes?: number
  contentType?: string
  /** Không có "đáp án" cho ảnh mẫu thật (null) */
  expectedCount: number | null
}

/** /detections, /detections/analyze, /detections/{id}/confirm */
export interface DetectionService {
  listSamples(): Promise<SampleImage[]>
  /** DET-02 — multipart; inference YOLO thật ở chế độ http. Hủy request không hủy inference phía máy chủ. */
  analyze(payload: AnalyzeImagePayload, signal?: AbortSignal): Promise<AnalyzeImageResult>
  save(payload: SaveDetectionPayload): Promise<SaveDetectionResult>
  discard(detectionId: ID): Promise<void>
  list(filter?: MonitoringFilter & { limit?: number }): Promise<LatestDetectionItem[]>
  get(id: ID): Promise<DetectionWithContext>
}
