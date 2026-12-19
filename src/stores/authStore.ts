import { toast } from 'sonner'
import { create } from 'zustand'
import { authService, onUnauthorized, tokenStorage } from '@/services'
import type { AuthSession, LoginPayload, Permission, User } from '@/types'
import { ApiError } from '@/types'

/**
 * checking       — đang xác minh token với máy chủ (/auth/me)
 * authenticated  — máy chủ đã xác nhận phiên; user + quyền lấy từ máy chủ
 * unauthenticated— chưa đăng nhập / phiên không hợp lệ
 * offline        — có token nhưng KHÔNG xác minh được vì không kết nối được máy chủ
 */
type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'offline'

interface AuthState {
  status: AuthStatus
  session: AuthSession | null
  bootstrapError: string | null
  bootstrap: () => Promise<void>
  login: (payload: LoginPayload) => Promise<AuthSession>
  /** Đăng xuất: hủy phiên phía máy chủ; luôn xóa phiên cục bộ. Trả false nếu máy chủ chưa xác nhận. */
  logout: () => Promise<boolean>
  /** Gọi khi API báo phiên hết hạn (401) */
  expire: () => void
  setUser: (user: User) => void
  refresh: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  // Token tồn tại KHÔNG chứng minh đã đăng nhập: luôn bắt đầu bằng "checking" và hỏi máy chủ.
  status: tokenStorage.get() ? 'checking' : 'unauthenticated',
  session: null,
  bootstrapError: null,

  async bootstrap() {
    if (!tokenStorage.get()) {
      set({ status: 'unauthenticated', session: null, bootstrapError: null })
      return
    }
    set({ status: 'checking', bootstrapError: null })
    try {
      const session = await authService.me()
      set(session ? { status: 'authenticated', session } : { status: 'unauthenticated', session: null })
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'NETWORK' || e.code === 'TIMEOUT' || e.code === 'UNAVAILABLE' || e.code === 'SERVER')) {
        set({ status: 'offline', session: null, bootstrapError: e.message })
        return
      }
      tokenStorage.clear()
      set({ status: 'unauthenticated', session: null })
    }
  },

  async login(payload) {
    const session = await authService.login(payload)
    set({ status: 'authenticated', session, bootstrapError: null })
    return session
  },

  async logout() {
    let confirmed = true
    try {
      await authService.logout()
    } catch {
      confirmed = false
    } finally {
      tokenStorage.clear()
      set({ status: 'unauthenticated', session: null, bootstrapError: null })
    }
    return confirmed
  },

  expire() {
    tokenStorage.clear()
    set({ status: 'unauthenticated', session: null })
  },

  setUser(user) {
    const s = get().session
    if (s) set({ session: { ...s, user } })
  },

  async refresh() {
    const session = await authService.me()
    if (session) set({ session, status: 'authenticated' })
    else get().expire()
  },
}))

// 401 từ một request có token (phiên hết hạn / đã đăng xuất / backend khởi động lại):
// xóa phiên và để route guard chuyển về /login. Không tự refresh token (không có refresh token).
onUnauthorized(() => {
  if (useAuthStore.getState().status !== 'authenticated') return
  useAuthStore.getState().expire()
  toast.error('Phiên đăng nhập đã hết hạn hoặc không còn hợp lệ. Vui lòng đăng nhập lại.', { id: 'session-expired' })
})

/** Quyền lấy từ máy chủ (role.permissions trong /auth/me). Chỉ hỗ trợ UX — máy chủ vẫn kiểm tra quyền. */
export function hasPermission(session: AuthSession | null, permission: Permission) {
  return !!session?.role.permissions.includes(permission)
}

export function usePermission(permission: Permission) {
  return useAuthStore((s) => hasPermission(s.session, permission))
}

export function useAnyPermission(permissions: Permission[]) {
  return useAuthStore((s) => permissions.some((p) => hasPermission(s.session, p)))
}

export function useCurrentUser() {
  return useAuthStore((s) => s.session?.user ?? null)
}

export function useRole() {
  return useAuthStore((s) => s.session?.role ?? null)
}
