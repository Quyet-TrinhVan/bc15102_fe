import { DB_STORAGE_KEY, db } from '@/mocks/storage/db'

/** Đồng bộ dữ liệu demo giữa nhiều tab trình duyệt (sự kiện storage). */
export function subscribeExternalChanges(onChange: () => void) {
  const handler = (e: StorageEvent) => {
    if (e.key === DB_STORAGE_KEY) {
      db.reloadFromStorage()
      onChange()
    }
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}
