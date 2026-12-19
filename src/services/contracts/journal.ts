import type { AlertAttachment, AttachmentUpload, FarmJournal, ID, JournalFilter, JournalInput } from '@/types'

/** /journals */
export interface JournalService {
  list(filter?: JournalFilter): Promise<FarmJournal[]>
  get(id: ID): Promise<FarmJournal>
  /** Loại TRAP_REPLACEMENT sẽ đóng phiên bẫy hiện tại và tạo phiên bẫy mới */
  create(input: JournalInput): Promise<FarmJournal>
  update(id: ID, input: JournalInput): Promise<FarmJournal>
  remove(id: ID): Promise<void>
  /** JRN-06 — thêm một ảnh (multipart `file`), tối đa 6 ảnh mỗi nhật ký */
  addAttachment(journalId: ID, file: AttachmentUpload): Promise<AlertAttachment>
  /** JRN-07 — xóa một ảnh đính kèm */
  removeAttachment(journalId: ID, attachmentId: ID): Promise<void>
}
