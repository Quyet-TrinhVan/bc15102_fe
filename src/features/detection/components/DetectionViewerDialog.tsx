import { Eye, EyeOff, Minus, Percent, Plus } from 'lucide-react'
import { useState } from 'react'
import { DemoTag, RiskBadge, StatusBadge } from '@/components/common/Badges'
import { DetectionCanvas } from '@/components/common/DetectionCanvas'
import { ErrorState } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/misc'
import { DETECTION_TARGET, VERIFICATION_META } from '@/config/constants'
import { useDetection, useSettings, useUsers } from '@/hooks/queries'
import { formatDateTime } from '@/utils/date'
import { levelForCount } from '@/utils/risk'

/** Xem lại một kết quả nhận diện đã lưu (ảnh + bounding box + thông tin xác minh). */
export function DetectionViewerDialog({ detectionId, onOpenChange }: { detectionId?: string; onOpenChange: (o: boolean) => void }) {
  const q = useDetection(detectionId)
  const settings = useSettings()
  const users = useUsers()
  const [zoom, setZoom] = useState(1)
  const [showBoxes, setShowBoxes] = useState(true)
  const [showConf, setShowConf] = useState(true)
  const d = q.data
  const shown = d ? (d.detection.verification === 'PENDING' ? d.detection.rawCount : d.detection.verifiedCount) : null
  const level = d && settings.data && shown != null ? levelForCount(shown, settings.data.thresholds) : undefined
  return (
    <Dialog open={!!detectionId} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Kết quả nhận diện {d ? `— ${d.station?.code ?? ''} · ${formatDateTime(d.image.capturedAt)}` : ''}</DialogTitle>
          <DialogDescription>
            {d?.detection.mode === 'SIMULATED'
              ? 'Chế độ mock — không phải kết quả mô hình thật.'
              : 'Ảnh bẫy và khung nhận diện của mô hình, kèm hiệu chỉnh của người xác minh (nếu có).'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !d ? (
            <Skeleton className="aspect-[4/3] w-full" />
          ) : (
            <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} disabled={zoom <= 1} aria-label="Thu nhỏ">
                    <Minus />
                  </Button>
                  <span className="tabular w-12 text-center text-xs">{Math.round(zoom * 100)}%</span>
                  <Button size="sm" variant="outline" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} disabled={zoom >= 3} aria-label="Phóng to">
                    <Plus />
                  </Button>
                  <Button size="sm" variant={showBoxes ? 'soft' : 'outline'} onClick={() => setShowBoxes((v) => !v)}>
                    {showBoxes ? <Eye /> : <EyeOff />} Khung
                  </Button>
                  <Button size="sm" variant={showConf ? 'soft' : 'outline'} onClick={() => setShowConf((v) => !v)}>
                    <Percent /> Độ tin cậy
                  </Button>
                </div>
                <DetectionCanvas imageRef={d.image.imageRef} boxes={d.detection.boxes} zoom={zoom} showBoxes={showBoxes} showConfidence={showConf} className="max-h-[60vh]" />
              </div>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    {d.detection.verification === 'PENDING' ? 'Số rầy mô hình phát hiện (chưa xác minh)' : d.detection.verification === 'REJECTED' ? 'Ảnh bị loại' : 'Số rầy đã xác minh'}
                  </dt>
                  <dd className="tabular text-3xl font-semibold">{shown ?? '—'}</dd>
                  {d.detection.verification !== 'PENDING' && <p className="text-xs text-muted-foreground">Mô hình phát hiện {d.detection.rawCount}</p>}
                </div>
                {level && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Mức cảnh báo</dt>
                    <dd className="mt-1">
                      <RiskBadge level={level} />
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted-foreground">Đối tượng</dt>
                  <dd className="font-medium">
                    {DETECTION_TARGET.name} <i className="font-normal text-muted-foreground">({DETECTION_TARGET.scientificName})</i>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Mô hình · Thời gian xử lý</dt>
                  <dd className="font-medium">
                    {[d.detection.modelName, d.detection.modelVersion].filter(Boolean).join(' · ')} · {(d.detection.processingMs / 1000).toFixed(2)} giây
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Độ tin cậy TB của mô hình</dt>
                  <dd className="font-medium">{d.detection.rawCount > 0 ? `${Math.round(d.detection.avgConfidence * 100)}%` : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Trạng thái xác minh</dt>
                  <dd className="mt-1 space-y-1">
                    <StatusBadge meta={VERIFICATION_META[d.detection.verification]} />
                    {d.detection.verifiedBy && (
                      <p className="text-xs text-muted-foreground">
                        {users.data?.find((u) => u.id === d.detection.verifiedBy)?.fullName ?? '—'} · {formatDateTime(d.detection.verifiedAt)}
                      </p>
                    )}
                  </dd>
                </div>
                {d.detection.note && <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">{d.detection.note}</p>}
                <div>
                  <dt className="text-xs text-muted-foreground">Mã kết quả · Nguồn ảnh</dt>
                  <dd className="font-medium break-all">
                    {d.detection.id} · {d.image.source === 'UPLOAD' ? 'Tải lên' : d.image.source === 'SAMPLE' ? 'Ảnh mẫu' : 'Trạm tự chụp'}
                  </dd>
                </div>
                <DemoTag>Độ tin cậy là điểm số của mô hình, không phải độ chính xác đã kiểm chứng</DemoTag>
              </dl>
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
