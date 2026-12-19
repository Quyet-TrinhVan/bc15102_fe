import { Bell, CalendarRange, Check, CheckCheck, MapPinned } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { RiskDot } from '@/components/common/Badges'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApiMutation } from '@/hooks/useApiMutation'
import { RANGE_PRESETS, rangeFromPreset } from '@/hooks/useDateRange'
import { useFarms, useNotifications, useRegions, useUnreadCount } from '@/hooks/queries'
import { notificationService } from '@/services'
import { useUiStore } from '@/stores/uiStore'
import { cn } from '@/utils/cn'
import { formatDate, formatRelative } from '@/utils/date'

export function FarmSelector({ className }: { className?: string }) {
  const farmId = useUiStore((s) => s.farmId)
  const setFarmId = useUiStore((s) => s.setFarmId)
  const regions = useRegions()
  const farms = useFarms()
  const value = farmId === 'ALL' || farms.data?.some((f) => f.farm.id === farmId) ? farmId : 'ALL'
  return (
    <Select value={value} onValueChange={setFarmId}>
      <SelectTrigger className={cn('h-9 w-[220px] bg-card', className)} aria-label="Chọn vùng trồng / vườn">
        <span className="flex min-w-0 items-center gap-2">
          <MapPinned className="size-4 shrink-0 text-primary" />
          <SelectValue placeholder="Chọn vùng trồng" />
        </span>
      </SelectTrigger>
      <SelectContent>
        {(regions.data ?? []).map((r) => (
          <SelectGroup key={r.id}>
            <SelectLabel>{r.name}</SelectLabel>
            <SelectItem value="ALL">Toàn vùng ({farms.data?.length ?? 0} vườn)</SelectItem>
            {(farms.data ?? [])
              .filter((f) => f.farm.regionId === r.id)
              .map((f) => (
                <SelectItem key={f.farm.id} value={f.farm.id}>
                  {f.farm.name}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
        {!regions.data && <SelectItem value="ALL">Toàn vùng</SelectItem>}
      </SelectContent>
    </Select>
  )
}

export function RangeSelector({ className }: { className?: string }) {
  const { rangePreset, customFrom, customTo, setRange } = useUiStore()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(customFrom)
  const [to, setTo] = useState(customTo)
  const current = rangeFromPreset(rangePreset, customFrom, customTo)
  const invalid = !from || !to || from > to
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className={cn('h-9 justify-start gap-2 font-normal', className)} aria-label="Chọn khoảng thời gian">
          <CalendarRange className="text-primary" />
          <span className="truncate">
            {rangePreset === 'custom'
              ? `${formatDate(current.from)} – ${formatDate(current.to)}`
              : RANGE_PRESETS.find((p) => p.value === rangePreset)?.label}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">Khoảng thời gian</p>
        <div className="grid grid-cols-2 gap-1.5">
          {RANGE_PRESETS.filter((p) => p.value !== 'custom').map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => {
                setRange(p.value)
                setOpen(false)
              }}
              className={cn(
                'flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-[13px] hover:bg-accent',
                rangePreset === p.value && 'border-primary bg-primary-soft text-primary',
              )}
            >
              {p.label}
              {rangePreset === p.value && <Check className="size-3.5" />}
            </button>
          ))}
        </div>
        <p className="mt-3 mb-2 text-xs font-medium text-muted-foreground">Tùy chọn</p>
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Từ ngày" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Đến ngày" />
        </div>
        {from && to && from > to && <p className="mt-1.5 text-xs text-destructive">Ngày bắt đầu phải trước ngày kết thúc.</p>}
        <Button
          size="sm"
          className="mt-3 w-full"
          disabled={invalid}
          onClick={() => {
            setRange('custom', from, to)
            setOpen(false)
          }}
        >
          Áp dụng
        </Button>
      </PopoverContent>
    </Popover>
  )
}

export function NotificationBell() {
  const q = useNotifications()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const count = useUnreadCount()
  const unread = count.data?.unread ?? q.data?.filter((n) => !n.read).length ?? 0
  const markAll = useApiMutation(() => notificationService.markAllRead(), { success: 'Đã đánh dấu tất cả là đã đọc' })
  const markOne = useApiMutation((id: string) => notificationService.markRead(id), { silentError: true })
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Thông báo${unread ? ` (${unread} chưa đọc)` : ''}`}>
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="tabular absolute top-1 right-1 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] leading-4 font-semibold text-white ring-2 ring-card">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(380px,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Thông báo</p>
            <p className="text-xs text-muted-foreground">{unread} chưa đọc</p>
          </div>
          <Button variant="ghost" size="sm" disabled={unread === 0 || markAll.isPending} onClick={() => markAll.mutate(undefined)}>
            <CheckCheck /> Đọc tất cả
          </Button>
        </div>
        <div className="scrollbar-thin max-h-[400px] overflow-y-auto">
          {q.isLoading && <p className="p-4 text-sm text-muted-foreground">Đang tải…</p>}
          {q.data?.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Không có thông báo.</p>}
          {q.data?.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.read) markOne.mutate(n.id)
                setOpen(false)
                if (n.link) navigate(n.link)
              }}
              className={cn('flex w-full gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-muted/60', !n.read && 'bg-primary-soft/40')}
            >
              <span className="mt-1.5">
                {n.level ? <RiskDot level={n.level} /> : <span className="block size-2.5 rounded-full bg-sky-500 ring-2 ring-white" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className={cn('text-[13px]', !n.read ? 'font-semibold' : 'font-medium')}>{n.title}</span>
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Chưa đọc" />}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{n.message}</span>
                <span className="mt-1 block text-[11px] text-muted-foreground/80">{formatRelative(n.createdAt)}</span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
