import { ArrowLeft, Camera, Cpu, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { DeviceStatusBadge } from '@/features/stations/components/StationBits'
import { RiskBadge, StatusBadge } from '@/components/common/Badges'
import { Can } from '@/components/common/Can'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FarmImage } from '@/components/common/Illustrations'
import { MonitoringMap } from '@/components/common/MonitoringMap'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FARM_STATUS_META } from '@/config/constants'
import { isMockMode } from '@/config/env'
import { useFarm, usePlots, useStations } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { farmService, plotService } from '@/services'
import { useBreadcrumbLabel } from '@/stores/breadcrumbStore'
import type { Plot } from '@/types'
import { formatRelative } from '@/utils/date'
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES, compressImage } from '@/utils/file'
import { formatArea, formatNumber } from '@/utils/format'
import { maxRisk } from '@/utils/risk'
import { FarmFormDialog } from './components/FarmFormDialog'
import { PlotFormDialog } from './components/PlotFormDialog'

export default function FarmDetailPage() {
  const { id = '' } = useParams()
  const farmQ = useFarm(id)
  const plots = usePlots(id)
  const stations = useStations({ farmId: id })
  const [editOpen, setEditOpen] = useState(false)
  const [plotOpen, setPlotOpen] = useState(false)
  const [editingPlot, setEditingPlot] = useState<Plot | undefined>()
  const [deletingPlot, setDeletingPlot] = useState<Plot | undefined>()
  const fileRef = useRef<HTMLInputElement>(null)
  const summary = farmQ.data
  useBreadcrumbLabel(`/farms/${id}`, summary?.farm.name)

  const removePlot = useApiMutation((pid: string) => plotService.remove(pid), {
    success: 'Đã xóa lô sản xuất',
    onSettled: () => setDeletingPlot(undefined),
  })
  const updateImage = useApiMutation((ref: string) => farmService.updateImage(id, ref), { success: 'Đã cập nhật ảnh vườn' })

  const onPickImage = async (file?: File) => {
    if (!file) return
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return toast.error('Chỉ hỗ trợ ảnh JPEG, PNG, WEBP')
    if (file.size > MAX_IMAGE_BYTES) return toast.error('Ảnh tối đa 10 MB')
    const { dataUrl } = await compressImage(file, 1200, 0.75)
    updateImage.mutate(dataUrl)
  }

  // Backend chỉ nhận hình minh họa dựng sẵn "illustration:<tên>" — tải ảnh vườn lên bị hoãn (OD-07).
  // Ở chế độ API: nút đổi sang hình minh họa kế tiếp thay vì gửi data URL (sẽ bị 422).
  const nextIllustration = (current?: string) => {
    const n = Number(current?.match(/^illustration:orchard-(\d+)$/)?.[1] ?? 1) || 1
    return `illustration:orchard-${(n % 3) + 1}`
  }

  if (farmQ.isError) {
    return (
      <Card>
        <ErrorState error={farmQ.error} onRetry={() => farmQ.refetch()} />
        <div className="pb-8 text-center">
          <Button variant="outline" asChild>
            <Link to="/farms">
              <ArrowLeft /> Về danh sách vườn
            </Link>
          </Button>
        </div>
      </Card>
    )
  }
  if (!summary) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }
  const farm = summary.farm
  const usedArea = (plots.data ?? []).reduce((s, p) => s + p.areaHa, 0)
  const snapsByPlot = (pid: string) => (stations.data ?? []).filter((s) => s.station.plotId === pid)

  return (
    <div className="space-y-5">
      <PageHeader
        title={farm.name}
        meta={<StatusBadge meta={FARM_STATUS_META[farm.status]} />}
        description={`${farm.code} · ${farm.address}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/farms">
                <ArrowLeft /> Danh sách
              </Link>
            </Button>
            <Can permission="farm:write">
              <Button onClick={() => setEditOpen(true)}>
                <Pencil /> Chỉnh sửa
              </Button>
            </Can>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Card className="overflow-hidden">
          <div className="relative h-56">
            <FarmImage imageRef={farm.imageRef} />
            <Can permission="farm:write">
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                  void onPickImage(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <Button
                size="sm"
                variant="outline"
                className="absolute right-3 bottom-3 bg-card/95"
                onClick={() => (isMockMode ? fileRef.current?.click() : updateImage.mutate(nextIllustration(farm.imageRef)))}
                disabled={updateImage.isPending}
                title={isMockMode ? undefined : 'Bản demo chỉ hỗ trợ hình minh họa dựng sẵn; chưa hỗ trợ tải ảnh vườn lên.'}
              >
                <Camera /> {isMockMode ? 'Đổi ảnh' : 'Đổi hình minh họa'}
              </Button>
            </Can>
          </div>
          <CardContent className="pt-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                ['Mã vườn', farm.code],
                ['Diện tích', formatArea(farm.areaHa)],
                ['Cây trồng', farm.crop],
                ['Giống cây', farm.varieties.join(', ') || '—'],
                ['Chủ vườn', farm.ownerName],
                ['Điện thoại', farm.ownerPhone],
                ['Số lô sản xuất', formatNumber(summary.plotCount)],
                ['Số trạm giám sát', formatNumber(summary.stationCount)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
              <div>
                <dt className="text-xs text-muted-foreground">Mức cảnh báo hiện tại</dt>
                <dd className="mt-0.5">
                  <RiskBadge level={summary.riskLevel} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Cảnh báo chưa xử lý</dt>
                <dd className="font-medium">
                  <Link to="/alerts?status=OPEN" className="text-primary hover:underline">
                    {summary.openAlerts} cảnh báo
                  </Link>
                </dd>
              </div>
            </dl>
            {farm.description && <p className="mt-4 border-t pt-3 text-sm text-muted-foreground">{farm.description}</p>}
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <div>
              <CardTitle>Sơ đồ vị trí các trạm</CardTitle>
              <CardDescription>Ranh giới lô và vị trí trạm giám sát</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            {stations.isLoading || plots.isLoading ? (
              <Skeleton className="min-h-[360px] flex-1" />
            ) : (
              <MonitoringMap className="flex-1" snaps={stations.data ?? []} plots={plots.data ?? []} farm={farm} />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Lô sản xuất</CardTitle>
            <CardDescription>
              Đã phân bổ {formatArea(usedArea)} / {formatArea(farm.areaHa)}
            </CardDescription>
          </div>
          <Can permission="farm:write">
            <Button
              size="sm"
              onClick={() => {
                setEditingPlot(undefined)
                setPlotOpen(true)
              }}
            >
              <Plus /> Thêm lô
            </Button>
          </Can>
        </CardHeader>
        {plots.isLoading ? (
          <TableSkeleton rows={2} />
        ) : !plots.data?.length ? (
          <EmptyState title="Chưa có lô sản xuất" description="Thêm lô để gắn trạm giám sát." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mã lô</TableHead>
                <TableHead>Tên lô</TableHead>
                <TableHead className="text-right">Diện tích</TableHead>
                <TableHead>Giống</TableHead>
                <TableHead className="text-right">Năm trồng</TableHead>
                <TableHead className="text-right">Số cây</TableHead>
                <TableHead>Trạm giám sát</TableHead>
                <TableHead>Mức cảnh báo</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {plots.data.map((p) => {
                const snaps = snapsByPlot(p.id)
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.code}</TableCell>
                    <TableCell>
                      {p.name}
                      {p.note && <p className="max-w-[220px] truncate text-xs text-muted-foreground">{p.note}</p>}
                    </TableCell>
                    <TableCell className="tabular text-right">{formatArea(p.areaHa)}</TableCell>
                    <TableCell>{p.variety}</TableCell>
                    <TableCell className="tabular text-right">{p.plantingYear}</TableCell>
                    <TableCell className="tabular text-right">{formatNumber(p.treeCount)}</TableCell>
                    <TableCell>
                      {snaps.length === 0 ? (
                        <span className="text-xs text-muted-foreground">Chưa có trạm</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {snaps.map((s) => (
                            <Link key={s.station.id} to={`/stations/${s.station.id}`} className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium hover:border-primary/40">
                              <Cpu className="size-3 text-primary" /> {s.station.code} · {s.hasCurrentData === false ? 'chưa có dữ liệu' : `${s.latestCount} con`}
                            </Link>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <RiskBadge level={maxRisk(snaps.map((s) => s.riskLevel))} />
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Can permission="farm:write">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Sửa ${p.name}`}
                            onClick={() => {
                              setEditingPlot(p)
                              setPlotOpen(true)
                            }}
                          >
                            <Pencil />
                          </Button>
                        </Can>
                        <Can permission="farm:delete">
                          <Button variant="ghost" size="icon-sm" aria-label={`Xóa ${p.name}`} onClick={() => setDeletingPlot(p)}>
                            <Trash2 className="text-destructive" />
                          </Button>
                        </Can>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Trạm giám sát của vườn</CardTitle>
            <CardDescription>Trạng thái thiết bị và dữ liệu mới nhất</CardDescription>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/stations">Quản lý trạm</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {!stations.data?.length ? (
            <EmptyState title="Vườn chưa có trạm giám sát" />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {stations.data.map((s) => (
                <Link key={s.station.id} to={`/stations/${s.station.id}`} className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:border-primary/40 hover:bg-muted/30">
                  <div>
                    <p className="font-semibold">
                      {s.station.code} · {s.station.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {s.plot?.name} · {s.station.lastSyncAt ? `đồng bộ ${formatRelative(s.station.lastSyncAt)}` : 'chưa đồng bộ'}
                    </p>
                    <div className="mt-1.5">
                      <DeviceStatusBadge status={s.station.deviceStatus} />
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="tabular text-xl font-semibold">{s.hasCurrentData === false ? <span className="text-xs font-normal text-muted-foreground">Chưa có dữ liệu</span> : s.latestCount}</p>
                    <p className="mb-1 text-[11px] text-muted-foreground">con/bẫy</p>
                    <RiskBadge level={s.riskLevel} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <FarmFormDialog open={editOpen} onOpenChange={setEditOpen} farm={farm} />
      <PlotFormDialog open={plotOpen} onOpenChange={setPlotOpen} farmId={farm.id} plot={editingPlot} farmArea={farm.areaHa} usedArea={usedArea} />
      <ConfirmDialog
        open={!!deletingPlot}
        onOpenChange={(o) => !o && setDeletingPlot(undefined)}
        title={`Xóa ${deletingPlot?.name ?? 'lô'}?`}
        description="Lô đang có trạm giám sát sẽ không thể xóa. Thao tác không thể hoàn tác."
        destructive
        confirmLabel="Xóa lô"
        loading={removePlot.isPending}
        onConfirm={() => deletingPlot && removePlot.mutate(deletingPlot.id)}
      />
    </div>
  )
}
