/**
 * Hạ tầng chung của Mock API: độ trễ mạng giả lập, xác thực token giả lập, kiểm tra quyền.
 * CHỈ DÀNH CHO DEMO — không phải cơ chế bảo mật cho môi trường production.
 */
import { env } from '@/config/env'
import { db, clone } from '@/mocks/storage/db'
import { ApiError, type Permission, type Role, type User } from '@/types'
import { tokenStorage } from '../tokenStorage'

export { db, clone }

export function delay(ms = env.mockLatencyMs) {
  const jitter = Math.round(ms * (0.6 + Math.random() * 0.8))
  return new Promise<void>((resolve) => setTimeout(resolve, jitter))
}

/** Bọc một handler mock: độ trễ mạng + chuẩn hóa lỗi + trả bản sao dữ liệu. */
export async function handle<T>(fn: () => T | Promise<T>, latency?: number): Promise<T> {
  await delay(latency)
  try {
    const result = await fn()
    return result === undefined ? result : clone(result)
  } catch (err) {
    if (err instanceof ApiError) throw err
    const message = err instanceof Error ? err.message : 'Lỗi không xác định'
    throw new ApiError('UNKNOWN', message, 500)
  }
}

export function encodeMockToken(userId: string, expiresAt: string) {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ sub: userId, exp: expiresAt }))))
  return `mock.${payload}.demo`
}

export function decodeMockToken(token: string): { sub: string; exp: string } | null {
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'mock') return null
  try {
    return JSON.parse(decodeURIComponent(escape(atob(parts[1] ?? '')))) as { sub: string; exp: string }
  } catch {
    return null
  }
}

/** Người dùng của phiên hiện tại (giải mã token giả lập). */
export function currentUser(): { user: User; role: Role } {
  const session = tokenStorage.get()
  const decoded = session ? decodeMockToken(session.accessToken) : null
  if (!decoded || new Date(decoded.exp).getTime() < Date.now()) {
    throw new ApiError('UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', 401)
  }
  const state = db.read()
  const user = state.users.find((u) => u.id === decoded.sub)
  if (!user || user.status !== 'ACTIVE') {
    throw new ApiError('UNAUTHORIZED', 'Tài khoản không còn hiệu lực.', 401)
  }
  const role = state.roles.find((r) => r.code === user.roleCode)
  if (!role) throw new ApiError('FORBIDDEN', 'Không xác định được vai trò người dùng.', 403)
  return { user, role }
}

export function requirePermission(permission: Permission) {
  const ctx = currentUser()
  if (!ctx.role.permissions.includes(permission)) {
    throw new ApiError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.', 403)
  }
  return ctx
}

export function notFound(entity: string): never {
  throw new ApiError('NOT_FOUND', `Không tìm thấy ${entity}.`, 404)
}

export function nowIso() {
  return new Date().toISOString()
}
