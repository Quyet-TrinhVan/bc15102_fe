import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, Loader2, Plus, RefreshCcw, Save, Square, Trash2, Wrench } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { RiskBadge, StatusBadge, Badge } from '@/components/common/Badges'
import { Can } from '@/components/common/Can'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { TrapThumb } from '@/components/common/DetectionCanvas'
import { FormField } from '@/components/common/FormField'
import { Pagination } from '@/components/common/Pagination'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CAPTURE_FREQUENCY_META, MAINTENANCE_TYPE_META, VERIFICATION_META } from '@/config/constants'
import { useDetections, useRecords, useStationConfig, useStationImages, useStationMaintenance, useStationSessions } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { usePagination } from '@/hooks/usePagination'
import { stationService } from '@/services'
import { useCurrentUser, usePermission } from '@/stores/authStore'
import type { CaptureFrequency, MaintenanceType, StationSnapshot, TrapSession, VerificationStatus } from '@/types'
import { TrapSessionDialog } from './TrapSessionDialogs'
import { formatDate, formatDateTime, fromLocalInputValue, toLocalInputValue } from '@/utils/date'

/* ---------------- Lịch sử hình ảnh ---------------- */
export function ImagesTab({ stationId, onOpenDetection }: { stationId: string; onOpenDetection: (id: string) => void }) {
  const images = useStationImages(stationId)
  const records = useRecords({ stationId })
  const sessionsQ = useStationSessions(stationId)
  const [session, setSession] = useState('ALL')
  const recByImage = useMemo(() => new Map((records.data ?? []).map((r) => [r.imageId, r])), [records.data])
  // STA-09 trả mọi ảnh của trạm (kể cả chưa xác minh/bị loại) — hiển thị kèm trạng thái xác minh.
  const list = (images.data ?? []).filter((i) => session === 'ALL' || i.trapSessionId === session)
  const sessions = (sessionsQ.data ?? []).map((s) => [s.session.id, s.session.code] as const)
  const pg = usePagination(list, 12, session)
  if (images.isError) return <ErrorState error={images.error} onRetry={() => images.refetch()} />
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Lịch sử hình ảnh bẫy</CardTitle>
          <CardDescription>{list.length} ảnh · nhấn vào ảnh để xem kết quả nhận diện</CardDescription>
        </div>
        <NativeSelect value={session} onChange={(e) => setSession(e.target.value)} className="h-8 w-auto text-[13px]" aria-label="Lọc theo phiên bẫy">
          <option value="ALL">Tất cả phiên bẫy</option>
          {sessions.map(([id, code]) => (
            <option key={id} value={id}>
              {code}
            </option>
          ))}
        </NativeSelect>
      </CardHeader>
      <CardContent>
        {images.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[4/3]" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <EmptyState title="Chưa có ảnh" description="Ảnh xuất hiện sau khi được tải lên hoặc chọn từ ảnh mẫu tại trang Nhận diện AI." />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {pg.pageItems.map((img) => {
              const r = recByImage.get(img.id)
              const detId = img.detectionId ?? r?.detectionId
              const ver = (img.verification ?? r?.verification) as VerificationStatus | undefined
              return (
                <button
                  key={img.id}
                  type="button"
                  disabled={!detId}
                  onClick={() => detId && onOpenDetection(detId)}
                  className="group overflow-hidden rounded-lg border text-left transition hover:border-primary/40 hover:shadow-sm disabled:cursor-default"
                >
                  <div className="relative">
                    <TrapThumb imageRef={img.imageRef} className="aspect-[4/3] rounded-none" />
                    {r && <span className="tabular absolute top-1 right-1 rounded bg-black/65 px-1.5 text-[11px] leading-5 font-semibold text-white">{r.trapCount}</span>}
                  </div>
                  <div className="space-y-0.5 p-1.5">
                    <p className="text-[11px] font-medium">Chụp {formatDateTime(img.capturedAt)}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {img.syncedAt ? `Đồng bộ ${formatDateTime(img.syncedAt)}` : `Tải lên ${formatDateTime(img.uploadedAt ?? img.createdAt)}`}
                    </p>
                    {ver && <StatusBadge meta={VERIFICATION_META[ver]} />}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </CardContent>
      <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onChange={pg.setPage} />
    </Card>
  )
}

/* ---------------- Kết quả nhận diện AI ---------------- */
export function DetectionsTab({ stationId, onOpenDetection }: { stationId: string; onOpenDetection: (id: string) => void }) {
  const [verification, setVerification] = useState<VerificationStatus | 'ALL'>('ALL')
  // DET-05: bỏ tham số hoặc 'ALL' = VERIFIED/ADJUSTED/REJECTED; nháp PENDING chỉ trả khi lọc verification=PENDING.
  const q = useDetections({ stationId, verification })
  const list = q.data ?? []
  const pg = usePagination(list, 10, verification)
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div>
          <CardTitle>Kết quả nhận diện AI</CardTitle>
          <CardDescription>Độ tin cậy là giá trị mô hình trả về cho từng khung — không phải độ chính xác đã kiểm chứng của mô hình</CardDescription>
        </div>
        <NativeSelect value={verification} onChange={(e) => setVerification(e.target.value as VerificationStatus | 'ALL')} className="h-8 w-auto text-[13px]" aria-label="Lọc trạng thái xác minh">
          <option value="ALL">Mọi trạng thái xác minh</option>
          {Object.entries(VERIFICATION_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </NativeSelect>
      </CardHeader>
      {q.isLoading ? (
        <TableSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title="Không có kết quả phù hợp" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ảnh</TableHead>
              <TableHead>Thời gian chụp</TableHead>
              <TableHead className="text-right">Số rầy</TableHead>
              <TableHead className="text-right">Độ tin cậy TB</TableHead>
              <TableHead>Mức</TableHead>
              <TableHead>Xác minh</TableHead>
              <TableHead>Nguồn</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.pageItems.map((d) => (
              <TableRow key={d.detection.id} className="cursor-pointer" onClick={() => onOpenDetection(d.detection.id)}>
                <TableCell>
                  <TrapThumb imageRef={d.image.imageRef} className="h-10 w-14" />
                </TableCell>
                <TableCell className="whitespace-nowrap">{formatDateTime(d.image.capturedAt)}</TableCell>
                <TableCell className="tabular text-right font-semibold">
                  {d.detection.verification === 'REJECTED' ? (
                    <span className="text-xs font-normal text-muted-foreground">Bị loại</span>
                  ) : d.detection.verifiedCount != null ? (
                    d.detection.verifiedCount
                  ) : (
                    <span>
                      {d.detection.rawCount}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">(chưa xác minh)</span>
                    </span>
                  )}
                  {d.detection.verifiedCount != null && d.detection.rawCount !== d.detection.verifiedCount && (
                    <span className="ml-1 text-xs font-normal text-muted-foreground">(AI: {d.detection.rawCount})</span>
                  )}
                </TableCell>
                <TableCell className="tabular text-right">{d.detection.rawCount > 0 ? `${Math.round(d.detection.avgConfidence * 100)}%` : '—'}</TableCell>
                <TableCell>{d.record ? <RiskBadge level={d.record.riskLevel} /> : '—'}</TableCell>
                <TableCell>
                  <StatusBadge meta={VERIFICATION_META[d.detection.verification]} />
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {d.image.source === 'STATION' ? 'Trạm tự chụp' : d.image.source === 'UPLOAD' ? 'Tải lên' : 'Ảnh mẫu'}
                </TableCell>
                <TableCell>
                  <Button variant="ghost" size="icon-sm" aria-label="Xem">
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
  )
}

/* ---------------- Lịch sử thay bẫy ---------------- */
export function TrapSessionsTab({ stationId, stationCode, onReplaceTrap }: { stationId: string; stationCode: string; onReplaceTrap: () => void }) {
  const q = useStationSessions(stationId)
  const [action, setAction] = useState<{ mode: 'replace' | 'close'; session?: TrapSession } | null>(null)
  const canStation = usePermission('station:write')
  const active = q.data?.find((s) => s.session.status === 'ACTIVE')?.session
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div>
          <CardTitle>Lịch sử thay bẫy (phiên sử dụng bẫy)</CardTitle>
          <CardDescription>Mỗi lần thay tấm bẫy tạo một phiên mới; số rầy trên bẫy được đếm lại từ 0, không cộng giữa các phiên.</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          {canStation && (
            <Button size="sm" onClick={() => setAction({ mode: 'replace', session: active })}>
              <RefreshCcw /> Thay tấm bẫy
            </Button>
          )}
          <Can permission="journal:write">
            <Button size="sm" variant="outline" onClick={onReplaceTrap}>
              <Plus /> Ghi nhật ký thay bẫy
            </Button>
          </Can>
        </div>
      </CardHeader>
      {q.isLoading ? (
        <TableSkeleton rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState title="Chưa có phiên bẫy" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mã phiên</TableHead>
              <TableHead>Bắt đầu</TableHead>
              <TableHead>Kết thúc</TableHead>
              <TableHead className="text-right">Số ngày</TableHead>
              <TableHead className="text-right">Số ảnh</TableHead>
              <TableHead className="text-right">Rầy cuối phiên</TableHead>
              <TableHead>Mức cao nhất</TableHead>
              <TableHead>Trạng thái</TableHead>
              {canStation && <TableHead className="w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {q.data.map((s) => (
              <TableRow key={s.session.id}>
                <TableCell className="font-medium">{s.session.code}</TableCell>
                <TableCell className="whitespace-nowrap">{formatDateTime(s.session.startedAt)}</TableCell>
                <TableCell className="whitespace-nowrap">{s.session.endedAt ? formatDateTime(s.session.endedAt) : '—'}</TableCell>
                <TableCell className="tabular text-right">{s.days}</TableCell>
                <TableCell className="tabular text-right">{s.recordCount}</TableCell>
                <TableCell className="tabular text-right font-semibold">{s.recordCount ? s.finalCount : '—'}</TableCell>
                <TableCell>{s.recordCount ? <RiskBadge level={s.peakLevel} /> : <span className="text-xs text-muted-foreground">Chưa có ảnh</span>}</TableCell>
                <TableCell>
                  {s.session.status === 'ACTIVE' ? <Badge tone="success" dot>Đang sử dụng</Badge> : <Badge tone="neutral">Đã kết thúc</Badge>}
                </TableCell>
                {canStation && (
                  <TableCell>
                    {s.session.status === 'ACTIVE' && (
                      <Button variant="ghost" size="icon-sm" aria-label={`Kết thúc phiên ${s.session.code}`} title="Kết thúc phiên" onClick={() => setAction({ mode: 'close', session: s.session })}>
                        <Square className="text-destructive" />
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <TrapSessionDialog
        mode={action?.mode ?? 'replace'}
        open={!!action}
        onOpenChange={(o) => !o && setAction(null)}
        stationId={stationId}
        stationCode={stationCode}
        session={action?.session}
      />
    </Card>
  )
}

/* ---------------- Bảo trì ---------------- */
const maintSchema = z.object({
  type: z.enum(['INSTALLATION', 'CAMERA_CLEANING', 'BATTERY', 'FIRMWARE', 'REPAIR', 'INSPECTION']),
  title: z.string().trim().min(3, 'Vui lòng nhập tiêu đề').max(120),
  description: z.string().trim().min(3, 'Vui lòng mô tả công việc').max(500),
  performedAt: z
    .string()
    .min(1, 'Chọn thời gian')
    .refine((v) => new Date(v).getTime() <= Date.now() + 5 * 60_000, 'Không được ở tương lai'),
  performedBy: z.string().trim().min(2, 'Nhập người thực hiện'),
  result: z.enum(['OK', 'NEEDS_FOLLOW_UP']),
})

export function MaintenanceTab({ stationId }: { stationId: string }) {
  const q = useStationMaintenance(stationId)
  const user = useCurrentUser()
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const form = useForm<z.infer<typeof maintSchema>>({ resolver: zodResolver(maintSchema) })
  const add = useApiMutation((v: z.infer<typeof maintSchema>) => stationService.addMaintenance({ ...v, stationId, type: v.type as MaintenanceType, performedAt: fromLocalInputValue(v.performedAt) }), {
    success: 'Đã ghi nhận bảo trì',
    onSuccess: () => setOpen(false),
  })
  const remove = useApiMutation((id: string) => stationService.removeMaintenance(id), { success: 'Đã xóa bản ghi bảo trì', onSettled: () => setDeleting(null) })
  const canWrite = usePermission('maintenance:write')
  const err = form.formState.errors
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div>
          <CardTitle>Lịch sử bảo trì</CardTitle>
          <CardDescription>Lắp đặt, vệ sinh camera, pin, firmware, sửa chữa · ghi lịch sử, không thay đổi trạng thái thiết bị</CardDescription>
        </div>
        {canWrite && (
          <Button
            size="sm"
            onClick={() => {
              form.reset({ type: 'INSPECTION', title: '', description: '', performedAt: toLocalInputValue(), performedBy: user?.fullName ?? '', result: 'OK' })
              setOpen(true)
            }}
          >
            <Wrench /> Ghi nhận bảo trì
          </Button>
        )}
      </CardHeader>
      {q.isLoading ? (
        <TableSkeleton rows={3} />
      ) : !q.data?.length ? (
        <EmptyState title="Chưa có lịch sử bảo trì" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thời gian</TableHead>
              <TableHead>Loại</TableHead>
              <TableHead>Nội dung</TableHead>
              <TableHead>Người thực hiện</TableHead>
              <TableHead>Kết quả</TableHead>
              {canWrite && <TableHead className="w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {q.data.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="whitespace-nowrap">{formatDateTime(m.performedAt)}</TableCell>
                <TableCell>
                  <Badge tone="info">{MAINTENANCE_TYPE_META[m.type]}</Badge>
                </TableCell>
                <TableCell>
                  <p className="font-medium">{m.title}</p>
                  <p className="text-xs text-muted-foreground">{m.description}</p>
                </TableCell>
                <TableCell>{m.performedBy}</TableCell>
                <TableCell>{m.result === 'OK' ? <Badge tone="success" dot>Đạt</Badge> : <Badge tone="warning" dot>Cần theo dõi</Badge>}</TableCell>
                {canWrite && (
                  <TableCell>
                    <Button variant="ghost" size="icon-sm" aria-label="Xóa" onClick={() => setDeleting(m.id)}>
                      <Trash2 className="text-destructive" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ghi nhận bảo trì thiết bị</DialogTitle>
            <DialogDescription>Thông tin bảo trì được lưu vào lịch sử trạm. Trạng thái thiết bị, pin và thời điểm đồng bộ không thay đổi (chưa có dữ liệu từ thiết bị thật).</DialogDescription>
          </DialogHeader>
          <form noValidate className="contents" onSubmit={form.handleSubmit((v) => add.mutate(v))}>
            <DialogBody className="grid gap-4 sm:grid-cols-2">
              <FormField label="Loại bảo trì" htmlFor="m-type" required>
                <NativeSelect id="m-type" {...form.register('type')}>
                  {Object.entries(MAINTENANCE_TYPE_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField label="Thời gian" htmlFor="m-at" required error={err.performedAt?.message}>
                <Input id="m-at" type="datetime-local" {...form.register('performedAt')} />
              </FormField>
              <FormField label="Tiêu đề" htmlFor="m-title" required error={err.title?.message} className="sm:col-span-2">
                <Input id="m-title" {...form.register('title')} aria-invalid={!!err.title} />
              </FormField>
              <FormField label="Mô tả" htmlFor="m-desc" required error={err.description?.message} className="sm:col-span-2">
                <Textarea id="m-desc" rows={3} {...form.register('description')} aria-invalid={!!err.description} />
              </FormField>
              <FormField label="Người thực hiện" htmlFor="m-by" required error={err.performedBy?.message}>
                <Input id="m-by" {...form.register('performedBy')} />
              </FormField>
              <FormField label="Kết quả" htmlFor="m-result" required>
                <NativeSelect id="m-result" {...form.register('result')}>
                  <option value="OK">Đạt</option>
                  <option value="NEEDS_FOLLOW_UP">Cần theo dõi</option>
                </NativeSelect>
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={add.isPending}>
                {add.isPending && <Loader2 className="animate-spin" />} Lưu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Xóa bản ghi bảo trì?"
        destructive
        confirmLabel="Xóa"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </Card>
  )
}

/* ---------------- Cấu hình ---------------- */
const cfgSchema = z.object({
  deviceCode: z.string().trim().min(3, 'Vui lòng nhập mã thiết bị'),
  firmwareVersion: z.string().trim().max(64, 'Tối đa 64 ký tự'),
  installPosition: z.string().trim().min(3, 'Vui lòng nhập vị trí lắp đặt'),
  // null/trống = chưa ghi nhận (không bịa giá trị)
  poleHeightM: z.number({ error: 'Không hợp lệ' }).min(1.5, 'Cọc trạm điều chỉnh 1,5–2,5 m').max(2.5, 'Cọc trạm điều chỉnh 1,5–2,5 m').nullable(),
  captureTimes: z
    .string()
    .trim()
    .min(1, 'Nhập ít nhất một giờ chụp')
    .refine((v) => v.split(',').every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t.trim())), 'Định dạng HH:mm, phân tách bằng dấu phẩy'),
  captureFrequency: z.enum(['DAILY', 'TWICE_DAILY', 'EVERY_12H', 'EVERY_6H']),
  flashEnabled: z.boolean(),
  syncMethod: z.string().trim().min(3),
})

export function ConfigTab({ snap }: { snap: StationSnapshot }) {
  const q = useStationConfig(snap.station.id)
  const canWrite = usePermission('station:write')
  const form = useForm<z.infer<typeof cfgSchema>>({ resolver: zodResolver(cfgSchema) })
  useEffect(() => {
    if (q.data) form.reset({ ...q.data, firmwareVersion: q.data.firmwareVersion ?? '', poleHeightM: q.data.poleHeightM, captureTimes: q.data.captureTimes.join(', ') })
  }, [q.data, form])
  const save = useApiMutation(
    (v: z.infer<typeof cfgSchema>) =>
      stationService.updateConfiguration(snap.station.id, {
        ...v,
        firmwareVersion: v.firmwareVersion || null,
        poleHeightM: v.poleHeightM ?? null,
        captureFrequency: v.captureFrequency as CaptureFrequency,
        captureTimes: v.captureTimes.split(',').map((t) => t.trim()).sort(),
      }),
    { success: 'Đã lưu cấu hình trạm' },
  )
  const err = form.formState.errors
  if (q.isLoading) return <Skeleton className="h-80 rounded-xl" />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Cấu hình trạm</CardTitle>
          <CardDescription>
            Cập nhật lần cuối {formatDateTime(q.data?.updatedAt)}
            {!canWrite && ' · Bạn chỉ có quyền xem'}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <p className="mb-4 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
          Đây là cấu hình mong muốn lưu trên máy chủ. Bản demo chưa kết nối thiết bị ESP32 thật nên cấu hình chưa được gửi xuống và chưa có xác nhận từ thiết bị.
        </p>
        <form noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          <fieldset disabled={!canWrite} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Mã thiết bị" htmlFor="c-dev" required error={err.deviceCode?.message}>
              <Input id="c-dev" {...form.register('deviceCode')} />
            </FormField>
            <FormField label="Phiên bản firmware" htmlFor="c-fw" error={err.firmwareVersion?.message} hint="Bỏ trống nếu chưa ghi nhận">
              <Input id="c-fw" placeholder="Chưa có dữ liệu" {...form.register('firmwareVersion')} />
            </FormField>
            <FormField label="Chiều cao cọc (m)" htmlFor="c-h" error={err.poleHeightM?.message} hint="Bỏ trống nếu chưa ghi nhận">
              <Input
                id="c-h"
                type="number"
                step="0.1"
                placeholder="Chưa có dữ liệu"
                {...form.register('poleHeightM', { setValueAs: (v: string) => (v === '' || v == null ? null : Number(v)) })}
              />
            </FormField>
            <FormField label="Vị trí lắp đặt" htmlFor="c-pos" required error={err.installPosition?.message} className="sm:col-span-2 lg:col-span-3">
              <Input id="c-pos" {...form.register('installPosition')} />
            </FormField>
            <FormField label="Lịch chụp ảnh" htmlFor="c-times" required error={err.captureTimes?.message} hint="vd: 07:00, 16:00">
              <Input id="c-times" {...form.register('captureTimes')} />
            </FormField>
            <FormField label="Tần suất chụp" htmlFor="c-freq" required>
              <NativeSelect id="c-freq" {...form.register('captureFrequency')}>
                {Object.entries(CAPTURE_FREQUENCY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Phương thức đồng bộ" htmlFor="c-sync" required>
              <Input id="c-sync" {...form.register('syncMethod')} />
            </FormField>
            <FormField label="Mã phiên sử dụng tấm bẫy" htmlFor="c-ts" hint="Tạo mới khi thay tấm bẫy (tab Lịch sử thay bẫy hoặc Nhật ký)">
              <Input id="c-ts" value={snap.currentSession?.code ?? '—'} readOnly disabled />
            </FormField>
            <FormField label="Ngày thay bẫy gần nhất" htmlFor="c-last">
              <Input id="c-last" value={formatDate(snap.currentSession?.startedAt)} readOnly disabled />
            </FormField>
            <div className="flex items-center gap-2 pt-6">
              <Checkbox id="c-flash" checked={form.watch('flashEnabled')} onCheckedChange={(v) => form.setValue('flashEnabled', v === true, { shouldDirty: true })} />
              <label htmlFor="c-flash" className="text-sm">
                Bật đèn chớp bù sáng khi chụp
              </label>
            </div>
          </fieldset>
          {canWrite && (
            <div className="mt-5 flex justify-end">
              <Button type="submit" disabled={save.isPending || !form.formState.isDirty}>
                {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Lưu cấu hình
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
