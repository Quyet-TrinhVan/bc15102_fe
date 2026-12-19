import { Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import { TrendChart } from '@/components/charts/TrendChart'
import { seriesColor } from '@/components/charts/palette'
import { ChartSkeleton, EmptyState, ErrorState } from '@/components/common/States'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePlots, useStations, useTrend } from '@/hooks/queries'
import type { TrendMetric } from '@/services'
import type { DateRange, Granularity } from '@/types'
import { cn } from '@/utils/cn'

/**
 * Biểu đồ xu hướng số lượng rầy — dùng chung cho Dashboard và màn hình Giám sát dịch hại.
 * Lọc theo vườn (toàn cục), lô, trạm; chuyển ngày/tuần/tháng; chuyển chỉ số trên bẫy / mới ghi nhận.
 */
export function PestTrendCard({
  range,
  farmId,
  title = 'Xu hướng số lượng rầy chổng cánh',
  height = 300,
  className,
  defaultGranularity = 'day',
  stationIds,
}: {
  range: DateRange
  farmId?: string
  title?: string
  height?: number
  className?: string
  defaultGranularity?: Granularity
  stationIds?: string[]
}) {
  const [granularity, setGranularity] = useState<Granularity>(defaultGranularity)
  const [metric, setMetric] = useState<TrendMetric>('trap')
  const [plotId, setPlotId] = useState('ALL')
  const [hidden, setHidden] = useState<string[]>([])
  const plots = usePlots(farmId)
  const allStations = useStations()
  const effectivePlot = plotId !== 'ALL' && plots.data?.some((p) => p.id === plotId) ? plotId : undefined

  const query = useTrend({
    granularity,
    metric,
    from: range.from,
    to: range.to,
    farmId,
    plotId: effectivePlot,
    stationIds,
  })

  const colorIndex = useMemo(() => {
    const m = new Map<string, number>()
    ;(allStations.data ?? []).forEach((s, i) => m.set(s.station.id, i))
    return m
  }, [allStations.data])

  const series = (query.data?.series ?? [])
    .filter((s) => !hidden.includes(s.id))
    .map((s) => ({ key: s.id, name: `${s.code} — ${s.name}`, colorIndex: colorIndex.get(s.id) ?? 0 }))
  const hasData = query.data?.points.some((p) => series.some((s) => typeof p[s.key] === 'number'))

  return (
    <Card className={className}>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>
            {metric === 'trap' ? 'Số rầy đang có trên tấm bẫy (con/bẫy)' : 'Số rầy mới ghi nhận giữa các ảnh liên tiếp'} · chỉ tính kết quả đã xác minh · đường nét đứt là ngưỡng cảnh báo
          </CardDescription>
        </div>
        <Tabs value={granularity} onValueChange={(v) => setGranularity(v as Granularity)}>
          <TabsList className="h-9">
            <TabsTrigger value="day" className="h-7">
              Ngày
            </TabsTrigger>
            <TabsTrigger value="week" className="h-7">
              Tuần
            </TabsTrigger>
            <TabsTrigger value="month" className="h-7">
              Tháng
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Select value={metric} onValueChange={(v) => setMetric(v as TrendMetric)}>
            <SelectTrigger className="h-8 w-auto min-w-[170px] text-[13px]" aria-label="Chỉ số">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="trap">Số rầy trên bẫy</SelectItem>
              <SelectItem value="new">Số rầy mới ghi nhận</SelectItem>
            </SelectContent>
          </Select>
          {!stationIds && (
          <Select value={effectivePlot ?? 'ALL'} onValueChange={setPlotId}>
            <SelectTrigger className="h-8 w-auto min-w-[150px] text-[13px]" aria-label="Lô sản xuất">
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
          )}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="So sánh trạm">
            {(query.data?.series ?? []).map((s) => {
              const on = !hidden.includes(s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setHidden((h) => (on ? [...h, s.id] : h.filter((x) => x !== s.id)))}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition',
                    on ? 'bg-card' : 'bg-muted text-muted-foreground line-through opacity-70',
                  )}
                >
                  <span className="h-0.5 w-3 rounded" style={{ backgroundColor: seriesColor(colorIndex.get(s.id) ?? 0) }} />
                  {s.code}
                </button>
              )
            })}
          </div>
        </div>
        {query.isLoading ? (
          <ChartSkeleton height={height} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : !hasData ? (
          <EmptyState title="Không có dữ liệu trong khoảng thời gian đã chọn" description="Thử mở rộng khoảng thời gian hoặc chọn trạm khác." />
        ) : (
          <TrendChart data={query.data?.points ?? []} series={series} thresholds={metric === 'trap' ? query.data?.thresholds : []} height={height} />
        )}
        {query.data && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {query.data.note}
              {query.data.thresholdsDemoDefault && ' Ngưỡng cảnh báo đang là giá trị mặc định của bản demo, chưa được chuyên gia xác nhận.'}
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  )
}
