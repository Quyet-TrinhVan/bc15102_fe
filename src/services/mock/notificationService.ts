import type { NotificationService } from '../contracts'
import { currentUser, db, handle } from './core'

export const mockNotificationService: NotificationService = {
  list: () =>
    handle(() => {
      currentUser()
      return db.read().notifications.slice(0, 50)
    }, 200),
  markRead: (id) =>
    handle(() => {
      currentUser()
      db.write((d) => {
        const n = d.notifications.find((x) => x.id === id)
        if (n) n.read = true
      })
    }, 100),
  markAllRead: () =>
    handle(() => {
      currentUser()
      db.write((d) => d.notifications.forEach((n) => (n.read = true)))
    }, 150),

  unreadCount: () =>
    handle(() => {
      currentUser()
      return { unread: db.read().notifications.filter((n) => !n.read).length }
    }, 100),
}
