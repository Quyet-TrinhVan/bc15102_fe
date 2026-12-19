import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Eye,
  History,
  ImagePlus,
  Info,
  Loader2,
  MessageSquarePlus,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { TrendChart } from '@/components/charts/TrendChart'
import { RiskBadge, StatusBadge } from '@/components/common/Badges'
import { Can } from '@/components/common/Can'
import { DetectionCanvas } from '@/components/common/DetectionCanvas'
import { SignedImage } from '@/components/common/SignedImage'
import { FormField } from '@/components/common/FormField'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ALERT_FLOW, ALERT_STATUS_META, JOURNAL_OUTCOME_META, JOURNAL_TYPE_META, VERIFICATION_META } from '@/config/constants'
import { DetectionViewerDialog } from '@/features/detection/components/DetectionViewerDialog'
import { JournalFormDialog } from '@/features/journals/components/JournalFormDialog'
import { useAlert, useSettings, useStation, useUsers } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { alertService } from '@/services'
import { usePermission } from '@/stores/authStore'
import { useBreadcrumbLabel } from '@/stores/breadcrumbStore'
import { ApiError, type Alert, type AlertStatus } from '@/types'
import { inspectionRecommendations } from '@/utils/alertRules'
import { cn } from '@/utils/cn'
import { formatDate, formatDateTime, formatRelative } from '@/utils/date'
import { CurrentCount } from '@/features/stations/components/StationBits'

/** Backend nhận ảnh đính kèm JPEG/PNG (kiểm tra theo nội dung), gửi nguyên bản. */
const ATTACHMENT_TYPES = ['image/jpeg', 'image/png']
const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024
const MAX_ATTACHMENTS = 6

const HISTORY_LABEL: Record<Alert['history'][number]['action'], string> = {
  CREATED: 'Phát sinh cảnh báo',
  ACKNOWLEDGED: 'Tiếp nhận',
  ASSIGNED: 'Giao phụ trách',
  STATUS_CHANGED: 'Đổi trạng thái',
  NOTE: 'Ghi chú',
  ATTACHMENT: 'Đính kèm ảnh',
  JOURNAL_LINKED: 'Liên kết nhật ký',
  UPDATED: 'Cập nhật',
}

function WorkflowSteps({ status }: { status: AlertStatus }) {
  const idx = ALERT_FLOW.indexOf(status)
  return (
    <ol className="grid grid-cols-4 gap-1" aria-label="Tiến trình xử lý">
      {ALERT_FLOW.map((s, i) => {
        const done = i < idx || status === 'RESOLVED'
        const current = i === idx && status !== 'RESOLVED'
        return (
          <li key={s} className="flex flex-col items-center gap-1.5 text-center">
            <div className="flex w-full items-center">
              <div className={cn('h-0.5 flex-1', i === 0 ? 'opacity-0' : i <= idx ? 'bg-primary' : 'bg-border')} />
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                  done && 'border-primary bg-primary text-primary-foreground',
                  current && 'border-primary bg-primary-soft text-primary',
                  !done && !current && 'border-border bg-card text-muted-foreground',
                )}
              >
                {done ? <Check className="size-3.5" /> : i + 1}
              </span>
              <div className={cn('h-0.5 flex-1', i === ALERT_FLOW.length - 1 ? 'opacity-0' : i < idx ? 'bg-primary' : 'bg-border')} />
            </div>
            <span className={cn('text-[12px] leading-tight', current || done ? 'font-medium text-foreground' : 'text-muted-foreground')}>
              {ALERT_STATUS_META[s].label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export default function AlertDetailPage() {
  const { id = '' } = useParams()
  const q = useAlert(id)
  const users = useUsers()
  const settings = useSettings()
  const canManage = usePermission('alert:manage')
  const canAssign = usePermission('alert:assign')
  const [note, setNote] = useState('')
  const [resolveOpen, setResolveOpen] = useState(false)
  const [resolveNote, setResolveNote] = useState('')
  const [resolveError, setResolveError] = useState<string>()
  const [journalOpen, setJournalOpen] = useState(false)
  const [viewDetection, setViewDetection] = useState(false)
  const [showBoxes, setShowBoxes] = useState(true)
  const fileRef = useRef<HTMLInputElement>(null)
  const stationSnap = useStation(q.data?.alert.stationId)
  useBreadcrumbLabel(`/alerts/${id}`, q.data?.alert.code)

  // 409/422 (trạng thái đã đổi ở nơi khác, chuyển trạng thái không hợp lệ...) → đọc lại cảnh báo.
  const onConflict = (e: unknown) => {
    if (e instanceof ApiError && (e.status === 409 || e.status === 422)) void q.refetch()
  }
  const ack = useApiMutation(() => alertService.acknowledge(id), { success: 'Đã tiếp nhận cảnh báo', onError: onConflict })
  const status = useApiMutation((p: { status: AlertStatus; note?: string }) => alertService.updateStatus(id, p), {
    success: (_d, v) => `Đã chuyển sang "${ALERT_STATUS_META[v.status].label}"`,
    onError: onConflict,
    onSuccess: () => {
      setResolveOpen(false)
      setResolveNote('')
    },
  })
  const assign = useApiMutation((userId: string) => alertService.assign(id, userId), { success: 'Đã giao người phụ trách', onError: onConflict })
  const addNote = useApiMutation((n: string) => alertService.addNote(id, n), { success: 'Đã thêm ghi chú', onSuccess: () => setNote('') })
  const attach = useApiMutation((file: File) => alertService.addAttachment(id, file), { success: 'Đã đính kèm ảnh', onError: onConflict })

  const onPickFile = (files: FileList | null) => {
    const f = files?.[0]
    if (fileRef.current) fileRef.current.value = ''
    if (!f) return
    if (!ATTACHMENT_TYPES.includes(f.type)) return void toast.error('Chỉ hỗ trợ ảnh JPEG, PNG')
    if (f.size > ATTACHMENT_MAX_BYTES) return void toast.error('Dung lượng ảnh tối đa 10 MB')
    attach.mutate(f)
  }

  const submitResolve = () => {
    if (resolveNote.trim().length < 5) {
      setResolveError('Vui lòng nhập kết quả xử lý (tối thiểu 5 ký tự)')
      return
    }
    setResolveError(undefined)
    status.mutate({ status: 'RESOLVED', note: resolveNote.trim() })
  }

  if (q.isError)
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
        <div className="pb-8 text-center">
          <Button variant="outline" asChild>
            <Link to="/alerts">
              <ArrowLeft /> Về danh sách cảnh báo
            </Link>
          </Button>
        </div>
      </Card>
    )
  if (q.isLoading || !q.data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )

  const { alert: a, station, plot, farm, detection, image, journals, recentRecords } = q.data
  const assignee = users.data?.find((u) => u.id === a.assigneeId)
  const activeUsers = (users.data ?? []).filter((u) => u.status === 'ACTIVE')
  const busy = ack.isPending || status.isPending
  const thresholds = (settings.data?.thresholds ?? []).filter((t) => t.level !== 'NORMAL')
  const chartData = recentRecords.map((r) => ({
    label: formatDate(r.capturedAt).slice(0, 5),
    count: r.trapCount,
  }))
  const recs = inspectionRecommendations(a.level)
  const history = [...a.history].sort((x, y) => y.at.localeCompare(x.at))
  const userName = (uid?: string | null) => (uid ? (users.data?.find((u) => u.id === uid)?.fullName ?? uid) : 'Hệ thống')
  const current = stationSnap.data

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
        <Link to="/alerts">
          <ArrowLeft /> Danh sách cảnh báo
        </Link>
      </Button>

      <Card>
        <CardContent className="space-y-5 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <RiskBadge level={a.level} size="md" />
                <StatusBadge meta={ALERT_STATUS_META[a.status]} />
                <span className="text-xs text-muted-foreground">{a.code}</span>
              </div>
              <h1 className="text-xl font-semibold tracking-tight">{a.title}</h1>
              <p className="max-w-3xl text-sm text-muted-foreground">{a.message}</p>
              <p className="text-xs text-muted-foreground">
                Phát sinh {formatDateTime(a.createdAt)} ({formatRelative(a.createdAt)}) · cập nhật {formatRelative(a.updatedAt)}
              </p>
            </div>
            {canManage && (
              <div className="flex shrink-0 flex-wrap gap-2">
                {a.status === 'NEW' && (
                  <Button onClick={() => ack.mutate(undefined)} disabled={busy}>
                    {ack.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Tiếp nhận
                  </Button>
                )}
                {a.status === 'ACKNOWLEDGED' && (
                  <Button onClick={() => status.mutate({ status: 'IN_PROGRESS' })} disabled={busy}>
                    {status.isPending ? <Loader2 className="animate-spin" /> : <PlayCircle />} Bắt đầu xử lý
                  </Button>
                )}
                {(a.status === 'ACKNOWLEDGED' || a.status === 'IN_PROGRESS') && (
                  <Button variant={a.status === 'IN_PROGRESS' ? 'default' : 'outline'} onClick={() => setResolveOpen(true)} disabled={busy}>
                    <CheckCircle2 /> Hoàn tất xử lý
                  </Button>
                )}
                {a.status === 'RESOLVED' && (
                  <Button variant="outline" onClick={() => status.mutate({ status: 'IN_PROGRESS', note: 'Mở lại cảnh báo để tiếp tục xử lý.' })} disabled={busy}>
                    <RotateCcw /> Mở lại
                  </Button>
                )}
                <Can permission="journal:write">
                  <Button variant="outline" onClick={() => setJournalOpen(true)}>
                    <ClipboardList /> Tạo nhật ký
                  </Button>
                </Can>
              </div>
            )}
          </div>
          <WorkflowSteps status={a.status} />
          {a.status === 'RESOLVED' && a.resolutionNote && (
            <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
              <p className="font-medium">Kết quả xử lý {a.resolvedAt ? `· ${formatDateTime(a.resolvedAt)}` : ''}</p>
              <p className="mt-0.5">{a.resolutionNote}</p>
            </div>
          )}
          {!canManage && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Info className="size-3.5" /> Vai trò hiện tại chỉ được xem cảnh báo.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Ảnh bằng chứng</CardTitle>
                <CardDescription>
                  {image
                    ? `Chụp ${formatDateTime(image.capturedAt)} · ${image.syncedAt ? `đồng bộ ${formatDateTime(image.syncedAt)}` : `tải lên ${formatDateTime(image.uploadedAt ?? image.createdAt)}`}`
                    : 'Ảnh bẫy làm phát sinh cảnh báo'}
                </CardDescription>
              </div>
              {image && (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setShowBoxes((v) => !v)}>
                    {showBoxes ? 'Ẩn khung nhận diện' : 'Hiện khung nhận diện'}
                  </Button>
                  {detection && (
                    <Button variant="soft" size="sm" onClick={() => setViewDetection(true)}>
                      <Eye /> Chi tiết
                    </Button>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent>
              {image ? (
                <DetectionCanvas imageRef={image.imageRef} boxes={detection?.boxes ?? []} showBoxes={showBoxes} className="aspect-[4/3] rounded-lg" />
              ) : (
                <EmptyState title="Không có ảnh bằng chứng" description="Cảnh báo không gắn với ảnh bẫy." />
              )}
              {detection && (
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <Info2 label="Số rầy đã xác minh" value={`${detection.verifiedCount ?? detection.count} con`} />
                  <Info2 label="Mô hình phát hiện" value={`${detection.rawCount} con`} />
                  <Info2 label="Xác minh" value={<StatusBadge meta={VERIFICATION_META[detection.verification]} />} />
                  <Info2 label="Đối tượng" value={<span className="italic">{detection.scientificName}</span>} />
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Diễn biến tại trạm {station?.code}</CardTitle>
                <CardDescription>Số rầy trên bẫy, 14 ngày trước đến 3 ngày sau thời điểm cảnh báo</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {chartData.length ? (
                <TrendChart data={chartData} series={[{ key: 'count', name: `${station?.code ?? 'Trạm'} — số rầy trên bẫy`, colorIndex: 0 }]} thresholds={thresholds} height={240} />
              ) : (
                <EmptyState title="Chưa có dữ liệu diễn biến" />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Khuyến nghị kiểm tra</CardTitle>
                <CardDescription>Gợi ý quy trình kiểm tra hiện trường theo mức cảnh báo</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <ol className="space-y-2">
                {recs.map((r, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{i + 1}</span>
                    <span className="pt-0.5">{r}</span>
                  </li>
                ))}
              </ol>
              <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                Hệ thống không chỉ định loại thuốc, liều lượng hay biện pháp phun thuốc. Quyết định phòng trừ cần do cán bộ kỹ thuật BVTV đánh giá tại hiện trường.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Thông tin cảnh báo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Row label="Trạm">
                {station ? (
                  <Link to={`/stations/${station.id}`} className="font-medium text-primary hover:underline">
                    {station.code} — {station.name}
                  </Link>
                ) : (
                  '—'
                )}
              </Row>
              <Row label="Lô / Vườn">
                {plot?.name ?? '—'} · {farm?.name ?? '—'}
              </Row>
              <Row label="Số rầy khi phát sinh">
                <span className="font-semibold">{a.pestCount} con/bẫy</span>
              </Row>
              <Row label="Số rầy hiện tại tại trạm">
                {current ? <CurrentCount count={current.latestCount} hasData={current.hasCurrentData} suffix=" con/bẫy" /> : '—'}
              </Row>
              <Row label="Ngưỡng áp dụng">{a.thresholdLabel}</Row>
              <Row label="Người phụ trách">
                {canAssign ? (
                  <Select value={a.assigneeId ?? ''} onValueChange={(v) => assign.mutate(v)} disabled={assign.isPending}>
                    <SelectTrigger className="h-8 w-full sm:w-56" aria-label="Người phụ trách">
                      <SelectValue placeholder="Chọn người phụ trách" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeUsers.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.fullName} · {u.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  (assignee?.fullName ?? <span className="text-muted-foreground">Chưa giao</span>)
                )}
              </Row>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Nhật ký liên quan</CardTitle>
                <CardDescription>{journals.length ? `${journals.length} nhật ký` : 'Chưa có nhật ký nào'}</CardDescription>
              </div>
              <Can permission="journal:write">
                <Button variant="soft" size="sm" onClick={() => setJournalOpen(true)}>
                  <ClipboardList /> Tạo
                </Button>
              </Can>
            </CardHeader>
            <CardContent className="space-y-2">
              {journals.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">Ghi lại hoạt động kiểm tra hiện trường để làm căn cứ đóng cảnh báo.</p>
              ) : (
                journals.map((j) => (
                  <Link key={j.id} to={`/journals?id=${j.id}`} className="block rounded-lg border px-3 py-2 hover:bg-muted/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium">{j.title}</span>
                      <StatusBadge meta={JOURNAL_OUTCOME_META[j.outcome]} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {JOURNAL_TYPE_META[j.type].label} · {formatDateTime(j.performedAt)} · {j.performedBy}
                    </p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Ghi chú & ảnh hiện trường</CardTitle>
                <CardDescription>
                  {a.attachments.length}/{MAX_ATTACHMENTS} ảnh đính kèm
                </CardDescription>
              </div>
              {canManage && (
                <>
                  <input ref={fileRef} type="file" accept={ATTACHMENT_TYPES.join(',')} className="hidden" onChange={(e) => onPickFile(e.target.files)} />
                  <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={attach.isPending || a.attachments.length >= MAX_ATTACHMENTS}>
                    {attach.isPending ? <Loader2 className="animate-spin" /> : <ImagePlus />} Đính kèm
                  </Button>
                </>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {a.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {a.attachments.map((f) => (
                    <a key={f.id} href={f.url ?? f.dataUrl} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer" className="size-20 overflow-hidden rounded-lg border" title={f.name}>
                      <SignedImage imageRef={f.url ?? f.dataUrl} alt={f.name} className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {canManage && (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!note.trim()) return void toast.error('Ghi chú không được để trống')
                    addNote.mutate(note)
                  }}
                >
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú tình hình kiểm tra, trao đổi với người phụ trách..." rows={3} maxLength={500} aria-label="Ghi chú" />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={addNote.isPending || !note.trim()}>
                      {addNote.isPending ? <Loader2 className="animate-spin" /> : <MessageSquarePlus />} Thêm ghi chú
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4" /> Lịch sử xử lý
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-4 border-l pl-5">
                {history.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-card bg-primary ring-1 ring-primary/30" />
                    <p className="text-[13px] font-medium">
                      {HISTORY_LABEL[h.action]}
                      {h.toStatus && h.action !== 'CREATED' && <span className="font-normal text-muted-foreground"> → {ALERT_STATUS_META[h.toStatus].label}</span>}
                    </p>
                    <p className="text-[13px] text-foreground/80">{h.message}</p>
                    <p className="text-xs text-muted-foreground">
                      {userName(h.byUserId)} · {formatDateTime(h.at)}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={resolveOpen} onOpenChange={setResolveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hoàn tất xử lý cảnh báo</DialogTitle>
            <DialogDescription>Ghi nhận kết quả kiểm tra hiện trường trước khi đóng cảnh báo {a.code}.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <FormField label="Kết quả xử lý" htmlFor="resolve-note" required error={resolveError}>
              <Textarea
                id="resolve-note"
                rows={4}
                maxLength={500}
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                placeholder="Ví dụ: Đã kiểm tra lộc non quanh trạm, thay bẫy mới, tiếp tục theo dõi 3 ngày..."
              />
            </FormField>
            {journals.length === 0 && (
              <p className="flex gap-2 rounded-lg bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
                <Info className="mt-0.5 size-3.5 shrink-0" /> Chưa có nhật ký liên kết. Nên tạo nhật ký kiểm tra để lưu vết hoạt động tại hiện trường.
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveOpen(false)}>
              Hủy
            </Button>
            <Button onClick={submitResolve} disabled={status.isPending}>
              {status.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Đóng cảnh báo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <JournalFormDialog
        open={journalOpen}
        onOpenChange={setJournalOpen}
        defaults={{
          type: 'PEST_INSPECTION',
          title: `Kiểm tra hiện trường theo cảnh báo ${a.code}`,
          farmId: a.farmId,
          plotId: a.plotId,
          stationId: a.stationId,
          alertId: a.id,
          content: `Kiểm tra lộc non và tấm bẫy tại ${station?.code ?? 'trạm'} sau cảnh báo ${a.pestCount} con/bẫy.`,
        }}
      />
      {detection && <DetectionViewerDialog detectionId={viewDetection ? detection.id : undefined} onOpenChange={(o) => !o && setViewDetection(false)} />}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="sm:text-right">{children}</span>
    </div>
  )
}

function Info2({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-muted/60 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-0.5 truncate font-medium">{value}</div>
    </div>
  )
}
