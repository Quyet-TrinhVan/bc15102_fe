import type { GenerateReportPayload, ID, Report, ReportData } from '@/types'

/** Tệp tải về (Blob) kèm tên tệp lấy từ Content-Disposition. */
export interface DownloadedFile {
  blob: Blob
  fileName: string
  contentType: string
}

/** /reports */
export interface ReportService {
  list(): Promise<Report[]>
  generate(payload: GenerateReportPayload): Promise<ReportData>
  getData(id: ID): Promise<ReportData>
  /** Xem trước không lưu lịch sử */
  preview(payload: GenerateReportPayload): Promise<ReportData>
  remove(id: ID): Promise<void>
  /** RPT-06 — tải tệp CSV đã lưu lúc tạo báo cáo (request có Authorization, không dùng link trần) */
  /** RPT-06. Tên tệp: `filename*`/`filename` của Content-Disposition (BE-10A FIX-02), nếu không có thì `fallbackFileName`. */
  download(id: ID, fallbackFileName?: string): Promise<DownloadedFile>
}
