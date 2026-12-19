import { useQuery } from '@tanstack/react-query'
import { BookOpenText, CalendarClock, Eye, LayoutList, ListTree, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { StatusBadge } from '@/components/common/Badges'
import { Can } from '@/components/common/Can'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { SearchInput } from '@/components/common/SearchInput'
import { SignedImage } from '@/components/common/SignedImage'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { JOURNAL_OUTCOME_META, JOURNAL_TYPES, JOURNAL_TYPE_META } from '@/config/constants'
import { useJournals, usePlots, useStations } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { useDateRange, useFarmScope } from '@/hooks/useDateRange'
import { usePagination } from '@/hooks/usePagination'
import { journalService } from '@/services'
import { usePermission } from '@/stores/authStore'
import type { FarmJournal, JournalType } from '@/types'
import { formatDate, formatDateTime, formatTime } from '@/utils/date'
import { JournalFormDialog } from './components/JournalFormDialog'

type View = 'table' | 'timeline'

export default function JournalsPage() {
  const range = useDateRange()
  const farmId = useFarmScope()
  const [params, setParams] = useSearchParams()
  const viewId = params.get('id') ?? undefined
  const [view, setView] = useState<View>('table')
  const [search, setSearch] = useState('')
  const [type, setType] = useState<JournalType | 'ALL'>('ALL')
  const [stationId, setStationId] = useState('ALL')
  const [plotId, setPlotId] = useState('ALL')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<FarmJournal>()
  const [deleting, setDeleting] = useState<FarmJournal>()
  const canWrite = usePermission('journal:write')
  const canDelete = usePermission('journal:delete')

  const stations = useStations({ farmId })
  const plots = usePlots(farmId)
  const filter = {
    from: range.from,
    to: range.to,
    farmId,
    search: search.trim() || undefined,
    type,
    stationId: stationId === 'ALL' ? undefined : stationId,
    plotId: plotId === 'ALL' ? undefined : plotId,
  }
  const q = useJournals(filter)
  const items = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.performedAt.localeCompare(a.performedAt)), [q.data])
  const pg = usePagination(items, view === 'table' ? 12 : 20, JSON.stringify(filter) + view)

  const stationCode = (id?: string | null) => stations.data?.find((s) => s.station.id === id)?.station.code
  const plotName = (id?: string | null) => plots.data?.find((p) => p.id === id)?.name

  // Mở chi tiết qua ?id= (liên kết từ cảnh báo, hoạt động gần đây)
  const detail = useQuery({
    queryKey: ['journals', 'detail', viewId],
    queryFn: () => journalService.get(viewId ?? ''),
    enabled: !!viewId,
  })
  const openDetail = (id?: string) => {
    const next = new URLSearchParams(params)
    if (id) next.set('id', id)
    else next.delete('id')
    setParams(next, { replace: true })
  }

  const remove = useApiMutation((j: FarmJournal) => journalService.remove(j.id), {
    success: 'Đã xóa nhật ký',
    onSuccess: (_d, j) => {
      setDeleting(undefined)
      if (viewId === j.id) openDetail(undefined)
    },
  })

  const grouped = useMemo(() => {
    const m = new Map<string, FarmJournal[]>()
    for (const j of pg.pageItems) {
      const k = j.performedAt.slice(0, 10)
      m.set(k, [...(m.get(k) ?? []), j])
    }
    return [...m.entries()]
  }, [pg.pageItems])

  const openCreate = () => {
    setEditing(undefined)
    setFormOpen(true)
  }
  const openEdit = (j: FarmJournal) => {
    setEditing(j)
    setFormOpen(true)
  }

  const renderActions = (j: FarmJournal) => (
    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      <Button variant="ghost" size="icon-sm" aria-label="Xem chi tiết" onClick={() => openDetail(j.id)}>
        <Eye />
      </Button>
      {canWrite && (
        <Button variant="ghost" size="icon-sm" aria-label="Sửa nhật ký" onClick={() => openEdit(j)}>
          <Pencil />
        </Button>
      )}
      {canDelete && (
        <Button variant="ghost" size="icon-sm" aria-label="Xóa nhật ký" className="text-destructive hover:text-destructive" onClick={() => setDeleting(j)}>
          <Trash2 />
        </Button>
      )}
    </div>
  )

  const d = detail.data
  return (
    <div className="space-y-5">
      <PageHeader
        title="Nhật ký canh tác"
        description="Ghi nhận hoạt động kiểm tra, thay bẫy, bảo trì và phòng trừ tại vườn. Nhật ký thay bẫy tự động mở phiên bẫy mới cho trạm."
        actions={
          <Can permission="journal:write">
            <Button onClick={openCreate}>
              <Plus /> Thêm nhật ký
            </Button>
          </Can>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput value={search} onChange={setSearch} placeholder="Tìm tiêu đề, nội dung, người thực hiện" className="sm:w-72" />
            <Tabs value={view} onValueChange={(v) => setView(v as View)}>
              <TabsList className="h-9">
                <TabsTrigger value="table" className="h-7">
                  <LayoutList className="size-4" /> Bảng
                </TabsTrigger>
                <TabsTrigger value="timeline" className="h-7">
                  <ListTree className="size-4" /> Dòng thời gian
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Select value={type} onValueChange={(v) => setType(v as JournalType | 'ALL')}>
              <SelectTrigger className="col-span-2 h-9 sm:w-52" aria-label="Lọc loại nhật ký">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Mọi loại hoạt động</SelectItem>
                {JOURNAL_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {JOURNAL_TYPE_META[t].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={plotId} onValueChange={setPlotId}>
              <SelectTrigger className="h-9 sm:w-32" aria-label="Lọc lô">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả lô</SelectItem>
                {(plots.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={stationId} onValueChange={setStationId}>
              <SelectTrigger className="h-9 sm:w-32" aria-label="Lọc trạm">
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
          <TableSkeleton cols={6} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={BookOpenText}
            title="Chưa có nhật ký phù hợp"
            description="Không có nhật ký trong khoảng thời gian và bộ lọc đã chọn."
            action={
              canWrite && (
                <Button variant="outline" onClick={openCreate}>
                  <Plus /> Thêm nhật ký
                </Button>
              )
            }
          />
        ) : view === 'table' ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Thời gian</TableHead>
                <TableHead>Nhật ký</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>Vị trí</TableHead>
                <TableHead>Người thực hiện</TableHead>
                <TableHead>Kết quả</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pg.pageItems.map((j) => (
                <TableRow key={j.id} className="cursor-pointer" onClick={() => openDetail(j.id)} data-state={j.id === viewId ? 'selected' : undefined}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(j.performedAt)}</TableCell>
                  <TableCell className="max-w-80">
                    <p className="font-medium">{j.title}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {j.code}
                      {j.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Paperclip className="size-3" /> {j.attachments.length}
                        </span>
                      )}
                    </p>
                  </TableCell>
                  <TableCell>
                    <StatusBadge meta={JOURNAL_TYPE_META[j.type]} />
                  </TableCell>
                  <TableCell className="text-[13px] whitespace-nowrap">
                    {stationCode(j.stationId) ?? plotName(j.plotId) ?? 'Toàn vườn'}
                    {j.stationId && <p className="text-xs text-muted-foreground">{plotName(j.plotId)}</p>}
                  </TableCell>
                  <TableCell className="text-[13px] whitespace-nowrap">{j.performedBy}</TableCell>
                  <TableCell>
                    <StatusBadge meta={JOURNAL_OUTCOME_META[j.outcome]} />
                  </TableCell>
                  <TableCell>
                    {renderActions(j)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="space-y-6 p-5">
            {grouped.map(([day, list]) => (
              <section key={day}>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <CalendarClock className="size-4 text-primary" /> {formatDate(day)}
                </h3>
                <ol className="relative ml-2 space-y-3 border-l pl-6">
                  {list.map((j) => (
                    <li key={j.id} className="relative">
                      <span className="absolute top-4 -left-[31px] size-2.5 rounded-full border-2 border-card bg-primary ring-1 ring-primary/30" />
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => openDetail(j.id)}
                        onKeyDown={(e) => e.key === 'Enter' && openDetail(j.id)}
                        className="rounded-lg border bg-card p-3 transition hover:border-primary/30 hover:shadow-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">
                              {formatTime(j.performedAt)} · {j.performedBy} · {stationCode(j.stationId) ?? plotName(j.plotId) ?? 'Toàn vườn'}
                            </p>
                            <p className="font-medium">{j.title}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge meta={JOURNAL_TYPE_META[j.type]} />
                            <StatusBadge meta={JOURNAL_OUTCOME_META[j.outcome]} />
                          </div>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{j.content}</p>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">{j.attachments.length > 0 ? `${j.attachments.length} ảnh đính kèm` : ''}</span>
                          {renderActions(j)}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
        <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onChange={pg.setPage} />
      </Card>

      <Dialog open={!!viewId} onOpenChange={(o) => !o && openDetail(undefined)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{d?.title ?? 'Chi tiết nhật ký'}</DialogTitle>
            <DialogDescription>{d ? `${d.code} · ${formatDateTime(d.performedAt)} · ${d.performedBy}` : detail.isError ? 'Không tìm thấy nhật ký' : 'Đang tải…'}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {detail.isError ? (
              <ErrorState error={detail.error} />
            ) : !d ? (
              <TableSkeleton rows={3} cols={2} />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge meta={JOURNAL_TYPE_META[d.type]} />
                  <StatusBadge meta={JOURNAL_OUTCOME_META[d.outcome]} />
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Lô</dt>
                    <dd>{plotName(d.plotId) ?? 'Toàn vườn'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Trạm</dt>
                    <dd>
                      {d.stationId ? (
                        <Link to={`/stations/${d.stationId}`} className="text-primary hover:underline">
                          {stationCode(d.stationId) ?? 'Xem trạm'}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  {d.alertId && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Cảnh báo liên quan</dt>
                      <dd>
                        <Link to={`/alerts/${d.alertId}`} className="text-primary hover:underline">
                          Mở cảnh báo
                        </Link>
                      </dd>
                    </div>
                  )}
                  {d.type === 'TRAP_REPLACEMENT' && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Phiên bẫy mới</dt>
                      <dd>{d.trapSessionId ? 'Đã tạo phiên bẫy mới, số đếm bắt đầu lại từ 0' : '—'}</dd>
                    </div>
                  )}
                </dl>
                <div>
                  <p className="text-xs text-muted-foreground">Nội dung</p>
                  <p className="text-sm whitespace-pre-line">{d.content}</p>
                </div>
                {d.resultNote && (
                  <div>
                    <p className="text-xs text-muted-foreground">Ghi chú kết quả</p>
                    <p className="text-sm whitespace-pre-line">{d.resultNote}</p>
                  </div>
                )}
                {d.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {d.attachments.map((f) => (
                      <a key={f.id} href={f.url ?? f.dataUrl} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer" className="size-24 overflow-hidden rounded-lg border" title={f.name}>
                        <SignedImage imageRef={f.url ?? f.dataUrl} alt={f.name} className="h-full w-full object-cover" />
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}
          </DialogBody>
          {d && (canWrite || canDelete) && (
            <DialogFooter>
              {canDelete && (
                <Button variant="outline" className="text-destructive" onClick={() => setDeleting(d)}>
                  <Trash2 /> Xóa
                </Button>
              )}
              {canWrite && (
                <Button onClick={() => openEdit(d)}>
                  <Pencil /> Chỉnh sửa
                </Button>
              )}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      <JournalFormDialog open={formOpen} onOpenChange={setFormOpen} journal={editing} onSaved={(j) => editing && openDetail(j.id)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title="Xóa nhật ký?"
        description={
          deleting?.type === 'TRAP_REPLACEMENT'
            ? `Xóa nhật ký thay bẫy "${deleting.title}" sẽ hoàn tác phiên bẫy mới (chỉ thực hiện được khi phiên bẫy đó chưa có ảnh). Thao tác không thể hoàn tác.`
            : `Nhật ký "${deleting?.title ?? ''}" sẽ bị xóa vĩnh viễn (kèm ảnh đính kèm).`
        }
        confirmLabel="Xóa nhật ký"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  )
}
