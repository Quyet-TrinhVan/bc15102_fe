import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'

/**
 * Đăng xuất: gọi AUTH-03, xóa phiên cục bộ và TOÀN BỘ cache truy vấn
 * (không để dữ liệu/thông báo của tài khoản trước xuất hiện khi đổi tài khoản).
 */
export function useLogout() {
  const logout = useAuthStore((s) => s.logout)
  const qc = useQueryClient()
  const navigate = useNavigate()
  return async () => {
    const confirmed = await logout()
    qc.clear()
    navigate('/login', { replace: true })
    if (!confirmed) {
      toast.warning('Đã đăng xuất trên trình duyệt này. Chưa xác nhận được việc hủy phiên trên máy chủ (không kết nối được backend).')
    }
  }
}
