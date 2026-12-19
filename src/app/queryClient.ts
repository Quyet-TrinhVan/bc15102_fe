import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'
import { ApiError } from '@/types'

function handleAuthError(err: unknown) {
  if (err instanceof ApiError && err.code === 'UNAUTHORIZED' && useAuthStore.getState().status === 'authenticated') {
    useAuthStore.getState().expire()
    toast.error('Phiên đăng nhập đã hết hạn hoặc không còn hợp lệ. Vui lòng đăng nhập lại.', { id: 'session-expired' })
  }
}

/** Chỉ thử lại GET khi lỗi tạm thời (mạng, hết thời gian, 5xx) — tối đa 1 lần. Không bao giờ thử lại 4xx. */
const TRANSIENT = new Set<ApiError['code']>(['NETWORK', 'TIMEOUT', 'UNAVAILABLE', 'SERVER'])

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleAuthError }),
  mutationCache: new MutationCache({ onError: handleAuthError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => err instanceof ApiError && TRANSIENT.has(err.code) && count < 1,
    },
    // Mutation có tác dụng phụ (nhận diện, xác nhận, chuyển trạng thái, báo cáo…) KHÔNG tự thử lại.
    mutations: { retry: false },
  },
})
