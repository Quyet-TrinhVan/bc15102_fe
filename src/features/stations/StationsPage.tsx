import { Cpu, Eye, LayoutGrid, MoreHorizontal, Pencil, Plus, Rows3, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { RiskBadge } from '@/components/common/Badges'
import { Can } from '@/components/common/Can'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { TrapThumb } from '@/components/common/DetectionCanvas'
import { PageHeader } from '@/components/common/PageHeader'
import { SearchInput } from '@/components/common/SearchInput'
import { SortableHead } from '@/components/common/SortableHead'
import { CardsSkeleton, EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Card } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DEVICE_STATUS_META, RISK_LEVELS, RISK_META } from '@/config/constants'
import { useFarms, useStations } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { useFarmScope } from '@/hooks/useDateRange'
import { useSort } from '@/hooks/useSort'
import { stationService } from '@/services'
import { usePermission } from '@/stores/authStore'
import type { DeviceStatus, RiskLevel, Station, StationSnapshot } from '@/types'
import { formatDateTime, formatRelative } from '@/utils/date'
import { BatteryLabel, CurrentCount, DeviceStatusBadge, SyncButton, SyncStatusBadge } from './components/StationBits'
import { StationFormDialog } from './components/StationFormDialog'

const ACCESSORS: Record<string, (s: StationSnapshot) => string | number> = {
  code: (s) => s.station.code,
  count: (s) => s.latestCount,
  risk: (s) => RISK_META[s.riskLevel].order,
  capture: (s) => s.station.lastCaptureAt ?? '',
  sync: (s) => s.station.lastSyncAt ?? '',
}

function RowActions({ s, onEdit, onDelete }: { s: Station; onEdit: () => void; onDelete: () => void }) {
  const navigate = useNavigate()
  const canWrite = usePermission('station:write')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Thao tác với ${s.code}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => navigate(`/stations/${s.id}`)}>
          <Eye /> Xem chi tiết
        </DropdownMenuItem>
        {canWrite && (
          <>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Chỉnh sửa
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 /> Gỡ trạm
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function StationsPage() {
  const globalFarm = useFarmScope()
  const [search, setSearch] = useState('')
  const [farmId, setFarmId] = useState<string>('ALL')
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | 'ALL'>('ALL')
  const [riskLevel, setRiskLevel] = useState<RiskLevel | 'ALL'>('ALL')
  const [view, setView] = useState<'table' | 'cards'>('table')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Station | undefined>()
  const [deleting, setDeleting] = useState<Station | undefined>()
  const farms = useFarms()
  const effectiveFarm = farmId !== 'ALL' ? farmId : globalFarm
  const q = useStations({ search, farmId: effectiveFarm, deviceStatus, riskLevel })
  const { sorted, sortKey, sortDir, toggle } = useSort(q.data, 'code', 'asc', ACCESSORS)
  const remove = useApiMutation((id: string) => stationService.remove(id), { success: 'Đã gỡ trạm', onSettled: () => setDeleting(undefined) })
  const filtered = search || farmId !== 'ALL' || deviceStatus !== 'ALL' || riskLevel !== 'ALL'

  return (
    <div>
      <PageHeader
        title="Trạm giám sát"
        description="Trạm bẫy dính thông minh chụp ảnh theo lịch và đồng bộ qua kết nối tầm ngắn. Thời gian chụp và thời gian đồng bộ được ghi nhận riêng."
        actions={
          <Can permission="station:write">
            <Button
              onClick={() => {
                setEditing(undefined)
                setFormOpen(true)
              }}
            >
              <Plus /> Thêm trạm
            </Button>
          </Can>
        }
      />
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm mã trạm, tên, lô…" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
          <Select value={farmId} onValueChange={setFarmId}>
            <SelectTrigger className="lg:w-44" aria-label="Lọc theo vườn">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tất cả vườn</SelectItem>
              {(farms.data ?? []).map((f) => (
                <SelectItem key={f.farm.id} value={f.farm.id}>
                  {f.farm.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={deviceStatus} onValueChange={(v) => setDeviceStatus(v as DeviceStatus | 'ALL')}>
            <SelectTrigger className="lg:w-44" aria-label="Lọc trạng thái thiết bị">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi trạng thái</SelectItem>
              {Object.entries(DEVICE_STATUS_META).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={riskLevel} onValueChange={(v) => setRiskLevel(v as RiskLevel | 'ALL')}>
            <SelectTrigger className="lg:w-44" aria-label="Lọc mức cảnh báo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi mức cảnh báo</SelectItem>
              {RISK_LEVELS.map((l) => (
                <SelectItem key={l} value={l}>
                  {RISK_META[l].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1 self-start rounded-lg bg-muted p-0.5 lg:ml-auto lg:self-auto" role="group" aria-label="Chế độ hiển thị">
          <Button size="sm" variant={view === 'table' ? 'outline' : 'ghost'} onClick={() => setView('table')} aria-pressed={view === 'table'}>
            <Rows3 /> Bảng
          </Button>
          <Button size="sm" variant={view === 'cards' ? 'outline' : 'ghost'} onClick={() => setView('cards')} aria-pressed={view === 'cards'}>
            <LayoutGrid /> Thẻ
          </Button>
        </div>
      </div>

      {q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : q.isLoading ? (
        view === 'table' ? (
          <Card>
            <TableSkeleton cols={7} />
          </Card>
        ) : (
          <CardsSkeleton />
        )
      ) : sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={Cpu}
            title={filtered ? 'Không có trạm phù hợp bộ lọc' : 'Chưa có trạm giám sát'}
            action={
              filtered ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setFarmId('ALL')
                    setDeviceStatus('ALL')
                    setRiskLevel('ALL')
                  }}
                >
                  Xóa bộ lọc
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : view === 'table' ? (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableHead label="Mã trạm" sortKey="code" current={sortKey} dir={sortDir} onSort={toggle} />
                <TableHead>Tên trạm / Vườn / Lô</TableHead>
                <TableHead>Thiết bị</TableHead>
                <TableHead>Đồng bộ</TableHead>
                <SortableHead label="Rầy mới nhất" sortKey="count" current={sortKey} dir={sortDir} onSort={toggle} className="text-right" />
                <SortableHead label="Mức cảnh báo" sortKey="risk" current={sortKey} dir={sortDir} onSort={toggle} />
                <SortableHead label="Chụp gần nhất" sortKey="capture" current={sortKey} dir={sortDir} onSort={toggle} />
                <SortableHead label="Đồng bộ gần nhất" sortKey="sync" current={sortKey} dir={sortDir} onSort={toggle} />
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((s) => (
                <TableRow key={s.station.id}>
                  <TableCell>
                    <Link to={`/stations/${s.station.id}`} className="font-semibold text-primary hover:underline">
                      {s.station.code}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{s.station.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.farm?.name} · {s.plot?.name}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <DeviceStatusBadge status={s.station.deviceStatus} />
                      <BatteryLabel percent={s.station.batteryPercent} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <SyncStatusBadge status={s.station.syncStatus} />
                  </TableCell>
                  <TableCell className="tabular text-right text-base font-semibold">
                    <CurrentCount count={s.latestCount} hasData={s.hasCurrentData} className={s.hasCurrentData === false ? 'text-xs font-normal text-muted-foreground' : undefined} />
                  </TableCell>
                  <TableCell>
                    <RiskBadge level={s.riskLevel} />
                  </TableCell>
                  <TableCell className="text-[13px] whitespace-nowrap">{s.station.lastCaptureAt ? formatDateTime(s.station.lastCaptureAt) : 'Chưa có dữ liệu'}</TableCell>
                  <TableCell className="text-[13px] whitespace-nowrap">
                    {s.station.lastSyncAt ? (
                      <>
                        {formatDateTime(s.station.lastSyncAt)}
                        <p className="text-xs text-muted-foreground">{formatRelative(s.station.lastSyncAt)}</p>
                      </>
                    ) : (
                      <span className="text-muted-foreground">Chưa đồng bộ</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <RowActions
                        s={s.station}
                        onEdit={() => {
                          setEditing(s.station)
                          setFormOpen(true)
                        }}
                        onDelete={() => setDeleting(s.station)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((s) => (
            <Card key={s.station.id} className="overflow-hidden">
              <Link to={`/stations/${s.station.id}`} className="relative block">
                <TrapThumb imageRef={s.latestImage?.imageRef} className="aspect-[16/9] rounded-none" />
                <span className="absolute top-3 left-3">
                  <RiskBadge level={s.riskLevel} />
                </span>
                <span className="tabular absolute right-3 bottom-3 rounded-md bg-black/65 px-2 py-1 text-sm font-semibold text-white">
                  <CurrentCount count={s.latestCount} hasData={s.hasCurrentData} suffix=" con/bẫy" />
                </span>
              </Link>
              <div className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/stations/${s.station.id}`} className="font-semibold hover:text-primary">
                      {s.station.code} · {s.station.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {s.farm?.name} · {s.plot?.name}
                    </p>
                  </div>
                  <RowActions
                    s={s.station}
                    onEdit={() => {
                      setEditing(s.station)
                      setFormOpen(true)
                    }}
                    onDelete={() => setDeleting(s.station)}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DeviceStatusBadge status={s.station.deviceStatus} />
                  <SyncStatusBadge status={s.station.syncStatus} />
                  <BatteryLabel percent={s.station.batteryPercent} />
                </div>
                <dl className="grid grid-cols-2 gap-2 border-t pt-3 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Chụp gần nhất</dt>
                    <dd className="font-medium">{s.station.lastCaptureAt ? formatDateTime(s.station.lastCaptureAt) : 'Chưa có dữ liệu'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Đồng bộ gần nhất</dt>
                    <dd className="font-medium">{s.station.lastSyncAt ? formatDateTime(s.station.lastSyncAt) : 'Chưa đồng bộ'}</dd>
                  </div>
                </dl>
                <SyncButton station={s.station} size="sm" />
              </div>
            </Card>
          ))}
        </div>
      )}

      <StationFormDialog open={formOpen} onOpenChange={setFormOpen} station={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title={`Gỡ trạm ${deleting?.code ?? ''}?`}
        description="Chỉ có thể gỡ trạm chưa có dữ liệu giám sát. Trạm đã có dữ liệu nên chuyển trạng thái sang Bảo trì hoặc Mất kết nối."
        destructive
        confirmLabel="Gỡ trạm"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </div>
  )
}
