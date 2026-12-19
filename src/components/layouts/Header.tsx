import { ChevronRight, LogOut, Menu, UserRound, LifeBuoy, Settings } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ROLE_META } from '@/config/constants'
import { EXTRA_CRUMBS, NAV_ITEMS } from '@/config/navigation'
import { useLogout } from '@/hooks/useLogout'
import { useAuthStore } from '@/stores/authStore'
import { useCrumbStore } from '@/stores/breadcrumbStore'
import { useUiStore } from '@/stores/uiStore'
import { FarmSelector, NotificationBell, RangeSelector } from './HeaderControls'

function Breadcrumb() {
  const { pathname } = useLocation()
  const labels = useCrumbStore((s) => s.labels)
  const segments = pathname.split('/').filter(Boolean)
  const root = NAV_ITEMS.find((n) => n.to === `/${segments[0] ?? ''}`)
  const crumbs: { to: string; label: string }[] = []
  if (root) crumbs.push({ to: root.to, label: root.label })
  else if (segments[0] && EXTRA_CRUMBS[segments[0]]) crumbs.push({ to: `/${segments[0]}`, label: EXTRA_CRUMBS[segments[0]] ?? '' })
  if (segments.length > 1) crumbs.push({ to: pathname, label: labels[pathname] ?? 'Chi tiết' })
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm md:flex">
      <Link to="/dashboard" className="text-muted-foreground hover:text-foreground">
        AgriGuard
      </Link>
      {crumbs.map((c, i) => (
        <span key={c.to} className="flex min-w-0 items-center gap-1.5">
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/70" />
          {i === crumbs.length - 1 ? (
            <span className="truncate font-medium text-foreground" aria-current="page">
              {c.label}
            </span>
          ) : (
            <Link to={c.to} className="truncate text-muted-foreground hover:text-foreground">
              {c.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  )
}

export function Header() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const session = useAuthStore((s) => s.session)
  const logout = useLogout()
  const setMobileNav = useUiStore((s) => s.setMobileNav)
  const nav = NAV_ITEMS.find((n) => pathname.startsWith(n.to))
  const showRange = !!nav?.showRange && pathname.split('/').filter(Boolean).length === 1
  const user = session?.user

  return (
    <header className="no-print sticky top-0 z-20 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileNav(true)} aria-label="Mở menu">
          <Menu className="size-5" />
        </Button>
        <Breadcrumb />
        <span className="truncate text-sm font-semibold md:hidden">{nav?.label ?? 'AgriGuard AI'}</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden items-center gap-2 xl:flex">
            <FarmSelector />
            {showRange && <RangeSelector className="w-[190px]" />}
          </div>
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
                aria-label="Tài khoản"
              >
                {user && <Avatar name={user.fullName} color={user.avatarColor} />}
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block max-w-[140px] truncate text-[13px] font-semibold">{user?.fullName}</span>
                  <span className="block text-[11px] text-muted-foreground">{user ? ROLE_META[user.roleCode].label : ''}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <p className="text-sm font-semibold text-foreground">{user?.fullName}</p>
                <p className="truncate text-xs">{user?.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => navigate('/profile')}>
                <UserRound /> Hồ sơ cá nhân
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/settings')}>
                <Settings /> Cài đặt
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/support')}>
                <LifeBuoy /> Hỗ trợ & kịch bản demo
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => void logout()}
              >
                <LogOut /> Đăng xuất
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="flex items-center gap-2 border-t px-4 py-2 sm:px-6 xl:hidden">
        <FarmSelector className="w-auto min-w-0 flex-1 sm:max-w-[260px] sm:flex-none" />
        {showRange && <RangeSelector className="min-w-0 flex-1 sm:max-w-[240px] sm:flex-none" />}
      </div>
    </header>
  )
}
