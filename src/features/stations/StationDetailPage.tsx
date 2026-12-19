import { ArrowLeft, Camera, Clock3, CloudUpload, Layers, Pencil, RefreshCcw, ScanSearch, Square } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { RiskBadge, StatusBadge } from '@/components/common/Badges'
import { Can } from '@/components/common/Can'
import { DetectionCanvas } from '@/components/common/DetectionCanvas'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { VERIFICATION_META } from '@/config/constants'
import { DetectionViewerDialog } from '@/features/detection/components/DetectionViewerDialog'
import { JournalFormDialog } from '@/features/journals/components/JournalFormDialog'
import { PestTrendCard } from '@/features/monitoring/components/PestTrendCard'
import { useDetection, useMonitoringStats, useStation, useStationConfig } from '@/hooks/queries'
import { useBreadcrumbLabel } from '@/stores/breadcrumbStore'
import { addDays, formatDate, formatDateTime, formatRelative, fromISODate, toISODate, todayVN } from '@/utils/date'
import { formatNumber } from '@/utils/format'
import { BatteryLabel, CurrentCount, DeviceStatusBadge, SyncButton, SyncStatusBadge } from './components/StationBits'
import { StationFormDialog } from './components/StationFormDialog'
import { ConfigTab, DetectionsTab, ImagesTab, MaintenanceTab, TrapSessionsTab } from './components/StationTabs'
import { TrapSessionDialog } from './components/TrapSessionDialogs'

const TABS = [
  ['overview', 'Tổng quan'],
  ['images', 'Lịch sử hình ảnh'],
  ['detections', 'Kết quả nhận diện AI'],
  ['stats', 'Thống kê'],
  ['traps', 'Lịch sử thay bẫy'],
  ['maintenance', 'Bảo trì'],
  ['config', 'Cấu hình'],
] as const

export default function StationDetailPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'overview'
  const detectionParam = params.get('detection') ?? undefined
  const q = useStation(id)
  const cfg = useStationConfig(id)
  const latestDet = useDetection(q.data?.latestRecord?.detectionId)
  const today = todayVN()
  const range30 = { from: toISODate(addDays(fromISODate(today), -29)), to: today }
  const stats = useMonitoringStats({ stationId: id, ...range30 })
  const [editOpen, setEditOpen] = useState(false)
  const [trapOpen, setTrapOpen] = useState(false)
  const [sessionAction, setSessionAction] = useState<'replace' | 'close' | null>(null)
  useBreadcrumbLabel(`/stations/${id}`, q.data ? `${q.data.station.code} — ${q.data.station.name}` : undefined)

  const setTab = (t: string) => {
    const next = new URLSearchParams(params)
    next.set('tab', t)
    next.delete('detection')
    setParams(next, { replace: true })
  }
  const openDetection = (detId?: string) => {
    const next = new URLSearchParams(params)
    if (detId) next.set('detection', detId)
    else next.delete('detection')
    setParams(next, { replace: true })
  }

  if (q.isError)
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
        <div className="pb-8 text-center">
          <Button variant="outline" asChild>
            <Link to="/stations">
              <ArrowLeft /> Về danh sách trạm
            </Link>
          </Button>
        </div>
      </Card>
    )
  if (!q.data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-80" />
        <div className="grid gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    )

  const snap = q.data
  const st = snap.station
  const latestInOtherSession = !!snap.latestRecord && !!snap.currentSession && snap.latestRecord.trapSessionId !== snap.currentSession.id
  const captureLagMin =
    st.lastCaptureAt && st.lastSyncAt ? Math.round((new Date(st.lastSyncAt).getTime() - new Date(st.lastCaptureAt).getTime()) / 60000) : null

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${st.code} · ${st.name}`}
        meta={<RiskBadge level={snap.riskLevel} size="md" />}
        description={`${snap.farm?.name ?? ''} · ${snap.plot?.name ?? ''} · lắp đặt ${formatDate(st.installedAt)}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/stations">
                <ArrowLeft /> Danh sách
              </Link>
            </Button>
            <Can permission="station:write">
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil /> Chỉnh sửa
              </Button>
            </Can>
            <Can permission="detection:run">
              <Button variant="outline" asChild>
                <Link to={`/ai-detection?station=${st.id}`}>
                  <ScanSearch /> Phân tích ảnh
                </Link>
              </Button>
            </Can>
            <SyncButton station={st} variant="default" />
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Số rầy trên tấm bẫy hiện tại"
          value={<CurrentCount count={snap.latestCount} hasData={snap.hasCurrentData} className={snap.hasCurrentData === false ? 'text-lg' : undefined} />}
          hint={snap.currentSession ? `Phiên ${snap.currentSession.code} · chỉ tính kết quả đã xác minh` : 'Chưa có phiên bẫy'}
          icon={ScanSearch}
          tone="orange"
        />
        <StatCard
          label="Thời gian chụp gần nhất"
          value={<span className="text-lg">{st.lastCaptureAt ? formatDateTime(st.lastCaptureAt) : 'Chưa có dữ liệu'}</span>}
          hint="Theo ảnh đã ghi nhận trên máy chủ"
          icon={Camera}
          tone="info"
        />
        <StatCard
          label="Đồng bộ gần nhất"
          value={<span className="text-lg">{st.lastSyncAt ? formatRelative(st.lastSyncAt) : 'Chưa đồng bộ'}</span>}
          hint={captureLagMin != null ? `Sau ${captureLagMin} phút kể từ lúc chụp` : 'Chưa có dữ liệu đồng bộ từ thiết bị'}
          icon={CloudUpload}
          tone="success"
        />
        <StatCard
          label="Rầy mới ghi nhận (30 ngày)"
          value={formatNumber(stats.data?.newInRange)}
          hint={stats.data ? `${stats.data.totalRecords} ảnh · ${stats.data.sessions.length} phiên bẫy` : undefined}
          icon={Layers}
          loading={stats.isLoading}
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full justify-start sm:w-auto">
          {TABS.map(([k, label]) => (
            <TabsTrigger key={k} value={k}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Ảnh bẫy mới nhất</CardTitle>
                  <CardDescription>
                    Chụp {formatDateTime(snap.latestRecord?.capturedAt)}
                    {snap.latestRecord?.syncedAt ? ` · đồng bộ ${formatDateTime(snap.latestRecord.syncedAt)}` : snap.latestRecord?.uploadedAt ? ` · tải lên ${formatDateTime(snap.latestRecord.uploadedAt)}` : ''}
                    {latestInOtherSession && ' · thuộc phiên bẫy trước'}
                  </CardDescription>
                </div>
                {latestDet.data && <StatusBadge meta={VERIFICATION_META[latestDet.data.detection.verification]} />}
              </CardHeader>
              <CardContent>
                {!snap.latestImage ? (
                  <EmptyState icon={Camera} title="Chưa có ảnh" description="Trạm chưa có ảnh đã xác minh. Tải ảnh lên tại trang Nhận diện AI." />
                ) : (
                  <>
                    <DetectionCanvas imageRef={snap.latestImage.imageRef} boxes={latestDet.data?.detection.boxes ?? []} showConfidence={false} />
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm">
                        {snap.latestRecord ? (
                          <>
                            <span className="tabular text-lg font-semibold">{snap.latestRecord.trapCount}</span> rầy chổng cánh (đã xác minh)
                          </>
                        ) : (
                          <span className="text-muted-foreground">Ảnh chưa có kết quả xác minh</span>
                        )}
                        {snap.latestRecord?.newCount != null && <span className="text-muted-foreground"> · +{snap.latestRecord.newCount} so với ảnh trước</span>}
                      </p>
                      {snap.latestRecord && (
                        <Button size="sm" variant="outline" onClick={() => openDetection(snap.latestRecord?.detectionId)}>
                          Xem chi tiết nhận diện
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
            <div className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle>Trạng thái thiết bị</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Thiết bị</dt>
                      <dd className="mt-1">
                        <DeviceStatusBadge status={st.deviceStatus} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Đồng bộ</dt>
                      <dd className="mt-1">
                        <SyncStatusBadge status={st.syncStatus} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Pin</dt>
                      <dd className="mt-1">
                        <BatteryLabel percent={st.batteryPercent} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Tín hiệu</dt>
                      <dd className="font-medium">{st.signalLabel ?? 'Chưa có dữ liệu'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Mã thiết bị</dt>
                      <dd className="font-medium">{cfg.data?.deviceCode ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Lịch chụp</dt>
                      <dd className="flex items-center gap-1 font-medium">
                        <Clock3 className="size-3.5 text-muted-foreground" />
                        {cfg.data?.captureTimes.join(', ') ?? '—'}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Phương thức đồng bộ</dt>
                      <dd className="font-medium">{cfg.data?.syncMethod ?? '—'}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Vị trí lắp đặt</dt>
                      <dd className="font-medium">{cfg.data?.installPosition ?? '—'}</dd>
                    </div>
                  </dl>
                  <p className="mt-4 rounded-lg bg-muted p-2.5 text-xs text-muted-foreground">
                    Bản demo chưa kết nối thiết bị ESP32 thật: pin, tín hiệu và thời điểm đồng bộ chỉ hiển thị khi máy chủ có dữ liệu; ảnh được đưa vào qua tải lên hoặc ảnh mẫu.
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Phiên bẫy hiện tại</CardTitle>
                    <CardDescription>{snap.currentSession?.trapType}</CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Can permission="station:write">
                      <Button size="sm" onClick={() => setSessionAction('replace')}>
                        <RefreshCcw /> Thay tấm bẫy
                      </Button>
                      {snap.currentSession?.status === 'ACTIVE' && (
                        <Button size="sm" variant="outline" onClick={() => setSessionAction('close')}>
                          <Square /> Kết thúc phiên
                        </Button>
                      )}
                    </Can>
                    <Can permission="journal:write">
                      <Button size="sm" variant="outline" onClick={() => setTrapOpen(true)}>
                        Ghi nhật ký thay bẫy
                      </Button>
                    </Can>
                  </div>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Mã phiên</dt>
                      <dd className="font-medium">{snap.currentSession?.code ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Bắt đầu (thay bẫy)</dt>
                      <dd className="font-medium">{formatDateTime(snap.currentSession?.startedAt)}</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </div>
          </div>
          <PestTrendCard className="mt-5" range={range30} stationIds={[st.id]} title="Diễn biến số rầy 30 ngày qua" height={260} />
        </TabsContent>

        <TabsContent value="images" className="mt-4">
          <ImagesTab stationId={st.id} onOpenDetection={openDetection} />
        </TabsContent>
        <TabsContent value="detections" className="mt-4">
          <DetectionsTab stationId={st.id} onOpenDetection={openDetection} />
        </TabsContent>
        <TabsContent value="stats" className="mt-4 space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Ảnh đã phân tích (30 ngày)" value={formatNumber(stats.data?.totalRecords)} icon={Camera} loading={stats.isLoading} />
            <StatCard label="Rầy trên bẫy hiện tại" value={formatNumber(stats.data?.currentTrapTotal)} icon={ScanSearch} tone="orange" loading={stats.isLoading} />
            <StatCard label="Rầy mới ghi nhận" value={formatNumber(stats.data?.newInRange)} hint="Cộng chênh lệch giữa các ảnh" icon={Layers} tone="info" loading={stats.isLoading} />
            <StatCard label="Tổng theo phiên bẫy" value={formatNumber(stats.data?.sessionTotal)} hint="Số lớn nhất mỗi phiên" icon={Layers} tone="success" loading={stats.isLoading} />
          </div>
          <PestTrendCard range={range30} stationIds={[st.id]} title="Thống kê theo ngày / tuần / tháng" />
        </TabsContent>
        <TabsContent value="traps" className="mt-4">
          <TrapSessionsTab stationId={st.id} stationCode={st.code} onReplaceTrap={() => setTrapOpen(true)} />
        </TabsContent>
        <TabsContent value="maintenance" className="mt-4">
          <MaintenanceTab stationId={st.id} />
        </TabsContent>
        <TabsContent value="config" className="mt-4">
          <ConfigTab snap={snap} />
        </TabsContent>
      </Tabs>

      <DetectionViewerDialog detectionId={detectionParam} onOpenChange={(o) => !o && openDetection(undefined)} />
      <TrapSessionDialog
        mode={sessionAction ?? 'replace'}
        open={!!sessionAction}
        onOpenChange={(o) => !o && setSessionAction(null)}
        stationId={st.id}
        stationCode={st.code}
        session={snap.currentSession ?? undefined}
      />
      <StationFormDialog open={editOpen} onOpenChange={setEditOpen} station={st} />
      <JournalFormDialog
        open={trapOpen}
        onOpenChange={setTrapOpen}
        defaults={{
          type: 'TRAP_REPLACEMENT',
          title: `Thay tấm bẫy dính tại ${st.code}`,
          farmId: st.farmId,
          plotId: st.plotId,
          stationId: st.id,
          content: 'Thay tấm bẫy dính mới, bắt đầu phiên bẫy mới.',
        }}
      />
    </div>
  )
}
