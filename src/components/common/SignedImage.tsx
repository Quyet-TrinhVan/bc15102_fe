import { useQueryClient } from '@tanstack/react-query'
import { ImageOff, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type * as React from 'react'
import { resolveImageUrl } from '@/mocks/trapImage'
import { cn } from '@/utils/cn'

/** URL ảnh ký ngắn hạn do backend sinh (IMG-01). Không lưu lâu dài, không ghép URL MinIO bằng tay. */
export function isSignedImageUrl(src: string) {
  return /\/images\/v\d+\./.test(src)
}

/**
 * Ảnh từ URL ký ngắn hạn. Khi ảnh lỗi (thường do token hết hạn sau IMAGE_URL_TTL_SECONDS):
 *  - tự làm mới metadata (refetch query đang hiển thị) TỐI ĐA 1 lần để nhận URL mới;
 *  - sau đó hiển thị trạng thái lỗi kèm nút thử lại thủ công — không có vòng lặp tải lại vô hạn.
 */
export function SignedImage({
  imageRef,
  alt,
  className,
  onLoad,
  onFailed,
  loading,
  draggable,
  style,
}: {
  imageRef?: string | null
  alt: string
  className?: string
  onLoad?: (e: React.SyntheticEvent<HTMLImageElement>) => void
  /** Gọi khi ảnh không tải được (sau khi đã hiển thị trạng thái lỗi) */
  onFailed?: () => void
  loading?: 'lazy' | 'eager'
  draggable?: boolean
  style?: React.CSSProperties
}) {
  const qc = useQueryClient()
  const src = resolveImageUrl(imageRef ?? undefined)
  const autoRetried = useRef(false)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  // URL mới (sau refetch) → thử hiển thị lại.
  useEffect(() => {
    if (failedSrc && failedSrc !== src) setFailedSrc(null)
  }, [src, failedSrc])

  const refresh = () => void qc.invalidateQueries({ refetchType: 'active' })

  if (!src) return null
  if (failedSrc === src) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-1.5 bg-[#2a3a30] p-3 text-center text-xs text-white/80', className)} style={style} role="img" aria-label={`${alt} — không tải được`}>
        <ImageOff className="size-5" />
        <span>Không tải được ảnh</span>
        {isSignedImageUrl(src) && (
          <button
            type="button"
            className="mt-1 inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-1 font-medium hover:bg-white/25"
            onClick={(e) => {
              e.stopPropagation()
              refresh()
            }}
          >
            <RefreshCw className="size-3" /> Thử tải lại
          </button>
        )}
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      draggable={draggable}
      referrerPolicy="no-referrer"
      className={className}
      style={{ imageOrientation: 'from-image', ...style }}
      onLoad={onLoad}
      onError={() => {
        setFailedSrc(src)
        onFailed?.()
        if (isSignedImageUrl(src) && !autoRetried.current) {
          autoRetried.current = true
          refresh()
        }
      }}
    />
  )
}
