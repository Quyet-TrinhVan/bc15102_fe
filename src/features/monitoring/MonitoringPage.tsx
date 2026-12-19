import { Bug, Download, Eye, Layers, ScanSearch, Sigma } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BarsChart } from '@/components/charts/BarsChart'
import { DemoTag, RiskBadge, StatusBadge } from '@/components/common/Badges'
import { TrapThumb } from '@/components/common/DetectionCanvas'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { SortableHead } from '@/components/common/SortableHead'
import { StatCard } from '@/components/common/StatCard'
import { ChartSkeleton, EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RISK_LEVELS, RISK_META, VERIFICATION_META } from '@/config/constants'
import { DetectionViewerDialog } from '@/features/detection/components/DetectionViewerDialog'
import { useMonitoringStats, usePlotComparison, usePlots, useRecords, useStations } from '@/hooks/queries'
import { useDateRange, useFarmScope } from '@/hooks/useDateRange'
import { usePagination } from '@/hooks/usePagination'
import { useSort } from '@/hooks/useSort'
import type { MonitoringRow } from '@/services'
import type { RiskLevel, VerificationStatus } from '@/types'
import { formatDate, formatDateTime } from '@/utils/date'
import { downloadText, toCsv } from '@/utils/file'
import { formatNumber } from '@/utils/format'
import { PestTrendCard } from './components/PestTrendCard'

const ACC: Record<string, (r: MonitoringRow) => string | number> = {
  capturedAt: (r) => r.capturedAt,
  trapCount: (r) => r.trapCount,
  newCount: (r) => r.newCount ?? -1,
  station: (r) => r.stationCode,
}

export default function MonitoringPage() {
  const range = useDateRange()
  const farmId = useFarmScope()
  const [params, setParams] = useSearchParams()
  const [stationId, setStationId] = useState('ALL')
  const [plotId, setPlotId] = useState('ALL')
  const verification = (params.get('verification') ?? 'ALL') as VerificationStatus | 'ALL'
  const [riskLevel, setRiskLevel] = useState<RiskLevel | 'ALL'>('ALL')
  const [viewing, setViewing] = useState<string | undefined>()
  const stations = useStations({ farmId })
  const plots = usePlots(farmId)

  const filter = {
    from: range.from,
    to: range.to,
    farmId,
    plotId: plotId === 'ALL' ? undefined : plotId,
    stationId: stationId === 'ALL' ? undefined : stationId,
    verification,
    riskLevel,
  }
  const stats = useMonitoringStats({ ...filter, verification: 'ALL', riskLevel: 'ALL' })
  const records = useRecords(filter)
  const plotCmp = usePlotComparison({ from: range.from, to: range.to, farmId })
  const { sorted, sortKey, sortDir, toggle } = useSort(records.data, 'capturedAt', 'desc', ACC)
  const pg = usePagination(sorted, 12, JSON.stringify(filter))
  const s = stats.data

  const setVerification = (v: string) => {
    const next = new URLSearchParams(params)
    if (v === 'ALL') next.delete('verification')
    else next.set('verification', v)
    setParams(next, { replace: true })
  }

  const exportCsv = () => {
    const cols = [
      { key: 'capturedAt', label: 'Thời gian chụp' },
      { key: 'syncedAt', label: 'Thời gian đồng bộ thiết bị' },
      { key: 'station', label: 'Trạm' },
      { key: 'plot', label: 'Lô' },
      { key: 'session', label: 'Phiên bẫy' },
      { key: 'trapCount', label: 'Rầy trên bẫy' },
      { key: 'newCount', label: 'Rầy mới ghi nhận' },
      { key: 'level', label: 'Mức cảnh báo' },
      { key: 'verification', label: 'Xác minh' },
      { key: 'provenance', label: 'Nguồn thời điểm' },
    ]
    const rows = sorted.map((r) => ({
      capturedAt: formatDateTime(r.capturedAt),
      syncedAt: r.syncedAt ? formatDateTime(r.syncedAt) : '',
      station: r.stationCode,
      plot: r.plotName,
      session: r.sessionCode,
      trapCount: r.trapCount,
      newCount: r.newCount ?? '',
      level: RISK_META[r.riskLevel].label,
      verification: VERIFICATION_META[r.verification].label,
      provenance: r.capturedAtSource === 'DEMO_OBSERVATION' ? 'Quan sát lịch sử DEMO (thời điểm do người dùng chọn)' : '',
    }))
    downloadText(toCsv(cols, rows), `giam-sat-dich-hai_${range.from}_${range.to}.csv`)
  }

  const plotChart = useMemo(
    () =>
      (plotCmp.data ?? []).map((p) => ({
        plot: p.plotName,
        current: p.currentCount,
        newInRange: p.newInRange,
        peak: p.peakCount,
      })),
    [plotCmp.data],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Giám sát dịch hại"
        description={`Diễn biến rầy chổng cánh từ ${formatDate(range.from)} đến ${formatDate(range.to)}. Số liệu được tính theo từng phiên sử dụng bẫy để không đếm trùng.`}
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={!sorted.length}>
            <Download /> Xuất CSV
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Rầy đang có trên các tấm bẫy" value={formatNumber(s?.currentTrapTotal)} hint="Ảnh mới nhất của phiên bẫy hiện tại" icon={Bug} tone="orange" loading={stats.isLoading} />
        <StatCard label="Rầy mới ghi nhận trong kỳ" value={formatNumber(s?.newInRange)} hint="Chênh lệch giữa các ảnh liên tiếp" icon={Layers} tone="info" loading={stats.isLoading} />
        <StatCard label="Tổng theo phiên sử dụng bẫy" value={formatNumber(s?.sessionTotal)} hint={s ? `${s.sessions.length} phiên · số lớn nhất mỗi phiên` : undefined} icon={Sigma} tone="success" loading={stats.isLoading} />
        <StatCard
          label="Ảnh đã phân tích"
          value={formatNumber(s?.totalRecords)}
          hint={s ? `${s.verifiedRecords} đã xác minh · ${s.pendingRecords} chờ xác minh` : undefined}
          icon={ScanSearch}
          loading={stats.isLoading}
        />
      </div>

      <div className="rounded-xl border border-dashed bg-card px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
        <strong className="text-foreground">Cách đọc số liệu:</strong> Ảnh bẫy cho biết số rầy <em>đang bám trên tấm bẫy</em> (tích lũy từ lúc thay bẫy). Cộng trực tiếp số
        rầy của nhiều ảnh cùng một tấm bẫy sẽ đếm trùng — vì vậy hệ thống dùng <em>số rầy mới ghi nhận</em> (chênh lệch giữa hai ảnh liên tiếp) và <em>tổng theo phiên bẫy</em>{' '}
        (số lớn nhất của mỗi tấm bẫy) cho thống kê.
      </div>

      <PestTrendCard range={range} farmId={farmId} title="So sánh xu hướng theo trạm" />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>So sánh theo lô sản xuất</CardTitle>
              <CardDescription>Hiện tại, mới ghi nhận trong kỳ và cao nhất trong kỳ (con/bẫy)</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {plotCmp.isLoading ? (
              <ChartSkeleton height={240} />
            ) : plotCmp.isError ? (
              <ErrorState error={plotCmp.error} onRetry={() => plotCmp.refetch()} />
            ) : !plotChart.length ? (
              <EmptyState title="Chưa có lô sản xuất" />
            ) : (
              <>
                <BarsChart
                  data={plotChart}
                  xKey="plot"
                  height={220}
                  series={[
                    { key: 'current', name: 'Trên bẫy hiện tại' },
                    { key: 'newInRange', name: 'Mới ghi nhận trong kỳ' },
                    { key: 'peak', name: 'Cao nhất trong kỳ' },
                  ]}
                />
                <div className="mt-3 divide-y rounded-lg border text-sm">
                  {(plotCmp.data ?? []).map((p) => (
                    <div key={p.plotId} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="font-medium">
                        {p.plotName} <span className="text-xs text-muted-foreground">· {p.stationCount} trạm</span>
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="tabular text-xs text-muted-foreground">
                          {p.hasCurrentData === false ? 'chưa có dữ liệu hiện tại' : `${p.currentCount} hiện tại`} · {p.newInRange} mới · {p.peakCount} cao nhất
                        </span>
                        <RiskBadge level={p.riskLevel} />
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>Số rầy theo phiên sử dụng bẫy</CardTitle>
              <CardDescription>Mỗi phiên tính từ lúc lắp tấm bẫy mới đến khi thay</CardDescription>
            </div>
          </CardHeader>
          {stats.isLoading ? (
            <TableSkeleton rows={4} />
          ) : !s?.sessions.length ? (
            <EmptyState title="Không có phiên bẫy trong kỳ" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Phiên bẫy</TableHead>
                  <TableHead>Thời gian</TableHead>
                  <TableHead className="text-right">Ảnh</TableHead>
                  <TableHead
                    className="text-right whitespace-nowrap"
                    title="Số rầy cao nhất trên tấm bẫy trong phiên, theo các ảnh đã xác minh (không cộng dồn các ảnh)"
                  >
                    Cao nhất trong phiên
                  </TableHead>
                  <TableHead>Mức cao nhất</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {s.sessions.map((x) => (
                  <TableRow key={x.session.id}>
                    <TableCell className="whitespace-nowrap">
                      <p className="text-[13px] font-medium">{x.station?.code}</p>
                      <p className="text-[11px] text-muted-foreground">{x.session.code}</p>
                      {x.session.origin === 'DEMO_HISTORICAL' && <DemoTag className="mt-0.5">Phiên lịch sử DEMO</DemoTag>}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {formatDate(x.session.startedAt)} – {x.session.endedAt ? formatDate(x.session.endedAt) : 'nay'}
                    </TableCell>
                    <TableCell className="tabular text-right">{x.recordCount}</TableCell>
                    <TableCell className="tabular text-right font-semibold">{x.finalCount}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <RiskBadge level={x.peakLevel} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Lịch sử kết quả nhận diện</CardTitle>
            <CardDescription>{records.data ? `${records.data.length} bản ghi trong kỳ` : 'Đang tải…'}</CardDescription>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Select value={stationId} onValueChange={setStationId}>
              <SelectTrigger className="h-8 text-[13px] sm:w-36" aria-label="Lọc trạm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạm</SelectItem>
                {(stations.data ?? []).map((x) => (
                  <SelectItem key={x.station.id} value={x.station.id}>
                    {x.station.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={plotId} onValueChange={setPlotId}>
              <SelectTrigger className="h-8 text-[13px] sm:w-36" aria-label="Lọc lô">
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
            <Select value={verification} onValueChange={setVerification}>
              <SelectTrigger className="h-8 text-[13px] sm:w-40" aria-label="Lọc xác minh">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Mọi trạng thái xác minh</SelectItem>
                {Object.entries(VERIFICATION_META)
                  // Lịch sử giám sát chỉ gồm quan sát đã xác minh (VERIFIED/ADJUSTED)
                  .filter(([k]) => k === 'VERIFIED' || k === 'ADJUSTED')
                  .map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Select value={riskLevel} onValueChange={(v) => setRiskLevel(v as RiskLevel | 'ALL')}>
              <SelectTrigger className="h-8 text-[13px] sm:w-40" aria-label="Lọc mức cảnh báo">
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
        </CardHeader>
        {records.isLoading ? (
          <TableSkeleton cols={7} />
        ) : records.isError ? (
          <ErrorState error={records.error} onRetry={() => records.refetch()} />
        ) : sorted.length === 0 ? (
          <EmptyState title="Không có bản ghi phù hợp" description="Thử thay đổi bộ lọc hoặc khoảng thời gian ở thanh trên cùng." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ảnh</TableHead>
                <SortableHead label="Thời gian chụp" sortKey="capturedAt" current={sortKey} dir={sortDir} onSort={toggle} />
                <SortableHead label="Trạm" sortKey="station" current={sortKey} dir={sortDir} onSort={toggle} />
                <TableHead>Phiên bẫy</TableHead>
                <SortableHead label="Rầy trên bẫy" sortKey="trapCount" current={sortKey} dir={sortDir} onSort={toggle} className="text-right" />
                <SortableHead label="Rầy mới" sortKey="newCount" current={sortKey} dir={sortDir} onSort={toggle} className="text-right" />
                <TableHead>Mức cảnh báo</TableHead>
                <TableHead>Xác minh</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pg.pageItems.map((r) => (
                <TableRow key={r.id} className="cursor-pointer" onClick={() => setViewing(r.detectionId)}>
                  <TableCell>
                    <TrapThumb imageRef={r.imageRef} className="h-10 w-14" />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(r.capturedAt)}
                    {r.capturedAtSource === 'DEMO_OBSERVATION' && (
                      <span title="Quan sát lịch sử DEMO: thời điểm do người dùng chọn, không phải giờ chụp thực tế">
                        <DemoTag className="ml-1.5">DEMO</DemoTag>
                      </span>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {r.syncedAt ? `Đồng bộ ${formatDateTime(r.syncedAt)}` : r.uploadedAt ? `Tải lên ${formatDateTime(r.uploadedAt)}` : ''}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{r.stationCode}</p>
                    <p className="text-xs text-muted-foreground">{r.plotName}</p>
                  </TableCell>
                  <TableCell className="text-xs">{r.sessionCode}</TableCell>
                  <TableCell className="tabular text-right font-semibold">{r.trapCount}</TableCell>
                  <TableCell className="tabular text-right">{r.newCount == null ? <span className="text-muted-foreground">—</span> : `+${r.newCount}`}</TableCell>
                  <TableCell>
                    <RiskBadge level={r.riskLevel} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge meta={VERIFICATION_META[r.verification]} />
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon-sm" aria-label="Xem kết quả">
                      <Eye />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onChange={pg.setPage} />
      </Card>

      <DetectionViewerDialog detectionId={viewing} onOpenChange={(o) => !o && setViewing(undefined)} />
    </div>
  )
}
