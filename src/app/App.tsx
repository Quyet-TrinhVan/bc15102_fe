import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { RouterProvider } from 'react-router'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { router } from '@/routes/router'
import { subscribeExternalChanges } from '@/services'
import { useAuthStore } from '@/stores/authStore'
import { queryClient } from './queryClient'

export function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap)

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])

  // Cô lập cache theo tài khoản: khi phiên kết thúc (đăng xuất, 401) hoặc đổi tài khoản,
  // xóa toàn bộ dữ liệu truy vấn của tài khoản trước (thông báo, trạng thái đã đọc…).
  useEffect(() => {
    let prevUserId = useAuthStore.getState().session?.user.id ?? null
    return useAuthStore.subscribe((state) => {
      const userId = state.session?.user.id ?? null
      if (userId !== prevUserId) {
        if (prevUserId !== null) queryClient.clear()
        prevUserId = userId
      }
    })
  }, [])

  useEffect(
    () =>
      subscribeExternalChanges(() => {
        void queryClient.invalidateQueries()
        void useAuthStore.getState().bootstrap()
      }),
    [],
  )

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={250}>
        <RouterProvider router={router} />
        <Toaster position="top-right" richColors closeButton toastOptions={{ style: { fontFamily: 'inherit' } }} />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
