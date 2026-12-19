import type { AuthService } from '../contracts'
import { ApiError, type AuthSession } from '@/types'
import { maskEmail, normalizeText } from '@/utils/format'
import { uid } from '@/utils/random'
import { tokenStorage } from '../tokenStorage'
import { currentUser, db, encodeMockToken, handle, nowIso } from './core'

const REMEMBER_HOURS = 24 * 7
const SESSION_HOURS = 12

function buildSession(userId: string, remember: boolean): AuthSession {
  const s = db.read()
  const user = s.users.find((u) => u.id === userId)
  const role = s.roles.find((r) => r.code === user?.roleCode)
  if (!user || !role) throw new ApiError('UNAUTHORIZED', 'Tài khoản không hợp lệ.', 401)
  const expiresAt = new Date(Date.now() + (remember ? REMEMBER_HOURS : SESSION_HOURS) * 3_600_000).toISOString()
  return {
    accessToken: encodeMockToken(user.id, expiresAt),
    expiresAt,
    user,
    role,
    remember,
  }
}

export const mockAuthService: AuthService = {
  login: (payload) =>
    handle(() => {
      const s = db.read()
      const id = normalizeText(payload.identifier)
      const user = s.users.find((u) => normalizeText(u.email) === id || normalizeText(u.username) === id)
      const cred = user && s.credentials.find((c) => c.userId === user.id)
      if (!user || !cred || (cred.password !== '' && cred.password !== payload.password) || !payload.password) {
        throw new ApiError('UNAUTHORIZED', 'Tên đăng nhập hoặc mật khẩu không đúng.', 401)
      }
      if (user.status !== 'ACTIVE') throw new ApiError('FORBIDDEN', 'Tài khoản đã bị khóa. Liên hệ quản trị viên.', 403)
      db.write((d) => {
        const u = d.users.find((x) => x.id === user.id)
        if (u) u.lastLoginAt = nowIso()
      })
      const session = buildSession(user.id, payload.remember)
      tokenStorage.set(session)
      return session
    }, 700),

  logout: () =>
    handle(() => {
      tokenStorage.clear()
    }, 200),

  me: () =>
    handle(() => {
      const existing = tokenStorage.get()
      if (!existing) return null
      try {
        const { user, role } = currentUser()
        const session: AuthSession = { ...existing, user, role }
        tokenStorage.set(session)
        return session
      } catch {
        tokenStorage.clear()
        return null
      }
    }, 150),

  forgotPassword: (identifier) =>
    handle(() => {
      const s = db.read()
      const id = normalizeText(identifier)
      const user = s.users.find((u) => normalizeText(u.email) === id || normalizeText(u.username) === id)
      if (!user) throw new ApiError('NOT_FOUND', 'Không tìm thấy tài khoản với thông tin đã nhập.', 404)
      const code = Math.floor(100000 + Math.random() * 900000).toString()
      const requestId = uid('pwr')
      const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString()
      db.write((d) => {
        d.passwordResets = d.passwordResets.filter((r) => r.userId !== user.id)
        d.passwordResets.push({ id: requestId, userId: user.id, code, expiresAt, used: false })
      })
      return { requestId, maskedEmail: maskEmail(user.email), demoCode: code, expiresAt }
    }, 900),

  resetPassword: (payload) =>
    handle(() => {
      const s = db.read()
      const req = s.passwordResets.find((r) => r.id === payload.requestId)
      if (!req || req.used) throw new ApiError('VALIDATION', 'Yêu cầu đặt lại mật khẩu không hợp lệ.', 400)
      if (new Date(req.expiresAt).getTime() < Date.now())
        throw new ApiError('VALIDATION', 'Mã xác nhận đã hết hạn, vui lòng gửi lại yêu cầu.', 400)
      if (req.code !== payload.code.trim())
        throw new ApiError('VALIDATION', 'Mã xác nhận không đúng.', 400, { code: 'Mã xác nhận không đúng' })
      db.write((d) => {
        const c = d.credentials.find((x) => x.userId === req.userId)
        if (c) c.password = payload.newPassword
        const r = d.passwordResets.find((x) => x.id === req.id)
        if (r) r.used = true
      })
    }, 700),

  changePassword: (payload) =>
    handle(() => {
      const { user } = currentUser()
      const s = db.read()
      const cred = s.credentials.find((c) => c.userId === user.id)
      if (!cred || cred.password !== payload.currentPassword)
        throw new ApiError('VALIDATION', 'Mật khẩu hiện tại không đúng.', 400, { currentPassword: 'Mật khẩu hiện tại không đúng' })
      db.write((d) => {
        const c = d.credentials.find((x) => x.userId === user.id)
        if (c) c.password = payload.newPassword
      })
    }),

  updateProfile: (input) =>
    handle(() => {
      const { user } = currentUser()
      const updated = db.write((d) => {
        const u = d.users.find((x) => x.id === user.id)
        if (!u) throw new ApiError('NOT_FOUND', 'Không tìm thấy người dùng.', 404)
        Object.assign(u, input)
        return u
      })
      const session = tokenStorage.get()
      if (session) tokenStorage.set({ ...session, user: updated })
      return updated
    }),
}
