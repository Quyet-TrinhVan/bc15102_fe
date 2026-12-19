import type { UserService } from '../contracts'
import { ApiError, type User } from '@/types'
import { normalizeText } from '@/utils/format'
import { uid } from '@/utils/random'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'

const COLORS = ['#1D633D', '#C2410C', '#0E7490', '#7C3AED', '#B45309', '#0F766E']

function assertUnique(email: string, username: string, exceptId?: string) {
  const s = db.read()
  if (s.users.some((u) => u.id !== exceptId && normalizeText(u.email) === normalizeText(email)))
    throw new ApiError('CONFLICT', 'Email đã được sử dụng.', 409, { email: 'Email đã được sử dụng' })
  if (s.users.some((u) => u.id !== exceptId && normalizeText(u.username) === normalizeText(username)))
    throw new ApiError('CONFLICT', 'Tên đăng nhập đã tồn tại.', 409, { username: 'Tên đăng nhập đã tồn tại' })
}

export const mockUserService: UserService = {
  list: () =>
    handle(() => {
      currentUser()
      return [...db.read().users].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    }),

  get: (id) =>
    handle(() => {
      currentUser()
      return db.read().users.find((u) => u.id === id) ?? notFound('người dùng')
    }),

  create: (input) =>
    handle(() => {
      requirePermission('users:manage')
      assertUnique(input.email, input.username)
      if (!input.password) throw new ApiError('VALIDATION', 'Vui lòng nhập mật khẩu.', 400)
      return db.write((d) => {
        const user: User = {
          id: uid('usr'),
          email: input.email.trim(),
          username: input.username.trim(),
          fullName: input.fullName.trim(),
          phone: input.phone,
          roleCode: input.roleCode,
          organization: input.organization,
          title: input.title,
          status: input.status,
          avatarColor: COLORS[d.users.length % COLORS.length] ?? '#1D633D',
          farmIds: d.farms.map((f) => f.id),
          createdAt: nowIso(),
        }
        d.users.push(user)
        d.credentials.push({ userId: user.id, password: input.password ?? '' })
        return user
      })
    }),

  update: (id, input) =>
    handle(() => {
      const { user: me } = requirePermission('users:manage')
      assertUnique(input.email, input.username, id)
      if (id === me.id && (input.status !== 'ACTIVE' || input.roleCode !== me.roleCode))
        throw new ApiError('VALIDATION', 'Không thể tự khóa hoặc đổi vai trò tài khoản đang đăng nhập.', 400)
      return db.write((d) => {
        const u = d.users.find((x) => x.id === id) ?? notFound('người dùng')
        Object.assign(u, {
          email: input.email.trim(),
          username: input.username.trim(),
          fullName: input.fullName.trim(),
          phone: input.phone,
          roleCode: input.roleCode,
          organization: input.organization,
          title: input.title,
          status: input.status,
        })
        if (input.password) {
          const c = d.credentials.find((x) => x.userId === id)
          if (c) c.password = input.password
        }
        return u
      })
    }),

  remove: (id) =>
    handle(() => {
      const { user: me } = requirePermission('users:manage')
      if (id === me.id) throw new ApiError('VALIDATION', 'Không thể xóa tài khoản đang đăng nhập.', 400)
      db.write((d) => {
        if (!d.users.some((u) => u.id === id)) notFound('người dùng')
        d.users = d.users.filter((u) => u.id !== id)
        d.credentials = d.credentials.filter((c) => c.userId !== id)
        d.alerts.forEach((a) => {
          if (a.assigneeId === id) a.assigneeId = undefined
        })
      })
    }),

  listRoles: () =>
    handle(() => {
      currentUser()
      return db.read().roles
    }),

  updateRolePermissions: (code, permissions) =>
    handle(() => {
      requirePermission('users:manage')
      if (code === 'ADMIN' && !permissions.includes('users:manage'))
        throw new ApiError('VALIDATION', 'Vai trò Quản trị viên phải giữ quyền quản lý người dùng.', 400)
      return db.write((d) => {
        const role = d.roles.find((r) => r.code === code) ?? notFound('vai trò')
        role.permissions = [...new Set(permissions)]
        return role
      })
    }),
}
