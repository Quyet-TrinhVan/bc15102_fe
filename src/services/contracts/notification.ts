import type { ID, Notification } from '@/types'

/** /notifications */
export interface NotificationService {
  list(): Promise<Notification[]>
  markRead(id: ID): Promise<void>
  markAllRead(): Promise<void>
  /** NTF-04 — số thông báo chưa đọc của tài khoản hiện tại */
  unreadCount(): Promise<{ unread: number }>
}
