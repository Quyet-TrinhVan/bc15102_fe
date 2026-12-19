import { Download, Eye, FileBarChart2, FileText, Lightbulb, Loader2, Printer, Save, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BarsChart } from '@/components/charts/BarsChart'
import { TrendChart } from '@/components/charts/TrendChart'
import { Can } from '@/components/common/Can'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FormField } from '@/components/common/FormField'
import { Logo } from '@/components/common/Illustrations'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { REPORT_TYPE_META } from '@/config/constants'
import { isMockMode } from '@/config/env'
import { useFarms, usePlots, useReports, useStations, useUsers } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { useDateRange, useFarmScope } from '@/hooks/useDateRange'
import { reportService } from '@/services'
import { useCurrentUser } from '@/stores/authStore'
import type { Report, ReportData, ReportParams, ReportType } from '@/types'
import { cn } from '@/utils/cn'
import { formatDate, formatDateTime } from '@/utils/date'
import { downloadBlob, downloadText, toCsv } from '@/utils/file'

const TYPES = Object.keys(REPORT_TYPE_META) as ReportType[]

export default function ReportsPage() {
  const range = useDateRange()
  const scopeFarm = useFarmScope()
  const user = useCurrentUser()
  const farms = useFarms()
  const [params, setParams] = useState<ReportParams>({ type: 'OVERVIEW', farmId: scopeFarm, from: range.from, to: range.to })
  const [formError, setFormError] = useState<string>()
  const [data, setData] = useState<ReportData>()
  const [deleting, setDeleting] = useState<Report>()
  const plots = usePlots(params.farmId ?? undefined)
  const stations = useStations({ farmId: params.farmId ?? undefined })
  const reports = useReports()
  const users = useUsers()

  const preview = useApiMutation((p: ReportParams) => reportService.preview(p), { onSuccess: (d) => setData(d) })
  const generate = useApiMutation((p: ReportParams) => reportService.generate(p), {
    success: (d) => `Đã lưu báo cáo ${d.report.code}`,
    onSuccess: (d) => setData(d),
  })
  const open = useApiMutation((id: string) => reportService.getData(id), { onSuccess: (d) => setData(d) })
  const remove = useApiMutation((r: Report) => reportService.remove(r.id), {
    success: 'Đã xóa báo cáo',
    onSuccess: (_d, r) => {
      setDeleting(undefined)
      if (data?.report.id === r.id) setData(undefined)
    },
  })

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    preview.mutate(params)
  }, [preview, params])

  const set = <K extends keyof ReportParams>(k: K, v: ReportParams[K]) => setParams((p) => ({ ...p, [k]: v }))
  const setFarm = (v: string) => setParams((p) => ({ ...p, farmId: v === 'ALL' ? undefined : v, plotId: undefined, stationId: undefined }))
  const setPlot = (v: string) => setParams((p) => ({ ...p, plotId: v === 'ALL' ? undefined : v, stationId: undefined }))

  const check = () => {
    if (!params.from || !params.to) return setFormError('Vui lòng chọn khoảng thời gian'), false
    if (params.from > params.to) return setFormError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc'), false
    setFormError(undefined)
    return true
  }

  const isPreview = (d?: ReportData) => !!d && (d.report.id === 'preview' || d.report.code === 'XEM-TRUOC')
  // CSV: ở chế độ API tải tệp do máy chủ sinh (RPT-06, có xác thực, UTF-8 BOM) — chỉ cho báo cáo đã lưu.
  // Content-Disposition không được backend expose qua CORS → ưu tiên tên tệp trong report.file (RPT-03/04).
  const download = useApiMutation((r: Report) => reportService.download(r.id, r.file?.fileName), {
    onSuccess: (f) => downloadBlob(f.blob, f.fileName),
  })
  const exportCsv = () => {
    if (!data) return
    if (!isMockMode) {
      if (!isPreview(data)) download.mutate(data.report)
      return
    }
    const csv = toCsv(
      data.table.columns.map((c) => ({ key: c.key, label: c.label })),
      data.table.rows,
    )
    downloadText(csv, `${data.report.code}_${data.params.type.toLowerCase()}_${data.params.from}_${data.params.to}.csv`)
  }
  const creatorName = (d: ReportData) =>
    isPreview(d) ? user?.fullName : (users.data?.find((u) => u.id === d.report.createdBy)?.fullName ?? d.report.createdBy)
  const csvDisabled = !data || (isMockMode ? !data.table.rows.length : isPreview(data))

  const busy = preview.isPending || generate.isPending || open.isPending
  const stationOptions = (stations.data ?? []).filter((s) => !params.plotId || s.station.plotId === params.plotId)

  return (
    <div className="space-y-5">
      <PageHeader
        className="no-print"
        title="Báo cáo"
        description="Tổng hợp số liệu giám sát đã xác minh theo vùng trồng, lô, trạm và khoảng thời gian. Xem trước, lưu báo cáo, in/lưu PDF hoặc tải CSV."
      />

      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <div className="no-print space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Thiết lập báo cáo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <fieldset className="space-y-2">
                <legend className="mb-1.5 text-sm font-medium">Loại báo cáo</legend>
                {TYPES.map((t) => (
                  <label
                    key={t}
                    className={cn(
                      'flex cursor-pointer gap-3 rounded-lg border p-3 transition',
                      params.type === t ? 'border-primary bg-primary-soft/60' : 'hover:bg-muted/50',
                    )}
                  >
                    <input type="radio" name="report-type" className="mt-1 accent-primary" checked={params.type === t} onChange={() => set('type', t)} />
                    <span>
                      <span className="block text-sm font-medium">{REPORT_TYPE_META[t].label}</span>
                      <span className="block text-xs text-muted-foreground">{REPORT_TYPE_META[t].description}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <FormField label="Vườn / vùng trồng">
                <Select value={params.farmId ?? 'ALL'} onValueChange={setFarm}>
                  <SelectTrigger aria-label="Vườn">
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
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Lô">
                  <Select value={params.plotId ?? 'ALL'} onValueChange={setPlot}>
                    <SelectTrigger aria-label="Lô">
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
                </FormField>
                <FormField label="Trạm">
                  <Select value={params.stationId ?? 'ALL'} onValueChange={(v) => set('stationId', v === 'ALL' ? undefined : v)}>
                    <SelectTrigger aria-label="Trạm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Tất cả trạm</SelectItem>
                      {stationOptions.map((s) => (
                        <SelectItem key={s.station.id} value={s.station.id}>
                          {s.station.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Từ ngày" htmlFor="rp-from">
                  <Input id="rp-from" type="date" value={params.from} max={params.to} onChange={(e) => set('from', e.target.value)} />
                </FormField>
                <FormField label="Đến ngày" htmlFor="rp-to">
                  <Input id="rp-to" type="date" value={params.to} min={params.from} onChange={(e) => set('to', e.target.value)} />
                </FormField>
              </div>
              {formError && (
                <p role="alert" className="text-xs text-destructive">
                  {formError}
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row xl:flex-col 2xl:flex-row">
                <Button variant="outline" className="flex-1" disabled={busy} onClick={() => check() && preview.mutate(params)}>
                  {preview.isPending ? <Loader2 className="animate-spin" /> : <Eye />} Xem trước
                </Button>
                <Can permission="report:export">
                  <Button className="flex-1" disabled={busy} onClick={() => check() && generate.mutate(params)}>
                    {generate.isPending ? <Loader2 className="animate-spin" /> : <Save />} Tạo & lưu
                  </Button>
                </Can>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Báo cáo đã lưu</CardTitle>
                <CardDescription>{reports.data ? `${reports.data.length} báo cáo` : 'Đang tải…'}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {reports.isLoading ? (
                <Skeleton className="h-24" />
              ) : reports.isError ? (
                <ErrorState error={reports.error} onRetry={() => reports.refetch()} />
              ) : !reports.data?.length ? (
                <p className="text-[13px] text-muted-foreground">Chưa có báo cáo nào được lưu.</p>
              ) : (
                reports.data.map((r) => (
                  <div
                    key={r.id}
                    className={cn('flex items-center gap-2 rounded-lg border px-3 py-2', data?.report.id === r.id && 'border-primary bg-primary-soft/50')}
                  >
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open.mutate(r.id)} disabled={busy}>
                      <p className="truncate text-[13px] font-medium">{r.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.code} · {formatDate(r.params.from)} – {formatDate(r.params.to)}
                      </p>
                    </button>
                    <Can permission="report:export">
                      <Button variant="ghost" size="icon-sm" aria-label={`Xóa ${r.code}`} className="text-muted-foreground hover:text-destructive" onClick={() => setDeleting(r)}>
                        <Trash2 />
                      </Button>
                    </Can>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0">
          {!data && busy ? (
            <Card className="space-y-4 p-6">
              <Skeleton className="h-8 w-2/3" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20" />
                ))}
              </div>
              <Skeleton className="h-64" />
            </Card>
          ) : !data ? (
            <Card>
              <EmptyState icon={FileBarChart2} title="Chưa có báo cáo" description="Chọn loại báo cáo và phạm vi, sau đó bấm Xem trước." />
            </Card>
          ) : (
            <Card className={cn('print-area relative overflow-hidden', busy && 'opacity-60')}>
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-5 py-3">
                <span className="flex items-center gap-2 text-sm">
                  <FileText className="size-4 text-primary" />
                  {isPreview(data) ? 'Bản xem trước (chưa lưu)' : `Báo cáo đã lưu ${data.report.code}`}
                </span>
                <div className="flex items-center gap-2">
                  {!isMockMode && isPreview(data) && <span className="text-xs text-muted-foreground">Lưu báo cáo để tải CSV</span>}
                  <Button variant="outline" size="sm" onClick={exportCsv} disabled={csvDisabled || download.isPending}>
                    {download.isPending ? <Loader2 className="animate-spin" /> : <Download />} Tải CSV
                  </Button>
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer /> In / Lưu PDF
                  </Button>
                </div>
              </div>

              <div className="space-y-6 p-6">
                <header className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xs font-medium tracking-wide text-primary uppercase">{isPreview(data) ? 'Bản xem trước' : data.report.code}</p>
                    <h2 className="mt-1 text-xl font-semibold tracking-tight">{data.title}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{data.subtitle}</p>
                    <p className="mt-1 text-sm">
                      Phạm vi: <span className="font-medium">{data.scopeLabel}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-xs text-muted-foreground sm:text-right">
                    <Logo className="mb-2 sm:ml-auto" />
                    <p>Lập lúc {formatDateTime(data.generatedAt)}</p>
                    <p>Người lập: {creatorName(data)}</p>
                  </div>
                </header>

                <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {data.kpis.map((k) => (
                    <div key={k.label} className="rounded-lg border px-4 py-3">
                      <p className="text-xs text-muted-foreground">{k.label}</p>
                      <p className="mt-1 text-xl font-semibold tabular">{k.value}</p>
                      {k.hint && <p className="mt-0.5 text-xs text-muted-foreground">{k.hint}</p>}
                    </div>
                  ))}
                </section>

                {data.chart && data.chart.data.length > 0 && (
                  <section>
                    <h3 className="mb-2 text-sm font-semibold">Biểu đồ</h3>
                    {data.chart.kind === 'line' ? (
                      <TrendChart
                        data={data.chart.data}
                        xKey={data.chart.xKey}
                        series={data.chart.series.map((s, i) => ({ ...s, colorIndex: i }))}
                        thresholds={(data.chart.referenceLines ?? []).map((r) => ({ level: r.level, minCount: r.value, label: r.label }))}
                        height={280}
                      />
                    ) : (
                      <BarsChart data={data.chart.data} xKey={data.chart.xKey} series={data.chart.series} height={260} />
                    )}
                  </section>
                )}

                {data.insights.length > 0 && (
                  <section className="rounded-lg border border-secondary/50 bg-secondary/10 p-4">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                      <Lightbulb className="size-4 text-[#8a6a00]" /> Nhận định
                    </h3>
                    <ul className="list-disc space-y-1 pl-5 text-sm">
                      {data.insights.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </section>
                )}

                <section>
                  <h3 className="mb-2 text-sm font-semibold">Bảng số liệu</h3>
                  {data.table.rows.length === 0 ? (
                    <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Không có dữ liệu trong kỳ báo cáo.</p>
                  ) : (
                    <div className="overflow-hidden rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {data.table.columns.map((c) => (
                              <TableHead key={c.key} className={cn(c.align === 'right' && 'text-right', c.align === 'center' && 'text-center')}>
                                {c.label}
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {data.table.rows.map((r, i) => (
                            <TableRow key={i}>
                              {data.table.columns.map((c) => (
                                <TableCell key={c.key} className={cn('text-[13px]', c.align === 'right' && 'tabular text-right', c.align === 'center' && 'text-center')}>
                                  {r[c.key] ?? '—'}
                                </TableCell>
                              ))}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </section>

                <p className="border-t pt-3 text-[11px] text-muted-foreground">
                  {data.disclaimer ??
                    'Báo cáo được lập từ dữ liệu của bản demo AgriGuard AI; chỉ tính kết quả nhận diện đã được người dùng xác minh. Hệ thống không chỉ định loại thuốc, liều lượng hay biện pháp phun thuốc.'}
                </p>
              </div>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title="Xóa báo cáo đã lưu?"
        description={`Báo cáo ${deleting?.code ?? ''} sẽ bị xóa khỏi lịch sử. Dữ liệu giám sát gốc không bị ảnh hưởng.`}
        confirmLabel="Xóa báo cáo"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  )
}
