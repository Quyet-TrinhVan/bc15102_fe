import { ArrowRight, BellRing, Bug, Cpu, MapPinned, RefreshCw, ShieldAlert, Sprout } from 'lucide-react'
import { Link } from 'react-router'
import { ActivityFeed } from '@/components/common/ActivityFeed'
import { DemoTag, RiskBadge, StatusBadge } from '@/components/common/Badges'
import { TrapThumb } from '@/components/common/DetectionCanvas'
import { MonitoringMap } from '@/components/common/MonitoringMap'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { ALERT_STATUS_META, RECENT_SYNC_HOURS, VERIFICATION_META } from '@/config/constants'
import { PestTrendCard } from '@/features/monitoring/components/PestTrendCard'
import { useActivities, useAlerts, useDashboardMetrics, useDetections, useFarms, usePlots, useStations } from '@/hooks/queries'
import { useDateRange, useFarmScope } from '@/hooks/useDateRange'
import { useCurrentUser } from '@/stores/authStore'
import { formatDateTime, formatRelative } from '@/utils/date'
import { formatNumber } from '@/utils/format'

function greeting() {
  const h = new Date().getHours()
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
}

export default function DashboardPage() {
  const user = useCurrentUser()
  const farmId = useFarmScope()
  const range = useDateRange()
  const metrics = useDashboardMetrics(farmId)
  const stations = useStations({ farmId })
  const plots = usePlots(farmId)
  const farms = useFarms()
  const detections = useDetections({ farmId, limit: 6 })
  const alerts = useAlerts({ farmId, status: 'OPEN' })
  const recentAlerts = useAlerts({ farmId })
  const activities = useActivities(farmId, 10)
  const m = metrics.data
  const farm = farms.data?.find((f) => f.farm.id === farmId)?.farm ?? (farms.data?.length === 1 ? farms.data[0]?.farm : undefined)
  const alertList = (alerts.data?.length ? alerts.data : recentAlerts.data ?? []).slice(0, 5)

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${greeting()}, ${user?.fullName.split(' ').slice(-1)[0] ?? ''}`}
        description={`Tình hình giám sát rầy chổng cánh ${farm ? `tại ${farm.name}` : 'toàn vùng trồng'} · cập nhật ${formatDateTime(m?.generatedAt)}`}
        meta={<DemoTag />}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/stations">
                <RefreshCw /> Đồng bộ trạm
              </Link>
            </Button>
            <Button asChild>
              <Link to="/ai-detection">
                <Sprout /> Nhận diện ảnh bẫy
              </Link>
            </Button>
          </>
        }
      />

      {metrics.isError ? (
        <Card>
          <ErrorState error={metrics.error} onRetry={() => metrics.refetch()} />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Tổng số vùng trồng"
            value={formatNumber(m?.regionCount)}
            hint={m ? `${m.farmCount} vườn · ${m.plotCount} lô sản xuất` : undefined}
            icon={MapPinned}
            to="/farms"
            loading={metrics.isLoading}
          />
          <StatCard
            label="Tổng số trạm giám sát"
            value={formatNumber(m?.stationCount)}
            hint="Trạm bẫy dính thông minh"
            icon={Cpu}
            tone="info"
            to="/stations"
            loading={metrics.isLoading}
          />
          <StatCard
            label="Trạm đã đồng bộ gần đây"
            value={m ? `${m.syncedRecentlyCount}/${m.stationCount}` : '—'}
            hint={`Trong ${RECENT_SYNC_HOURS} giờ qua · chưa kết nối thiết bị thật`}
            icon={RefreshCw}
            tone="success"
            to="/stations"
            loading={metrics.isLoading}
          />
          <StatCard
            label="Tổng số rầy trên ảnh bẫy mới nhất"
            value={m && m.stationsWithData === 0 ? <span className="text-base font-normal text-muted-foreground">Chưa có dữ liệu</span> : formatNumber(m?.latestTotalCount)}
            hint={m?.stationsWithData != null ? `Đã xác minh · ${m.stationsWithData}/${m.stationCount} trạm có dữ liệu` : 'Ảnh mới nhất của mỗi trạm'}
            icon={Bug}
            tone="orange"
            to="/monitoring"
            loading={metrics.isLoading}
          />
          <StatCard
            label="Số trạm có cảnh báo"
            value={formatNumber(m?.stationsWithAlert)}
            hint="Có cảnh báo chưa xử lý"
            icon={ShieldAlert}
            tone="warning"
            to="/alerts?status=OPEN"
            loading={metrics.isLoading}
          />
          <StatCard
            label="Cảnh báo chưa xử lý"
            value={formatNumber(m?.openAlerts)}
            hint={m ? `${m.newAlerts} cảnh báo mới chưa tiếp nhận` : undefined}
            icon={BellRing}
            tone="danger"
            to="/alerts?status=OPEN"
            loading={metrics.isLoading}
          />
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <PestTrendCard range={range} farmId={farmId} />
        <Card className="flex flex-col">
          <CardHeader>
            <div>
              <CardTitle>Bản đồ giám sát</CardTitle>
              <CardDescription>Vùng trồng Cao Phong · nhấn vào điểm trạm để xem chi tiết</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            {stations.isLoading || plots.isLoading ? (
              <Skeleton className="min-h-[360px] flex-1 rounded-lg" />
            ) : stations.isError ? (
              <ErrorState error={stations.error} onRetry={() => stations.refetch()} />
            ) : (
              <MonitoringMap className="flex-1" snaps={stations.data ?? []} plots={plots.data ?? []} farm={farm} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader>
            <div>
              <CardTitle>Ảnh bẫy nhận diện gần đây</CardTitle>
              <CardDescription>Kết quả AI mới nhất từ các trạm</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/monitoring">
                Tất cả <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {detections.isLoading ? (
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[4/3] rounded-lg" />
                ))}
              </div>
            ) : detections.isError ? (
              <ErrorState error={detections.error} onRetry={() => detections.refetch()} />
            ) : !detections.data?.length ? (
              <EmptyState title="Chưa có kết quả nhận diện" />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {detections.data.map((d) => (
                  <Link
                    key={d.detection.id}
                    to={`/stations/${d.detection.stationId}?tab=detections&detection=${d.detection.id}`}
                    className="group overflow-hidden rounded-lg border bg-card transition hover:border-primary/40 hover:shadow-sm"
                  >
                    <div className="relative">
                      <TrapThumb imageRef={d.image.imageRef} className="aspect-[4/3] rounded-none" />
                      <span className="tabular absolute top-1.5 right-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                        {d.detection.count} rầy
                      </span>
                    </div>
                    <div className="space-y-1 p-2">
                      <p className="text-xs font-semibold">{d.station?.code}</p>
                      <p className="text-[11px] text-muted-foreground">{formatDateTime(d.image.capturedAt)}</p>
                      <StatusBadge meta={VERIFICATION_META[d.detection.verification]} className="text-[11px]" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Cảnh báo gần đây</CardTitle>
              <CardDescription>Sắp xếp theo mức ưu tiên</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/alerts">
                Tất cả <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {alerts.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 rounded-lg" />
                ))}
              </div>
            ) : alerts.isError ? (
              <ErrorState error={alerts.error} onRetry={() => alerts.refetch()} />
            ) : alertList.length === 0 ? (
              <EmptyState icon={ShieldAlert} title="Không có cảnh báo" description="Mật độ rầy ở mức bình thường." />
            ) : (
              <ul className="space-y-2.5">
                {!alerts.data?.length && (
                  <li className="rounded-lg bg-green-50 px-3 py-2 text-xs text-green-800">Không có cảnh báo chưa xử lý. Hiển thị cảnh báo gần nhất.</li>
                )}
                {alertList.map((a) => (
                  <li key={a.id}>
                    <Link
                      to={`/alerts/${a.id}`}
                      className="block rounded-lg border p-3 transition hover:border-primary/40 hover:bg-muted/30"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <RiskBadge level={a.level} />
                        <StatusBadge meta={ALERT_STATUS_META[a.status]} />
                      </div>
                      <p className="mt-2 line-clamp-2 text-[13px] font-medium">{a.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {a.code} · {a.stationCode} · {formatRelative(a.createdAt)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Hoạt động gần đây</CardTitle>
              <CardDescription>Đồng bộ, nhận diện, cảnh báo, thay bẫy, nhật ký</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {activities.isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex gap-3">
                    <Skeleton className="size-8 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : activities.isError ? (
              <ErrorState error={activities.error} onRetry={() => activities.refetch()} />
            ) : !activities.data?.length ? (
              <EmptyState title="Chưa có hoạt động" />
            ) : (
              <div className="scrollbar-thin max-h-[460px] overflow-y-auto pr-1">
                <ActivityFeed items={activities.data} />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
