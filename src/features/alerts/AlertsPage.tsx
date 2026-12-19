import { BellRing, CheckCircle2, ChevronRight, CircleDot, Loader } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { RiskBadge, StatusBadge } from '@/components/common/Badges'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { SearchInput } from '@/components/common/SearchInput'
import { SortableHead } from '@/components/common/SortableHead'
import { StatCard } from '@/components/common/StatCard'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Card } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ALERT_FLOW, ALERT_STATUS_META, RISK_LEVELS, RISK_META } from '@/config/constants'
import { useAlertCounts, useAlerts, useStations } from '@/hooks/queries'
import { useDateRange, useFarmScope } from '@/hooks/useDateRange'
import { usePagination } from '@/hooks/usePagination'
import { useSort } from '@/hooks/useSort'
import type { AlertRow } from '@/services'
import type { AlertStatus, RiskLevel } from '@/types'
import { formatDateTime, formatRelative } from '@/utils/date'

type StatusFilter = AlertStatus | 'ALL' | 'OPEN'

export default function AlertsPage() {
  const range = useDateRange()
  const farmId = useFarmScope()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? 'ALL') as StatusFilter
  const [search, setSearch] = useState('')
  const [level, setLevel] = useState<RiskLevel | 'ALL'>('ALL')
  const [stationId, setStationId] = useState('ALL')
  const stations = useStations({ farmId })
  const counts = useAlertCounts(farmId)

  const filter = {
    from: range.from,
    to: range.to,
    farmId,
    search: search.trim() || undefined,
    level,
    status,
    stationId: stationId === 'ALL' ? undefined : stationId,
  }
  const q = useAlerts(filter)

  // Thứ tự ưu tiên mặc định do dịch vụ trả về (chưa xử lý → mức cao → mới nhất)
  const accessors = useMemo(() => {
    const order = new Map((q.data ?? []).map((a, i) => [a.id, i]))
    return {
      priority: (a: AlertRow) => -(order.get(a.id) ?? 0),
      level: (a: AlertRow) => RISK_META[a.level].order,
      createdAt: (a: AlertRow) => a.createdAt,
      pestCount: (a: AlertRow) => a.pestCount,
      status: (a: AlertRow) => ALERT_FLOW.indexOf(a.status),
    }
  }, [q.data])
  const { sorted, sortKey, sortDir, toggle } = useSort(q.data, 'priority', 'desc', accessors)
  const pg = usePagination(sorted, 10, JSON.stringify(filter))

  const setStatus = (v: string) => {
    const next = new URLSearchParams(params)
    if (v === 'ALL') next.delete('status')
    else next.set('status', v)
    setParams(next, { replace: true })
  }

  const c = counts.data
  return (
    <div className="space-y-5">
      <PageHeader
        title="Cảnh báo dịch hại"
        description="Cảnh báo phát sinh tự động khi số rầy trên bẫy vượt ngưỡng cấu hình. Quy trình xử lý: Mới → Đã tiếp nhận → Đang xử lý → Đã xử lý."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Cảnh báo mới" value={c?.byStatus.NEW ?? '—'} hint="Chưa có người tiếp nhận" icon={BellRing} tone="danger" loading={counts.isLoading} to="/alerts?status=NEW" />
        <StatCard label="Đã tiếp nhận" value={c?.byStatus.ACKNOWLEDGED ?? '—'} icon={CircleDot} tone="info" loading={counts.isLoading} to="/alerts?status=ACKNOWLEDGED" />
        <StatCard label="Đang xử lý" value={c?.byStatus.IN_PROGRESS ?? '—'} icon={Loader} tone="warning" loading={counts.isLoading} to="/alerts?status=IN_PROGRESS" />
        <StatCard label="Đã xử lý" value={c?.byStatus.RESOLVED ?? '—'} hint={c ? `Tổng ${c.total} cảnh báo` : undefined} icon={CheckCircle2} tone="success" loading={counts.isLoading} to="/alerts?status=RESOLVED" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder="Tìm mã, tiêu đề, trạm, người phụ trách" className="lg:w-80" />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 sm:w-40" aria-label="Lọc trạng thái">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Mọi trạng thái</SelectItem>
                <SelectItem value="OPEN">Chưa xử lý xong</SelectItem>
                {ALERT_FLOW.map((s) => (
                  <SelectItem key={s} value={s}>
                    {ALERT_STATUS_META[s].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={level} onValueChange={(v) => setLevel(v as RiskLevel | 'ALL')}>
              <SelectTrigger className="h-9 sm:w-44" aria-label="Lọc mức cảnh báo">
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
            <Select value={stationId} onValueChange={setStationId}>
              <SelectTrigger className="col-span-2 h-9 sm:w-36" aria-label="Lọc trạm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạm</SelectItem>
                {(stations.data ?? []).map((s) => (
                  <SelectItem key={s.station.id} value={s.station.id}>
                    {s.station.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {q.isLoading ? (
          <TableSkeleton cols={7} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : sorted.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title="Không có cảnh báo phù hợp"
            description="Không có cảnh báo trong khoảng thời gian và bộ lọc đã chọn. Thử mở rộng khoảng thời gian ở thanh trên cùng."
          />
        ) : (
          <>
            {/* Bảng — màn hình rộng */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead label="Mức" sortKey="level" current={sortKey} dir={sortDir} onSort={toggle} />
                    <TableHead>Cảnh báo</TableHead>
                    <TableHead>Trạm / Lô</TableHead>
                    <SortableHead label="Số rầy" sortKey="pestCount" current={sortKey} dir={sortDir} onSort={toggle} className="text-right" />
                    <SortableHead label="Thời gian" sortKey="createdAt" current={sortKey} dir={sortDir} onSort={toggle} />
                    <SortableHead label="Trạng thái" sortKey="status" current={sortKey} dir={sortDir} onSort={toggle} />
                    <TableHead>Phụ trách</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pg.pageItems.map((a) => (
                    <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(`/alerts/${a.id}`)}>
                      <TableCell>
                        <RiskBadge level={a.level} />
                      </TableCell>
                      <TableCell className="max-w-80">
                        <Link to={`/alerts/${a.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                          {a.title}
                        </Link>
                        <p className="text-xs text-muted-foreground">{a.code}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{a.stationCode}</p>
                        <p className="text-xs text-muted-foreground">{a.plotName}</p>
                      </TableCell>
                      <TableCell className="tabular text-right font-semibold">{a.pestCount}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDateTime(a.createdAt)}
                        {Date.now() - new Date(a.createdAt).getTime() < 3 * 86_400_000 && <p className="text-xs text-muted-foreground">{formatRelative(a.createdAt)}</p>}
                      </TableCell>
                      <TableCell>
                        <StatusBadge meta={ALERT_STATUS_META[a.status]} />
                      </TableCell>
                      <TableCell className="text-[13px]">{a.assigneeName ?? <span className="text-muted-foreground">Chưa giao</span>}</TableCell>
                      <TableCell>
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {/* Thẻ — di động */}
            <div className="divide-y md:hidden">
              {pg.pageItems.map((a) => (
                <Link key={a.id} to={`/alerts/${a.id}`} className="block space-y-1.5 px-4 py-3 hover:bg-muted/50">
                  <div className="flex items-center justify-between gap-2">
                    <RiskBadge level={a.level} />
                    <StatusBadge meta={ALERT_STATUS_META[a.status]} />
                  </div>
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.code} · {a.stationCode} · {a.pestCount} con/bẫy · {formatDateTime(a.createdAt)}
                  </p>
                </Link>
              ))}
            </div>
          </>
        )}
        <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onChange={pg.setPage} />
      </Card>
    </div>
  )
}
