import { Compass } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Compass className="size-7" />
      </div>
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-1 text-xl font-semibold">Không tìm thấy trang</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">Đường dẫn không tồn tại hoặc dữ liệu đã bị xóa.</p>
      <Button asChild className="mt-6">
        <Link to="/dashboard">Về trang Tổng quan</Link>
      </Button>
    </div>
  )
}
