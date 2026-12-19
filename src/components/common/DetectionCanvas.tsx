import { useRef, useState } from 'react'
import type * as React from 'react'
import { resolveImageUrl } from '@/mocks/trapImage'
import { SignedImage } from './SignedImage'
import type { BoundingBox } from '@/types'
import { cn } from '@/utils/cn'

type Draft = { x0: number; y0: number; x1: number; y1: number }

/**
 * Hiển thị ảnh bẫy kèm bounding box (tọa độ chuẩn hóa 0–1 theo kích thước ảnh đã áp EXIF orientation).
 *
 * Lớp phủ khớp ảnh thật: khung chứa co giãn theo đúng kích thước ảnh hiển thị (width = zoom × 100%,
 * height auto), không letterbox/object-fit, nên tọa độ % trùng tọa độ ảnh ở mọi kích thước/tỉ lệ
 * (dọc, ngang) và khi đổi kích thước cửa sổ. Tọa độ nguồn không bao giờ bị sửa.
 * Hỗ trợ: phóng to/thu nhỏ, bật/tắt khung và confidence, chế độ hiệu chỉnh
 * (nhấp vào khung để loại bỏ / khôi phục, kéo chuột để vẽ khung thủ công).
 * Khi hiển thị ảnh annotated do backend vẽ sẵn, truyền showBoxes=false để không vẽ trùng.
 */
export function DetectionCanvas({
  imageRef,
  boxes = [],
  showBoxes = true,
  showConfidence = true,
  zoom = 1,
  editable,
  drawMode,
  onToggleBox,
  onAddBox,
  className,
  imgClassName,
  alt = 'Ảnh bẫy dính',
}: {
  imageRef: string
  boxes?: BoundingBox[]
  showBoxes?: boolean
  showConfidence?: boolean
  zoom?: number
  editable?: boolean
  drawMode?: boolean
  onToggleBox?: (id: string) => void
  onAddBox?: (box: { x: number; y: number; w: number; h: number }) => void
  className?: string
  imgClassName?: string
  alt?: string
}) {
  const innerRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const src = resolveImageUrl(imageRef)
  const loaded = loadedSrc === src
  const failed = failedSrc === src

  // Tọa độ trình duyệt → tọa độ chuẩn hóa của ảnh, kẹp trong [0, 1]; không bao giờ NaN/Infinity.
  const rel = (e: React.PointerEvent) => {
    const rect = innerRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 }
    const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)
    return { x: clamp((e.clientX - rect.left) / rect.width), y: clamp((e.clientY - rect.top) / rect.height) }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (!drawMode || !onAddBox) return
    e.preventDefault()
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    const p = rel(e)
    setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!draft) return
    const p = rel(e)
    setDraft({ ...draft, x1: p.x, y1: p.y })
  }
  const onPointerUp = () => {
    if (!draft || !onAddBox) return
    const x = Math.min(draft.x0, draft.x1)
    const y = Math.min(draft.y0, draft.y1)
    const w = Math.abs(draft.x1 - draft.x0)
    const h = Math.abs(draft.y1 - draft.y0)
    setDraft(null)
    // Khung hợp lệ: rộng/cao dương, nằm trong ảnh (x + w ≤ 1, y + h ≤ 1), làm tròn 4 chữ số như backend.
    const r4 = (v: number) => Math.round(v * 10_000) / 10_000
    const bx = r4(x)
    const by = r4(y)
    const bw = r4(Math.min(w, 1 - bx))
    const bh = r4(Math.min(h, 1 - by))
    if (bw > 0.012 && bh > 0.012) onAddBox({ x: bx, y: by, w: bw, h: bh })
  }

  return (
    <div className={cn('scrollbar-thin relative overflow-auto rounded-lg bg-[#1d2a22]', className)}>
      <div
        ref={innerRef}
        className={cn('relative mx-auto select-none', drawMode && 'cursor-crosshair touch-none')}
        style={{ width: `${zoom * 100}%`, transition: 'width 160ms ease' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {src ? (
          <SignedImage
            imageRef={imageRef}
            alt={alt}
            draggable={false}
            onLoad={() => setLoadedSrc(src)}
            onFailed={() => setFailedSrc(src)}
            className={cn('block h-auto w-full transition-opacity', loaded || failed ? 'opacity-100' : 'opacity-0', failed && 'aspect-[4/3]', imgClassName)}
          />
        ) : (
          <div className="aspect-[4/3] w-full" />
        )}
        {!loaded && !failed && src && <div className="absolute inset-0 animate-pulse bg-[#2a3a30]" />}
        {showBoxes &&
          loaded &&
          boxes.map((b, i) => {
            const rejected = !!b.rejected
            const manual = b.source === 'MANUAL'
            const color = rejected ? '#94a3b8' : manual ? '#0ea5e9' : '#ef4444'
            return (
              <button
                key={b.id}
                type="button"
                disabled={!editable || drawMode}
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleBox?.(b.id)
                }}
                className={cn(
                  'group absolute rounded-[3px] border-2 transition-colors',
                  editable && !drawMode ? 'cursor-pointer hover:bg-white/15' : 'cursor-default',
                  rejected && 'border-dashed',
                )}
                style={{
                  left: `${b.x * 100}%`,
                  top: `${b.y * 100}%`,
                  width: `${b.w * 100}%`,
                  height: `${b.h * 100}%`,
                  borderColor: color,
                  boxShadow: rejected ? undefined : '0 0 0 1px rgba(0,0,0,0.25)',
                }}
                title={
                  editable
                    ? rejected
                      ? 'Đã loại — nhấp để khôi phục'
                      : 'Nhấp để loại khung nhận diện sai'
                    : b.confidence != null
                      ? `${b.label} ${Math.round(b.confidence * 100)}%`
                      : `${b.label} (khung thủ công)`
                }
                aria-label={`Khung ${i + 1}${rejected ? ' (đã loại)' : ''}`}
              >
                {showConfidence && (
                  <span
                    className="pointer-events-none absolute -top-[18px] left-[-2px] rounded-t-[3px] px-1 text-[10px] leading-[16px] font-semibold whitespace-nowrap text-white"
                    style={{ backgroundColor: color }}
                  >
                    {rejected ? 'Loại' : manual || b.confidence == null ? 'Thủ công' : `${Math.round(b.confidence * 100)}%`}
                  </span>
                )}
              </button>
            )
          })}
        {draft && (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-sky-400 bg-sky-400/15"
            style={{
              left: `${Math.min(draft.x0, draft.x1) * 100}%`,
              top: `${Math.min(draft.y0, draft.y1) * 100}%`,
              width: `${Math.abs(draft.x1 - draft.x0) * 100}%`,
              height: `${Math.abs(draft.y1 - draft.y0) * 100}%`,
            }}
          />
        )}
      </div>
    </div>
  )
}

export function TrapThumb({ imageRef, className, alt = 'Ảnh bẫy' }: { imageRef?: string | null; className?: string; alt?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-md bg-[#2a3a30]', className)}>
      <SignedImage imageRef={imageRef} alt={alt} loading="lazy" className="h-full w-full object-cover" />
    </div>
  )
}
