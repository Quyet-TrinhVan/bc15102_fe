import { ChevronsLeft, ChevronsRight, LifeBuoy, LogOut } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { Logo } from '@/components/common/Illustrations'
import { Avatar } from '@/components/ui/misc'
import { Tooltip } from '@/components/ui/tooltip'
import { NAV_ITEMS } from '@/config/navigation'
import { ROLE_META } from '@/config/constants'
import { useAlertCounts } from '@/hooks/queries'
import { useLogout } from '@/hooks/useLogout'
import { useAuthStore } from '@/stores/authStore'
import { useUiStore } from '@/stores/uiStore'
import { cn } from '@/utils/cn'

export function SidebarContent({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const user = useAuthStore((s) => s.session?.user)
  const logout = useLogout()
  const counts = useAlertCounts()
  const openAlerts = counts.data?.open ?? 0

  const handleLogout = async () => {
    onNavigate?.()
    await logout()
  }

  const item = (to: string, label: string, Icon: React.ComponentType<{ className?: string }>, badge?: number) => {
    const link = (
      <NavLink
        to={to}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium text-sidebar-foreground/80 transition-colors hover:bg-white/8 hover:text-white',
            isActive && 'bg-white/12 text-white before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[3px] before:rounded-r before:bg-secondary',
            collapsed && 'justify-center px-0',
          )
        }
      >
        <Icon className="size-[18px] shrink-0" />
        {!collapsed && <span className="truncate">{label}</span>}
        {!!badge && (
          <span
            className={cn(
              'tabular rounded-full bg-danger px-1.5 text-[11px] leading-[18px] font-semibold text-white',
              collapsed ? 'absolute top-1 right-1.5 min-w-[18px] text-center' : 'ml-auto',
            )}
          >
            {badge}
          </span>
        )}
      </NavLink>
    )
    return collapsed ? (
      <Tooltip key={to} content={label} side="right">
        {link}
      </Tooltip>
    ) : (
      <div key={to}>{link}</div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className={cn('flex h-16 shrink-0 items-center border-b border-sidebar-border px-4', collapsed && 'justify-center px-2')}>
        <Link to="/dashboard" onClick={onNavigate} aria-label="AgriGuard AI — Tổng quan">
          <Logo light compact={collapsed} />
        </Link>
      </div>
      <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Điều hướng chính">
        {NAV_ITEMS.map((n) => item(n.to, n.label, n.icon, n.badge === 'alerts' ? openAlerts : undefined))}
      </nav>
      <div className="shrink-0 space-y-1 border-t border-sidebar-border px-3 py-3">
        {item('/support', 'Hỗ trợ', LifeBuoy)}
        {collapsed ? (
          <Tooltip content="Đăng xuất" side="right">
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-10 w-full items-center justify-center rounded-lg text-sidebar-foreground/80 hover:bg-white/8 hover:text-white"
              aria-label="Đăng xuất"
            >
              <LogOut className="size-[18px]" />
            </button>
          </Tooltip>
        ) : (
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium text-sidebar-foreground/80 hover:bg-white/8 hover:text-white"
          >
            <LogOut className="size-[18px]" /> Đăng xuất
          </button>
        )}
        {user && (
          <Link
            to="/profile"
            onClick={onNavigate}
            className={cn('mt-2 flex items-center gap-2.5 rounded-lg bg-white/6 p-2 hover:bg-white/10', collapsed && 'justify-center bg-transparent p-1')}
          >
            <Avatar name={user.fullName} color={user.avatarColor} className="size-8 ring-2 ring-white/20" />
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[13px] font-semibold text-white">{user.fullName}</p>
                <p className="truncate text-[11px] text-sidebar-foreground/65">{ROLE_META[user.roleCode].label}</p>
              </div>
            )}
          </Link>
        )}
      </div>
    </div>
  )
}

export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggle = useUiStore((s) => s.toggleSidebar)
  return (
    <aside
      className={cn(
        'no-print fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 lg:block',
        collapsed ? 'w-[72px]' : 'w-[248px]',
      )}
    >
      <SidebarContent collapsed={collapsed} />
      <button
        type="button"
        onClick={toggle}
        className="absolute top-5 -right-3 flex size-6 items-center justify-center rounded-full border bg-card text-muted-foreground shadow-sm hover:text-primary"
        aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
      >
        {collapsed ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
      </button>
    </aside>
  )
}
