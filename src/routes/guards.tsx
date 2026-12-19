import { Loader2, RefreshCw, WifiOff } from 'lucide-react'
import type * as React from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { LogoMark } from '@/components/common/Illustrations'
import { Button } from '@/components/ui/button'
import { tokenStorage } from '@/services'
import { useAuthStore } from '@/stores/authStore'

export function FullScreenLoader({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background">
      <LogoMark className="size-11" />
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> {label}
      </p>
    </div>
  )
}

/** Có token nhưng không xác minh được với máy chủ: KHÔNG coi là đã đăng nhập, cho phép thử lại. */
function OfflineScreen() {
  const message = useAuthStore((s) => s.bootstrapError)
  const bootstrap = useAuthStore((s) => s.bootstrap)
  const expire = useAuthStore((s) => s.expire)
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <LogoMark className="size-11" />
      <div className="flex size-12 items-center justify-center rounded-full bg-orange-50 text-orange-600">
        <WifiOff className="size-6" />
      </div>
      <div className="max-w-md">
        <p className="text-base font-semibold">Không kết nối được máy chủ AgriGuard</p>
        <p className="mt-1 text-sm text-muted-foreground">{message ?? 'Không thể xác minh phiên đăng nhập.'} Dữ liệu chỉ hiển thị khi máy chủ phản hồi.</p>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => void bootstrap()}>
          <RefreshCw /> Thử lại
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            tokenStorage.clear()
            expire()
          }}
        >
          Về trang đăng nhập
        </Button>
      </div>
    </div>
  )
}

/** Chỉ cho phép truy cập khi máy chủ đã xác nhận phiên; nếu không chuyển về /login (giữ lại đường dẫn gốc). */
export function ProtectedRoute({ children }: { children?: React.ReactNode }) {
  const status = useAuthStore((s) => s.status)
  const location = useLocation()
  if (status === 'checking') return <FullScreenLoader label="Đang kiểm tra phiên đăng nhập…" />
  if (status === 'offline') return <OfflineScreen />
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return children ? <>{children}</> : <Outlet />
}

/** Trang công khai (đăng nhập, quên mật khẩu): nếu đã đăng nhập thì vào Dashboard. */
export function PublicOnlyRoute() {
  const status = useAuthStore((s) => s.status)
  if (status === 'checking') return <FullScreenLoader />
  if (status === 'offline') return <OfflineScreen />
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />
  return <Outlet />
}
