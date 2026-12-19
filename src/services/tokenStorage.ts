/**
 * Lưu phiên đăng nhập phía client.
 *  - "Ghi nhớ đăng nhập": LocalStorage (giữ sau khi đóng trình duyệt)
 *  - Không ghi nhớ: SessionStorage (mất khi đóng tab)
 * Dùng chung cho cả mock adapter và http adapter (gắn Bearer token).
 */
import type { AuthSession } from '@/types'

const KEY = 'agriguard.auth.session'

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch {
    return fallback
  }
}

export const tokenStorage = {
  get(): AuthSession | null {
    const raw = safe(() => window.localStorage.getItem(KEY) ?? window.sessionStorage.getItem(KEY), null)
    if (!raw) return null
    try {
      const s = JSON.parse(raw) as AuthSession
      if (!s?.accessToken || new Date(s.expiresAt).getTime() < Date.now()) {
        tokenStorage.clear()
        return null
      }
      return s
    } catch {
      tokenStorage.clear()
      return null
    }
  },
  set(session: AuthSession) {
    const raw = JSON.stringify(session)
    safe(() => {
      if (session.remember) {
        window.localStorage.setItem(KEY, raw)
        window.sessionStorage.removeItem(KEY)
      } else {
        window.sessionStorage.setItem(KEY, raw)
        window.localStorage.removeItem(KEY)
      }
    }, undefined)
  },
  clear() {
    safe(() => {
      window.localStorage.removeItem(KEY)
      window.sessionStorage.removeItem(KEY)
    }, undefined)
  },
  key: KEY,
}
