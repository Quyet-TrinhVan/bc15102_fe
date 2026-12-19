import { AlertTriangle } from 'lucide-react'
import { isRouteErrorResponse, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'

export function RouteError() {
  const err = useRouteError()
  const message = isRouteErrorResponse(err) ? `${err.status} ${err.statusText}` : err instanceof Error ? err.message : 'Lỗi không xác định'
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background p-6 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-red-50 text-danger">
        <AlertTriangle className="size-7" />
      </div>
      <h1 className="text-lg font-semibold">Đã có lỗi xảy ra</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{message}</p>
      <div className="mt-6 flex gap-2">
        <Button variant="outline" onClick={() => window.location.reload()}>
          Tải lại trang
        </Button>
        <Button onClick={() => window.location.assign('/dashboard')}>Về Tổng quan</Button>
      </div>
    </div>
  )
}
