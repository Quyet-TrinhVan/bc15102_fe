import type { RoleCode } from '@/types'

/**
 * Tài khoản demo hiển thị trên trang đăng nhập — CHỈ tên đăng nhập và vai trò.
 * Mật khẩu KHÔNG nằm trong mã nguồn hay biến VITE_*: Project Owner cung cấp riêng
 * (cấu hình trong .env của backend — DEMO_*_PASSWORD).
 */
export const DEMO_ACCOUNTS: { role: RoleCode; email: string }[] = [
  { role: 'ADMIN', email: 'admin@agriguard.demo' },
  { role: 'FARMER', email: 'farmer@agriguard.demo' },
  { role: 'TECHNICIAN', email: 'technician@agriguard.demo' },
]
