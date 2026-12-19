import { BatteryMedium, CloudOff, Loader2, RefreshCw } from 'lucide-react'
import { StatusBadge } from '@/components/common/Badges'
import { Button } from '@/components/ui/button'
import { DEVICE_STATUS_META, SYNC_STATUS_META } from '@/config/constants'
import { isMockMode } from '@/config/env'
import { useApiMutation } from '@/hooks/useApiMutation'
import { stationService } from '@/services'
import { usePermission } from '@/stores/authStore'
import type { DeviceStatus, Station, SyncStatus } from '@/types'
import { cn } from '@/utils/cn'

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  return <StatusBadge meta={DEVICE_STATUS_META[status]} />
}

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  return <StatusBadge meta={SYNC_STATUS_META[status]} />
}

/** Pin do thiết bị báo. null = chưa ghi nhận — KHÔNG hiển thị 0%. */
export function BatteryLabel({ percent }: { percent: number | null }) {
  if (percent == null) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="Thiết bị chưa báo mức pin">
        <BatteryMedium className="size-3.5" /> Pin: chưa có dữ liệu
      </span>
    )
  }
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs', percent < 30 ? 'text-danger' : 'text-muted-foreground')}>
      <BatteryMedium className="size-3.5" /> {percent}%
    </span>
  )
}

/**
 * Số rầy trên tấm bẫy hiện tại. hasCurrentData=false (phiên bẫy hiện tại chưa có quan sát) →
 * "Chưa có dữ liệu", phân biệt với quan sát có số đếm 0.
 */
export function CurrentCount({ count, hasData, suffix, className }: { count: number; hasData?: boolean; suffix?: string; className?: string }) {
  if (hasData === false) return <span className={cn('text-sm font-normal text-muted-foreground', className)}>Chưa có dữ liệu</span>
  return (
    <span className={className}>
      {count}
      {suffix}
    </span>
  )
}

/**
 * Nút "Đồng bộ dữ liệu" — CHỈ ở chế độ mock. Đồng bộ thiết bị vật lý (STA-08) là DEFERRED trong demo
 * (không có thiết bị/gateway thật), nên ở chế độ http nút không hiển thị.
 */
export function SyncButton({ station, size = 'default', variant = 'outline' }: { station: Station; size?: 'default' | 'sm'; variant?: 'outline' | 'default' }) {
  const allowed = usePermission('station:sync')
  const sync = useApiMutation(() => stationService.sync(station.id), { success: (r) => r.message })
  if (!allowed || !isMockMode) return null
  const offline = station.deviceStatus === 'OFFLINE' || station.deviceStatus === 'ERROR'
  return (
    <Button size={size} variant={variant} onClick={() => sync.mutate(undefined)} disabled={sync.isPending}>
      {sync.isPending ? <Loader2 className="animate-spin" /> : offline ? <CloudOff /> : <RefreshCw />}
      {sync.isPending ? 'Đang đồng bộ…' : 'Đồng bộ dữ liệu'}
    </Button>
  )
}
