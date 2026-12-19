import {
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Columns2,
  Eye,
  EyeOff,
  ImageIcon,
  Info,
  Loader2,
  Minus,
  MousePointerClick,
  Percent,
  Plus,
  RotateCcw,
  ScanSearch,
  SquareDashed,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { DemoTag, RiskBadge, StatusBadge } from '@/components/common/Badges'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DetectionCanvas, TrapThumb } from '@/components/common/DetectionCanvas'
import { FormField } from '@/components/common/FormField'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DETECTION_TARGET, VERIFICATION_META } from '@/config/constants'
import { CurrentCount } from '@/features/stations/components/StationBits'
import { useDetection, useSampleImages, useSettings, useStations } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { detectionService, type SampleImage } from '@/services'
import { usePermission } from '@/stores/authStore'
import { ApiError, type AnalyzeImageResult, type BoundingBox, type SaveDetectionResult } from '@/types'
import { cn } from '@/utils/cn'
import { LOCAL_BOX_PREFIX, countAccepted, inferVerification, isLocalBox, toBoxInputs } from '@/utils/detectionBoxes'
import { formatDateTime, fromVNInputValue } from '@/utils/date'
import { errorMessage } from '@/utils/errors'
import { formatBytes } from '@/utils/format'
import { uid } from '@/utils/random'
import { levelForCount, thresholdRangeLabel } from '@/utils/risk'

/** Backend DET-02 nhận JPEG/PNG (kiểm tra theo nội dung), tối đa 10 MB. Ảnh gửi nguyên bản, không nén lại. */
const DETECTION_IMAGE_TYPES = ['image/jpeg', 'image/png']
const DETECTION_MAX_BYTES = 10 * 1024 * 1024

type Source = { kind: 'sample'; sample: SampleImage } | { kind: 'upload'; file: File; previewUrl: string }
/** Trạng thái luồng nhận diện — không có tiến trình giả: chỉ hiển thị thời gian thực đã chờ máy chủ. */
type Phase = 'idle' | 'selected' | 'analyzing' | 'result' | 'saved'

function describeError(e: unknown) {
  const msg = errorMessage(e)
  if (e instanceof ApiError && e.requestId) return `${msg} (mã yêu cầu: ${e.requestId})`
  return msg
}

function ElapsedTimer({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return <span className="tabular">{Math.max(0, Math.round((now - since) / 1000))} giây</span>
}

export default function DetectionPage() {
  const [params] = useSearchParams()
  const stations = useStations()
  const samples = useSampleImages()
  const settings = useSettings()
  const canRun = usePermission('detection:run')
  const canVerify = usePermission('detection:verify')
  const [stationId, setStationId] = useState(params.get('station') ?? '')
  const [capturedAtLocal, setCapturedAtLocal] = useState('')
  const [source, setSource] = useState<Source | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [startedAt, setStartedAt] = useState(0)
  const [result, setResult] = useState<AnalyzeImageResult | null>(null)
  const [boxes, setBoxes] = useState<BoundingBox[]>([])
  const [saved, setSaved] = useState<SaveDetectionResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [showBoxes, setShowBoxes] = useState(true)
  const [showConf, setShowConf] = useState(true)
  const [view, setView] = useState<'compare' | 'original' | 'result' | 'annotated'>('compare')
  const [editMode, setEditMode] = useState<'none' | 'toggle' | 'draw'>('none')
  const [note, setNote] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const inFlight = useRef(false)

  // Đọc lại kết quả qua DET-06 để URL ảnh ký ngắn hạn được làm mới khi hết hạn.
  const live = useDetection(result && !discardOpen ? result.detection.id : undefined)
  const liveImageRef = live.data?.image.imageRef ?? result?.image.imageRef ?? ''
  const annotatedRef = (live.data?.detection ?? saved?.detection ?? result?.detection)?.annotatedImageRef ?? null

  useEffect(() => {
    if (!stationId && stations.data?.[0]) setStationId(stations.data[0].station.id)
  }, [stationId, stations.data])

  // Thu hồi object URL xem trước khi đổi ảnh / rời trang.
  const previewUrl = source?.kind === 'upload' ? source.previewUrl : null
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl],
  )
  // Ngừng chờ request khi rời trang (máy chủ vẫn có thể hoàn tất và lưu kết quả nháp PENDING).
  useEffect(() => () => abortRef.current?.abort(), [])

  // Backend là nguồn quyết định (GET /settings, chỉ đọc): chế độ quan sát lịch sử DEMO.
  const historical = settings.data?.demoHistoricalObservations === true
  const timeLabel = historical ? 'Thời điểm quan sát' : 'Thời điểm chụp'
  const thresholds = settings.data?.thresholds ?? []
  const count = countAccepted(boxes)
  const level = levelForCount(count, thresholds)
  // Cùng quy tắc với backend: ADJUSTED khi có khung MODEL bị loại hoặc có khung thủ công.
  const edited = useMemo(() => inferVerification(boxes) === 'ADJUSTED', [boxes])
  const station = stations.data?.find((s) => s.station.id === stationId)
  const previewRef = source?.kind === 'sample' ? source.sample.imageRef : (source?.previewUrl ?? '')
  const simulated = result?.detection.mode === 'SIMULATED'
  const busy = phase === 'analyzing'
  const locked = phase === 'analyzing' || phase === 'result' || phase === 'saved'

  const clearResult = () => {
    setResult(null)
    setBoxes([])
    setSaved(null)
    setError(null)
    setNote('')
    setEditMode('none')
    setZoom(1)
  }
  /** "Phân tích ảnh khác": về trạng thái mặc định, gồm cả thời điểm đã chọn (không giữ giá trị cũ ngoài ý muốn). */
  const reset = () => {
    setSource(null)
    setPhase('idle')
    setCapturedAtLocal('')
    clearResult()
  }
  const choose = (s: Source) => {
    setSource(s)
    setPhase('selected')
    clearResult()
  }

  const onFiles = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    if (!DETECTION_IMAGE_TYPES.includes(file.type)) {
      toast.error('Định dạng không hỗ trợ. Vui lòng chọn ảnh JPEG hoặc PNG.')
      return
    }
    if (file.size === 0) {
      toast.error('Tệp ảnh rỗng.')
      return
    }
    if (file.size > DETECTION_MAX_BYTES) {
      toast.error('Ảnh vượt quá 10 MB.')
      return
    }
    choose({ kind: 'upload', file, previewUrl: URL.createObjectURL(file) })
  }

  const analyze = async () => {
    if (!source || !stationId || inFlight.current) return
    let capturedAt: string | undefined
    if (capturedAtLocal) {
      // Giá trị nhập là giờ Việt Nam (cùng múi giờ hiển thị), không phụ thuộc múi giờ trình duyệt.
      const iso = fromVNInputValue(capturedAtLocal)
      if (!iso) return setError(`${timeLabel} không hợp lệ.`)
      if (new Date(iso).getTime() > Date.now() + 5 * 60_000) return setError(`${timeLabel} không được ở tương lai.`)
      capturedAt = iso
    }
    inFlight.current = true
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setError(null)
    setPhase('analyzing')
    setStartedAt(Date.now())
    try {
      const res = await detectionService.analyze(
        source.kind === 'sample' ? { stationId, capturedAt, sampleId: source.sample.key } : { stationId, capturedAt, file: source.file },
        ctrl.signal,
      )
      setResult(res)
      setBoxes(res.detection.boxes)
      setPhase(res.detection.verification === 'PENDING' ? 'result' : 'saved')
      if (res.duplicate)
        toast.info(
          res.image.capturedAtSource === 'DEMO_OBSERVATION'
            ? 'Ảnh này đã được phân tích cho trạm tại đúng thời điểm quan sát này — hiển thị lại kết quả nháp chưa xác minh.'
            : 'Ảnh này đã được phân tích trong phiên bẫy hiện tại — hiển thị lại kết quả nháp chưa xác minh.',
        )
      setView('compare')
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    } catch (e) {
      setPhase('selected')
      if (e instanceof ApiError && e.code === 'ABORTED') {
        setError('Đã ngừng chờ phản hồi. Nếu máy chủ đã nhận ảnh, phân tích lại cùng ảnh sẽ trả về kết quả nháp đã lưu.')
        return
      }
      setError(describeError(e))
    } finally {
      inFlight.current = false
      if (abortRef.current === ctrl) abortRef.current = null
    }
  }

  const save = useApiMutation(
    (verification: 'VERIFIED' | 'ADJUSTED' | 'REJECTED') =>
      detectionService.save({
        imageId: result?.image.id ?? '',
        detectionId: result?.detection.id ?? '',
        boxes: toBoxInputs(boxes),
        verification,
        note: note.trim(),
      }),
    {
      silentError: true,
      onSuccess: (r) => {
        setSaved(r)
        setBoxes(r.detection.boxes)
        setPhase('saved')
        setEditMode('none')
        setError(null)
        if (r.unchanged) toast.info('Kết quả này đã được xác nhận trước đó — không có thay đổi.')
        else if (r.detection.verification === 'REJECTED') toast.info('Đã đánh dấu ảnh không hợp lệ — không đưa vào thống kê')
        else toast.success(`Đã lưu kết quả: ${r.detection.verifiedCount ?? r.record?.trapCount ?? 0} rầy vào lịch sử giám sát ${station?.station.code ?? ''}`)
        if (r.alert && !r.unchanged) toast.warning(`Cảnh báo ${r.alert.code}: ${r.alert.title}`, { duration: 8000 })
      },
      onError: (e) => {
        setError(describeError(e))
        // Xung đột trạng thái (đã được xác minh ở nơi khác / đã bị hủy): đọc lại để không hiển thị dữ liệu cũ.
        if (e instanceof ApiError && (e.status === 409 || e.status === 404)) void live.refetch()
      },
    },
  )

  const discard = useApiMutation(() => detectionService.discard(result?.detection.id ?? ''), {
    success: 'Đã hủy kết quả nháp',
    onSuccess: () => {
      setDiscardOpen(false)
      reset()
    },
  })

  const toggleBox = (id: string) =>
    setBoxes((bs) =>
      bs.flatMap((b) => {
        if (b.id !== id) return [b]
        // Khung thủ công chưa lưu: nhấp để xóa hẳn (backend tính mọi khung thủ công là hiệu chỉnh).
        if (isLocalBox(b)) return []
        return [{ ...b, rejected: !b.rejected }]
      }),
    )
  const addBox = (b: { x: number; y: number; w: number; h: number }) =>
    setBoxes((bs) => [...bs, { id: uid(LOCAL_BOX_PREFIX), ...b, label: DETECTION_TARGET.name, confidence: null, source: 'MANUAL' }])

  const det = saved?.detection ?? live.data?.detection ?? result?.detection
  const verification = det?.verification ?? 'PENDING'
  // Kết quả đã được xác minh ở nơi khác (phát hiện khi đọc lại sau 409) → khóa hiệu chỉnh.
  const verifiedElsewhere = phase === 'result' && verification !== 'PENDING'

  const toolbar = (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="flex items-center gap-1 rounded-lg bg-muted p-0.5" role="group" aria-label="Chế độ xem">
        {(
          [
            ['compare', 'So sánh', Columns2],
            ['original', 'Ảnh gốc', ImageIcon],
            ['result', 'Kết quả', ScanSearch],
            ...(annotatedRef ? ([['annotated', 'Ảnh máy chủ vẽ', ImageIcon]] as const) : []),
          ] as const
        ).map(([k, label, Icon]) => (
          <Button key={k} size="sm" variant={view === k ? 'outline' : 'ghost'} className="h-7" onClick={() => setView(k)} aria-pressed={view === k}>
            <Icon /> <span className="hidden sm:inline">{label}</span>
          </Button>
        ))}
      </div>
      <Button size="sm" variant="outline" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} disabled={zoom <= 1} aria-label="Thu nhỏ">
        <Minus />
      </Button>
      <span className="tabular w-11 text-center text-xs">{Math.round(zoom * 100)}%</span>
      <Button size="sm" variant="outline" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} disabled={zoom >= 3} aria-label="Phóng to">
        <Plus />
      </Button>
      <Button size="sm" variant={showBoxes ? 'soft' : 'outline'} onClick={() => setShowBoxes((v) => !v)} aria-pressed={showBoxes}>
        {showBoxes ? <Eye /> : <EyeOff />} Bounding box
      </Button>
      <Button size="sm" variant={showConf ? 'soft' : 'outline'} onClick={() => setShowConf((v) => !v)} aria-pressed={showConf}>
        <Percent /> Độ tin cậy
      </Button>
    </div>
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nhận diện AI"
        meta={<DemoTag>Mô hình YOLO · kết quả cần người xác minh</DemoTag>}
        description="Tải ảnh bẫy dính hoặc chọn ảnh mẫu; máy chủ chạy mô hình nhận diện rầy chổng cánh (Diaphorina citri). Người dùng hiệu chỉnh, xác nhận rồi mới lưu vào lịch sử giám sát."
        actions={
          phase !== 'idle' &&
          !busy && (
            <Button variant="outline" onClick={reset}>
              <RotateCcw /> Phân tích ảnh khác
            </Button>
          )
        }
      />

      {!canRun && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-900">Vai trò của bạn không có quyền chạy nhận diện AI.</div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>1. Chọn ảnh bẫy</CardTitle>
              <CardDescription>Kéo thả hoặc chọn ảnh JPEG, PNG (tối đa 10 MB) — ảnh được gửi nguyên bản tới máy chủ</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div
              role="button"
              tabIndex={0}
              aria-disabled={!canRun || busy}
              onClick={() => canRun && !busy && fileRef.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && canRun && !busy && fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                if (canRun && !busy) onFiles(e.dataTransfer.files)
              }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition',
                dragOver ? 'border-primary bg-primary-soft' : 'border-input hover:border-primary/50 hover:bg-muted/40',
                (!canRun || busy) && 'cursor-not-allowed opacity-60',
              )}
              aria-label="Khu vực tải ảnh"
            >
              <div className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Upload className="size-5" />
              </div>
              <p className="text-sm font-medium">
                Kéo thả ảnh vào đây hoặc <span className="text-primary">chọn từ máy tính</span>
              </p>
              <p className="text-xs text-muted-foreground">Ảnh được lưu trên máy chủ cùng kết quả nhận diện ở trạng thái chờ xác minh.</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              data-testid="detection-file-input"
              accept={DETECTION_IMAGE_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                onFiles(e.target.files)
                e.target.value = ''
              }}
            />

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[13px] font-semibold">Ảnh mẫu từ bộ dữ liệu kiểm thử</p>
                <span className="text-xs text-muted-foreground">Ảnh bẫy thật, không có số lượng đáp án</span>
              </div>
              {samples.isLoading ? (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="aspect-[4/3]" />
                  ))}
                </div>
              ) : samples.isError ? (
                <ErrorState error={samples.error} onRetry={() => samples.refetch()} />
              ) : !samples.data?.length ? (
                <EmptyState icon={ImageIcon} title="Chưa có ảnh mẫu" description="Máy chủ chưa nạp ảnh mẫu. Bạn vẫn có thể tải ảnh lên." />
              ) : (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  {samples.data.map((s) => {
                    const active = source?.kind === 'sample' && source.sample.key === s.key
                    return (
                      <button
                        key={s.key}
                        type="button"
                        disabled={!canRun || busy}
                        onClick={() => choose({ kind: 'sample', sample: s })}
                        className={cn(
                          'group overflow-hidden rounded-lg border text-left transition hover:border-primary/50 disabled:opacity-60',
                          active && 'border-primary ring-2 ring-primary/25',
                        )}
                        title={s.description}
                      >
                        <div className="relative">
                          <TrapThumb imageRef={s.imageRef} className="aspect-[4/3] rounded-none" />
                          {active && (
                            <span className="absolute top-1.5 right-1.5 rounded-full bg-primary p-0.5 text-white">
                              <Check className="size-3.5" />
                            </span>
                          )}
                        </div>
                        <p className="line-clamp-2 p-2 text-xs font-medium">{s.title}</p>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>2. Trạm & phân tích</CardTitle>
              <CardDescription>
                {historical
                  ? 'Kết quả gắn với phiên bẫy chứa thời điểm quan sát — máy chủ tự xác định phiên phù hợp'
                  : 'Kết quả gắn với phiên bẫy đang hoạt động của trạm'}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField label="Trạm giám sát" required>
              <Select value={stationId} onValueChange={setStationId} disabled={locked}>
                <SelectTrigger aria-label="Chọn trạm">
                  <SelectValue placeholder="Chọn trạm" />
                </SelectTrigger>
                <SelectContent>
                  {(stations.data ?? []).map((s) => (
                    <SelectItem key={s.station.id} value={s.station.id}>
                      {s.station.code} — {s.station.name} {s.plot?.name ? `(${s.plot.name})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {station && (
              <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted/60 p-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">{historical ? 'Phiên bẫy hiện tại' : 'Phiên bẫy'}</dt>
                  <dd className="font-medium">{station.currentSession?.status === 'ACTIVE' ? station.currentSession.code : 'Chưa có phiên đang hoạt động'}</dd>
                  {historical && station.currentSession?.status === 'ACTIVE' && (
                    <dd className="text-muted-foreground">bắt đầu {formatDateTime(station.currentSession.startedAt)}</dd>
                  )}
                </div>
                <div>
                  <dt className="text-muted-foreground">Rầy trên bẫy hiện tại</dt>
                  <dd className="font-medium">
                    <CurrentCount count={station.latestCount} hasData={station.hasCurrentData} suffix=" con" className="text-xs" />
                  </dd>
                </div>
              </dl>
            )}
            {historical && station && (
              <p className="-mt-2 text-xs text-muted-foreground" data-testid="historical-session-note">
                Với dữ liệu lịch sử, hệ thống tự xác định phiên bẫy phù hợp với thời điểm quan sát (có thể là phiên lịch sử DEMO được tạo
                tự động), không nhất thiết là phiên hiện tại.
              </p>
            )}
            <FormField
              label={
                <span className="inline-flex items-center gap-2">
                  {timeLabel}
                  {historical && <DemoTag>Chế độ DEMO</DemoTag>}
                </span>
              }
              htmlFor="det-captured"
              hint={
                historical ? (
                  <>
                    Chọn ngày giờ quan sát để lưu dữ liệu phục vụ demo. Có thể chọn ngày trong quá khứ (giờ Việt Nam).
                    {!capturedAtLocal && <span className="block">Máy chủ sẽ sử dụng thời điểm nhận ảnh.</span>}
                  </>
                ) : (
                  'Giờ Việt Nam. Bỏ trống: máy chủ dùng thời điểm nhận ảnh'
                )
              }
            >
              <Input id="det-captured" type="datetime-local" value={capturedAtLocal} onChange={(e) => setCapturedAtLocal(e.target.value)} disabled={locked} />
            </FormField>
            <div className="overflow-hidden rounded-lg border bg-muted/30">
              {source ? (
                <TrapThumb imageRef={previewRef} className="aspect-[4/3] rounded-none" alt="Xem trước ảnh" />
              ) : (
                <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
                  <ImageIcon className="size-8 opacity-50" /> Chưa chọn ảnh
                </div>
              )}
              {source && (
                <p className="truncate border-t bg-card px-3 py-2 text-xs text-muted-foreground">
                  {source.kind === 'sample'
                    ? `Ảnh mẫu: ${source.sample.title} (${source.sample.width}×${source.sample.height})`
                    : `Tải lên: ${source.file.name} (${formatBytes(source.file.size)})`}
                </p>
              )}
            </div>
            {error && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}
            <Button size="lg" className="w-full" disabled={!canRun || !source || !stationId || phase !== 'selected'} onClick={() => void analyze()}>
              {busy ? <Loader2 className="animate-spin" /> : <ScanSearch />}
              {busy ? 'Đang phân tích…' : 'Phân tích bằng AI'}
            </Button>
          </CardContent>
        </Card>
      </div>

      {busy && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3 pt-5 text-sm" aria-live="polite">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span className="font-medium">Đang gửi ảnh và chạy mô hình trên máy chủ…</span>
            <span className="text-muted-foreground">
              Đã chờ <ElapsedTimer since={startedAt} />
            </span>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => abortRef.current?.abort()}>
              Ngừng chờ
            </Button>
          </CardContent>
        </Card>
      )}

      {result && det && (phase === 'result' || phase === 'saved') && (
        <div ref={resultRef} className="grid scroll-mt-24 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>3. Kết quả nhận diện</CardTitle>
                <CardDescription>Khung đỏ: mô hình phát hiện · khung xanh: người dùng vẽ thêm</CardDescription>
              </div>
              {toolbar}
            </CardHeader>
            <CardContent>
              {simulated && (
                <div className="mb-3 flex gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-[13px] text-orange-900">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <strong>Chế độ mock.</strong> Kết quả không do mô hình thật tạo ra.
                  </span>
                </div>
              )}
              {result.duplicate && (
                <div className="mb-3 flex gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[13px] text-sky-900">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {result.image.capturedAtSource === 'DEMO_OBSERVATION'
                      ? 'Ảnh trùng với một ảnh đã phân tích cho trạm tại cùng thời điểm quan sát — đây là kết quả nháp trước đó, không tạo bản ghi mới.'
                      : 'Ảnh trùng với một ảnh đã phân tích trong phiên bẫy này — đây là kết quả nháp trước đó, không tạo bản ghi mới.'}
                  </span>
                </div>
              )}
              {verifiedElsewhere && (
                <div className="mb-3 flex gap-2 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-[13px] text-yellow-900">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>Kết quả này đã được xác minh ở nơi khác ({VERIFICATION_META[verification].label}). Không thể hiệu chỉnh thêm.</span>
                </div>
              )}
              {view === 'annotated' && annotatedRef ? (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">Ảnh do máy chủ vẽ khung mô hình (không gồm hiệu chỉnh thủ công)</p>
                  <DetectionCanvas imageRef={annotatedRef} showBoxes={false} zoom={zoom} className="max-h-[560px]" alt="Ảnh kết quả do máy chủ vẽ" />
                </div>
              ) : (
                <div className={cn('grid gap-3', view === 'compare' && 'md:grid-cols-2')}>
                  {(view === 'compare' || view === 'original') && (
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-muted-foreground">Ảnh gốc</p>
                      <DetectionCanvas imageRef={liveImageRef} showBoxes={false} zoom={zoom} className="max-h-[560px]" />
                    </div>
                  )}
                  {(view === 'compare' || view === 'result') && (
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                        Ảnh kết quả · {count} rầy{editMode === 'toggle' ? ' · nhấp khung để loại/khôi phục' : editMode === 'draw' ? ' · kéo chuột để vẽ khung' : ''}
                      </p>
                      <DetectionCanvas
                        imageRef={liveImageRef}
                        boxes={boxes}
                        showBoxes={showBoxes}
                        showConfidence={showConf}
                        zoom={zoom}
                        editable={phase === 'result' && !verifiedElsewhere && editMode === 'toggle'}
                        drawMode={phase === 'result' && !verifiedElsewhere && editMode === 'draw'}
                        onToggleBox={toggleBox}
                        onAddBox={addBox}
                        className="max-h-[560px]"
                      />
                    </div>
                  )}
                </div>
              )}
              {phase === 'result' && canVerify && !verifiedElsewhere && (
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-3">
                  <span className="mr-1 text-[13px] font-medium">Hiệu chỉnh:</span>
                  <Button size="sm" variant={editMode === 'toggle' ? 'default' : 'outline'} onClick={() => setEditMode((m) => (m === 'toggle' ? 'none' : 'toggle'))}>
                    <MousePointerClick /> Loại khung nhận diện sai
                  </Button>
                  <Button size="sm" variant={editMode === 'draw' ? 'default' : 'outline'} onClick={() => setEditMode((m) => (m === 'draw' ? 'none' : 'draw'))}>
                    <SquareDashed /> Vẽ thêm khung bị bỏ sót
                  </Button>
                  {edited && (
                    <Button size="sm" variant="ghost" onClick={() => setBoxes(result.detection.boxes)}>
                      <RotateCcw /> Hoàn tác hiệu chỉnh
                    </Button>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    <span className="inline-block size-2.5 rounded-sm border-2 border-red-500 align-middle" /> mô hình ·{' '}
                    <span className="inline-block size-2.5 rounded-sm border-2 border-sky-500 align-middle" /> thủ công ·{' '}
                    <span className="inline-block size-2.5 rounded-sm border-2 border-dashed border-slate-400 align-middle" /> đã loại
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Thông tin nhận diện</CardTitle>
                <StatusBadge meta={VERIFICATION_META[verification]} />
              </CardHeader>
              <CardContent>
                <div className="flex items-end justify-between gap-3 border-b pb-4">
                  <div>
                    <p className="text-xs text-muted-foreground">{verification === 'PENDING' ? 'Số rầy (chưa xác minh)' : 'Số rầy đã xác minh'}</p>
                    <p className="tabular text-4xl font-semibold" data-testid="detection-count">
                      {verification === 'PENDING' ? count : verification === 'REJECTED' ? '—' : (det.verifiedCount ?? count)}
                    </p>
                    <p className="text-xs text-muted-foreground" data-testid="detection-raw-count">
                      Mô hình phát hiện {det.rawCount}
                    </p>
                  </div>
                  {verification !== 'REJECTED' && (
                    <div className="text-right">
                      <RiskBadge level={level} size="md" />
                      <p className="mt-1 text-[11px] text-muted-foreground">{thresholdRangeLabel(level, thresholds)}</p>
                    </div>
                  )}
                </div>
                <dl className="mt-4 space-y-2.5 text-sm">
                  {[
                    ['Mã kết quả', det.id],
                    ['Đối tượng', DETECTION_TARGET.name],
                    ['Tên khoa học', <i key="sci">{DETECTION_TARGET.scientificName}</i>],
                    ['Mô hình', [det.modelName, det.modelVersion].filter(Boolean).join(' · ')],
                    ['Độ tin cậy TB của mô hình', det.rawCount > 0 ? `${Math.round(det.avgConfidence * 100)}%` : '—'],
                    ...(det.confidenceThreshold != null ? [['Ngưỡng độ tin cậy', String(det.confidenceThreshold)]] : []),
                    ['Thời gian xử lý', `${(det.processingMs / 1000).toFixed(2)} giây`],
                    ['Trạm', `${station?.station.code ?? ''}${station?.plot?.name ? ` · ${station.plot.name}` : ''}`],
                    [
                      result.image.capturedAtSource === 'DEMO_OBSERVATION' ? 'Thời điểm quan sát' : 'Thời điểm chụp',
                      `${formatDateTime(result.image.capturedAt)}${
                        result.image.capturedAtSource === 'UPLOAD_TIME'
                          ? ' (giờ nhận ảnh)'
                          : result.image.capturedAtSource === 'DEMO_OBSERVATION'
                            ? ' (DEMO, do người dùng chọn)'
                            : ''
                      }`,
                    ],
                    ...(result.trapSession
                      ? [
                          [
                            'Phiên bẫy',
                            `${result.trapSession.code}${result.trapSession.origin === 'DEMO_HISTORICAL' ? ' (phiên lịch sử DEMO, tự tạo)' : ''}`,
                          ],
                        ]
                      : []),
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="text-right font-medium [overflow-wrap:anywhere]">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                  Độ tin cậy là điểm số mô hình gán cho từng khung, không phải độ chính xác đã kiểm chứng. Khung vẽ tay không có độ tin cậy. Chỉ kết quả đã xác minh mới được tính vào thống kê và cảnh báo.
                </p>
              </CardContent>
            </Card>

            {phase === 'result' && !verifiedElsewhere && (
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>4. Xác nhận & lưu</CardTitle>
                    <CardDescription>Lưu vào lịch sử giám sát; máy chủ kiểm tra ngưỡng cảnh báo</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!canVerify ? (
                    <p className="text-sm text-muted-foreground">Vai trò của bạn không có quyền xác minh kết quả.</p>
                  ) : (
                    <>
                      <FormField label="Ghi chú xác minh" htmlFor="det-note" hint={edited ? 'Kết quả đã được hiệu chỉnh thủ công' : undefined}>
                        <Textarea id="det-note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd: Đã loại 1 ruồi nhỏ nhận nhầm" />
                      </FormField>
                      <Button className="w-full" disabled={save.isPending} onClick={() => save.mutate(edited ? 'ADJUSTED' : 'VERIFIED')}>
                        {save.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                        {edited ? 'Lưu kết quả đã hiệu chỉnh' : 'Xác nhận & lưu kết quả'}
                      </Button>
                      <Button variant="outline" className="w-full" disabled={save.isPending} onClick={() => save.mutate('REJECTED')}>
                        <XCircle /> Ảnh không hợp lệ (không tính thống kê)
                      </Button>
                      <Button variant="ghost" className="w-full text-destructive" disabled={save.isPending} onClick={() => setDiscardOpen(true)}>
                        <Trash2 /> Hủy kết quả nháp
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {phase === 'saved' && (
              <Card className="border-primary/30">
                <CardContent className="pt-5">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" />
                    <div>
                      <p className="font-semibold">{verification === 'REJECTED' ? 'Đã đánh dấu ảnh không hợp lệ' : 'Đã lưu vào lịch sử giám sát'}</p>
                      {saved?.record && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {saved.record.trapCount} rầy trên tấm bẫy
                          {saved.record.newCount != null ? ` (+${saved.record.newCount} so với ảnh trước trong phiên)` : ''}.
                        </p>
                      )}
                    </div>
                  </div>
                  {saved?.alert ? (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3" data-testid="detection-alert">
                      <p className="flex items-center gap-2 text-sm font-semibold text-red-800">
                        <BellRing className="size-4" /> Cảnh báo {saved.alert.code}
                      </p>
                      <p className="mt-1 text-[13px] text-red-900">{saved.alert.title}</p>
                      <Button size="sm" className="mt-3" asChild>
                        <Link to={`/alerts/${saved.alert.id}`}>
                          Xem & tiếp nhận cảnh báo <ArrowRight />
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    verification !== 'REJECTED' && (
                      <p className="mt-3 rounded-lg bg-muted p-2.5 text-xs text-muted-foreground">
                        {result?.trapSession && result.trapSession.status !== 'ACTIVE'
                          ? `Quan sát thuộc phiên bẫy đã đóng${result.trapSession.origin === 'DEMO_HISTORICAL' ? ' (phiên lịch sử DEMO)' : ''} nên không tạo cảnh báo vận hành hiện tại. Mức rủi ro của quan sát vẫn được lưu trong lịch sử giám sát.`
                          : 'Không phát sinh cảnh báo mới (chưa vượt ngưỡng, trạm đã có cảnh báo đang mở ở mức tương đương, hoặc ảnh cũ hơn quan sát mới nhất của trạm).'}
                      </p>
                    )
                  )}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/dashboard">Về Dashboard</Link>
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link to={`/stations/${det.stationId}?tab=detections`}>Xem tại trạm</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Hủy kết quả nháp?"
        description="Kết quả nhận diện chưa xác minh và ảnh tương ứng sẽ bị xóa khỏi máy chủ. Không ảnh hưởng tới thống kê."
        confirmLabel="Hủy kết quả"
        destructive
        loading={discard.isPending}
        onConfirm={() => discard.mutate()}
      />
    </div>
  )
}
