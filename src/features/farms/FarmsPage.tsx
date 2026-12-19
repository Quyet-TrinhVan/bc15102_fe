import { Eye, LayoutGrid, MapPinned, MoreHorizontal, Pencil, Plus, Rows3, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { RiskBadge, StatusBadge } from '@/components/common/Badges'
import { Can } from '@/components/common/Can'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FarmImage } from '@/components/common/Illustrations'
import { PageHeader } from '@/components/common/PageHeader'
import { SearchInput } from '@/components/common/SearchInput'
import { SortableHead } from '@/components/common/SortableHead'
import { CardsSkeleton, EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Card } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FARM_STATUS_META } from '@/config/constants'
import { useFarms, useRegions } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { useSort } from '@/hooks/useSort'
import { farmService } from '@/services'
import { usePermission } from '@/stores/authStore'
import type { Farm, FarmStatus, FarmSummary } from '@/types'
import { formatArea } from '@/utils/format'
import { FarmFormDialog } from './components/FarmFormDialog'

const SORT_ACCESSORS: Record<string, (f: FarmSummary) => string | number> = {
  code: (f) => f.farm.code,
  name: (f) => f.farm.name,
  area: (f) => f.farm.areaHa,
  stations: (f) => f.stationCount,
  count: (f) => f.latestTotalCount,
}

function FarmActions({ farm, onEdit, onDelete }: { farm: Farm; onEdit: () => void; onDelete: () => void }) {
  const navigate = useNavigate()
  const canWrite = usePermission('farm:write')
  const canDelete = usePermission('farm:delete')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Thao tác với ${farm.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => navigate(`/farms/${farm.id}`)}>
          <Eye /> Xem chi tiết
        </DropdownMenuItem>
        {canWrite && (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> Chỉnh sửa
          </DropdownMenuItem>
        )}
        {canDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 /> Xóa vườn
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function FarmsPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<FarmStatus | 'ALL'>('ALL')
  const [view, setView] = useState<'grid' | 'table'>('grid')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Farm | undefined>()
  const [deleting, setDeleting] = useState<Farm | undefined>()
  const regions = useRegions()
  const farms = useFarms({ search, status })
  const { sorted, sortKey, sortDir, toggle } = useSort(farms.data, 'code', 'asc', SORT_ACCESSORS)
  const remove = useApiMutation((id: string) => farmService.remove(id), {
    success: 'Đã xóa vườn',
    onSuccess: () => setDeleting(undefined),
    onError: () => setDeleting(undefined),
  })
  const region = regions.data?.[0]
  const totalArea = (farms.data ?? []).reduce((s, f) => s + f.farm.areaHa, 0)

  const openCreate = () => {
    setEditing(undefined)
    setFormOpen(true)
  }
  const openEdit = (f: Farm) => {
    setEditing(f)
    setFormOpen(true)
  }

  return (
    <div>
      <PageHeader
        title="Quản lý vùng trồng"
        description="Vùng trồng → Vườn sản xuất → Lô sản xuất → Trạm giám sát."
        actions={
          <Can permission="farm:write">
            <Button onClick={openCreate}>
              <Plus /> Thêm vườn
            </Button>
          </Can>
        }
      />

      {region && (
        <Card className="mb-5 flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <MapPinned className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Vùng trồng</p>
            <p className="font-semibold">
              {region.name} · {region.province}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-6 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Vườn</dt>
              <dd className="tabular font-semibold">{farms.data?.length ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Diện tích</dt>
              <dd className="tabular font-semibold">{formatArea(totalArea)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Trạm</dt>
              <dd className="tabular font-semibold">{(farms.data ?? []).reduce((s, f) => s + f.stationCount, 0)}</dd>
            </div>
          </dl>
        </Card>
      )}

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm theo tên, mã, địa chỉ, chủ vườn…" className="sm:w-80" />
        <Select value={status} onValueChange={(v) => setStatus(v as FarmStatus | 'ALL')}>
          <SelectTrigger className="sm:w-48" aria-label="Lọc trạng thái">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
            {Object.entries(FARM_STATUS_META).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1 rounded-lg bg-muted p-0.5 sm:ml-auto" role="group" aria-label="Chế độ hiển thị">
          <Button size="sm" variant={view === 'grid' ? 'outline' : 'ghost'} onClick={() => setView('grid')} aria-pressed={view === 'grid'}>
            <LayoutGrid /> Lưới
          </Button>
          <Button size="sm" variant={view === 'table' ? 'outline' : 'ghost'} onClick={() => setView('table')} aria-pressed={view === 'table'}>
            <Rows3 /> Bảng
          </Button>
        </div>
      </div>

      {farms.isError ? (
        <Card>
          <ErrorState error={farms.error} onRetry={() => farms.refetch()} />
        </Card>
      ) : farms.isLoading ? (
        view === 'grid' ? (
          <CardsSkeleton />
        ) : (
          <Card>
            <TableSkeleton />
          </Card>
        )
      ) : sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPinned}
            title={search || status !== 'ALL' ? 'Không tìm thấy vườn phù hợp' : 'Chưa có vườn sản xuất'}
            description={search || status !== 'ALL' ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Thêm vườn đầu tiên để bắt đầu giám sát.'}
            action={
              search || status !== 'ALL' ? (
                <Button variant="outline" onClick={() => { setSearch(''); setStatus('ALL') }}>
                  Xóa bộ lọc
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((f) => (
            <Card key={f.farm.id} className="group overflow-hidden transition hover:shadow-md">
              <Link to={`/farms/${f.farm.id}`} className="block">
                <div className="relative h-40 overflow-hidden">
                  <FarmImage imageRef={f.farm.imageRef} className="transition duration-300 group-hover:scale-[1.03]" />
                  <div className="absolute top-3 left-3">
                    <StatusBadge meta={FARM_STATUS_META[f.farm.status]} className="bg-white/95" />
                  </div>
                  <div className="absolute top-3 right-3">
                    <RiskBadge level={f.riskLevel} />
                  </div>
                </div>
              </Link>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/farms/${f.farm.id}`} className="block truncate font-semibold hover:text-primary">
                      {f.farm.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {f.farm.code} · {f.farm.address}
                    </p>
                  </div>
                  <FarmActions farm={f.farm} onEdit={() => openEdit(f.farm)} onDelete={() => setDeleting(f.farm)} />
                </div>
                <dl className="mt-4 grid grid-cols-4 gap-2 border-t pt-3 text-center">
                  {[
                    ['Diện tích', formatArea(f.farm.areaHa)],
                    ['Lô', f.plotCount],
                    ['Trạm', f.stationCount],
                    ['Cảnh báo mở', f.openAlerts],
                  ].map(([k, v]) => (
                    <div key={String(k)}>
                      <dt className="text-[11px] text-muted-foreground">{k}</dt>
                      <dd className="tabular text-sm font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableHead label="Mã vườn" sortKey="code" current={sortKey} dir={sortDir} onSort={toggle} />
                <SortableHead label="Tên vườn" sortKey="name" current={sortKey} dir={sortDir} onSort={toggle} />
                <TableHead>Chủ vườn</TableHead>
                <SortableHead label="Diện tích" sortKey="area" current={sortKey} dir={sortDir} onSort={toggle} className="text-right" />
                <TableHead className="text-right">Lô</TableHead>
                <SortableHead label="Trạm" sortKey="stations" current={sortKey} dir={sortDir} onSort={toggle} className="text-right" />
                <TableHead>Trạng thái</TableHead>
                <TableHead>Mức cảnh báo</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((f) => (
                <TableRow key={f.farm.id}>
                  <TableCell className="font-medium">{f.farm.code}</TableCell>
                  <TableCell>
                    <Link to={`/farms/${f.farm.id}`} className="font-medium hover:text-primary">
                      {f.farm.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{f.farm.address}</p>
                  </TableCell>
                  <TableCell>{f.farm.ownerName}</TableCell>
                  <TableCell className="tabular text-right">{formatArea(f.farm.areaHa)}</TableCell>
                  <TableCell className="tabular text-right">{f.plotCount}</TableCell>
                  <TableCell className="tabular text-right">{f.stationCount}</TableCell>
                  <TableCell>
                    <StatusBadge meta={FARM_STATUS_META[f.farm.status]} />
                  </TableCell>
                  <TableCell>
                    <RiskBadge level={f.riskLevel} />
                  </TableCell>
                  <TableCell>
                    <FarmActions farm={f.farm} onEdit={() => openEdit(f.farm)} onDelete={() => setDeleting(f.farm)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <FarmFormDialog open={formOpen} onOpenChange={setFormOpen} farm={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title={`Xóa vườn "${deleting?.name ?? ''}"?`}
        description="Thao tác này xóa vườn cùng các lô sản xuất và nhật ký liên quan. Vườn đang có trạm giám sát sẽ không thể xóa. Không thể hoàn tác."
        confirmLabel="Xóa vườn"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </div>
  )
}
