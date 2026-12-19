import { Info } from 'lucide-react'
import { Outlet, useLocation } from 'react-router'
import { useEffect } from 'react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { env } from '@/config/env'
import { useUiStore } from '@/stores/uiStore'
import { cn } from '@/utils/cn'
import { Header } from './Header'
import { Sidebar, SidebarContent } from './Sidebar'

export function AppLayout() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const mobileOpen = useUiStore((s) => s.mobileNavOpen)
  const setMobileNav = useUiStore((s) => s.setMobileNav)
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="min-h-dvh bg-background">
      <Sidebar />
      <Sheet open={mobileOpen} onOpenChange={setMobileNav}>
        <SheetContent side="left" className="border-0 p-0">
          <SheetTitle className="sr-only">Menu điều hướng</SheetTitle>
          <SheetDescription className="sr-only">Các mục chức năng của AgriGuard AI</SheetDescription>
          <SidebarContent onNavigate={() => setMobileNav(false)} />
        </SheetContent>
      </Sheet>
      <div className={cn('flex min-h-dvh flex-col transition-[padding] duration-200 print:!pl-0', collapsed ? 'lg:pl-[72px]' : 'lg:pl-[248px]')}>
        <Header />
        {env.apiMode === 'mock' && (
          <div className="no-print flex items-center gap-2 border-b border-secondary/40 bg-secondary/12 px-4 py-1.5 text-xs text-[#6b5200] sm:px-6">
            <Info className="size-3.5 shrink-0" />
            <span>
              Phiên bản trình diễn — toàn bộ dữ liệu là <strong>dữ liệu demo</strong>, lưu trên trình duyệt (LocalStorage). Kết quả AI là
              mô phỏng.
            </span>
          </div>
        )}
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-6 sm:py-6 print:p-0">
          <Outlet />
        </main>
        <footer className="no-print border-t px-6 py-3 text-xs text-muted-foreground">
          © {new Date().getFullYear()} AgriGuard AI · Phiên bản {env.appVersion} · Chế độ API: {env.apiMode === 'mock' ? 'Mock (giả lập)' : 'HTTP'}
        </footer>
      </div>
    </div>
  )
}
