import { ImagePlus, Loader2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { SignedImage } from '@/components/common/SignedImage'
import { Button } from '@/components/ui/button'
import type { AlertAttachment } from '@/types'
import { uid } from '@/utils/random'

/** Backend nhận ảnh đính kèm JPEG/PNG (kiểm tra theo nội dung), tối đa 10 MB, 6 ảnh mỗi nhật ký. Gửi nguyên bản. */
export const JOURNAL_ATTACHMENT_TYPES = ['image/jpeg', 'image/png']
export const JOURNAL_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024
export const JOURNAL_MAX_ATTACHMENTS = 6

/** Ảnh mới chọn, chưa tải lên máy chủ. */
export interface PendingFile {
  id: string
  file: File
  previewUrl: string
  /** Lỗi lần tải lên trước (nếu có) */
  error?: string
}

export function revokePending(files: PendingFile[]) {
  files.forEach((f) => URL.revokeObjectURL(f.previewUrl))
}

/**
 * Chọn ảnh đính kèm: hiển thị riêng ảnh đã lưu trên máy chủ (xóa qua JRN-07) và ảnh mới chờ tải lên (JRN-06 sau khi lưu nhật ký).
 */
export function AttachmentPicker({
  existing,
  pending,
  onPendingChange,
  onRemoveExisting,
  removingId,
  disabled,
}: {
  existing: AlertAttachment[]
  pending: PendingFile[]
  onPendingChange: (v: PendingFile[]) => void
  onRemoveExisting?: (a: AlertAttachment) => void
  removingId?: string
  disabled?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const total = existing.length + pending.length

  // Thu hồi object URL khi rời dialog
  const latest = useRef(pending)
  useEffect(() => {
    latest.current = pending
  }, [pending])
  useEffect(() => () => revokePending(latest.current), [])

  const add = (files: FileList | null) => {
    if (!files) return
    const next = [...pending]
    for (const f of Array.from(files)) {
      if (existing.length + next.length >= JOURNAL_MAX_ATTACHMENTS) {
        toast.warning(`Tối đa ${JOURNAL_MAX_ATTACHMENTS} ảnh đính kèm`)
        break
      }
      if (!JOURNAL_ATTACHMENT_TYPES.includes(f.type)) {
        toast.error(`${f.name}: chỉ hỗ trợ JPEG, PNG`)
        continue
      }
      if (f.size === 0 || f.size > JOURNAL_ATTACHMENT_MAX_BYTES) {
        toast.error(`${f.name}: dung lượng phải từ 1 byte đến 10 MB`)
        continue
      }
      next.push({ id: uid('att'), file: f, previewUrl: URL.createObjectURL(f) })
    }
    onPendingChange(next)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {existing.map((a) => (
          <div key={a.id} className="group relative size-20 overflow-hidden rounded-lg border" title={`${a.name} · đã lưu`}>
            <SignedImage imageRef={a.url ?? a.dataUrl} alt={a.name} className="h-full w-full object-cover" />
            {onRemoveExisting && (
              <button
                type="button"
                disabled={disabled || removingId === a.id}
                onClick={() => onRemoveExisting(a)}
                className="absolute top-1 right-1 rounded-full bg-black/60 p-0.5 text-white disabled:opacity-60"
                aria-label={`Xóa ảnh đã lưu ${a.name}`}
              >
                {removingId === a.id ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
              </button>
            )}
          </div>
        ))}
        {pending.map((p) => (
          <div
            key={p.id}
            className={`group relative size-20 overflow-hidden rounded-lg border-2 border-dashed ${p.error ? 'border-red-400' : 'border-primary/40'}`}
            title={p.error ? `${p.file.name}: ${p.error}` : `${p.file.name} · chờ tải lên`}
          >
            <img src={p.previewUrl} alt={p.file.name} className="h-full w-full object-cover" />
            <span className={`absolute inset-x-0 bottom-0 px-1 text-center text-[10px] text-white ${p.error ? 'bg-red-600/80' : 'bg-black/55'}`}>
              {p.error ? 'Lỗi tải lên' : 'Chờ tải lên'}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                URL.revokeObjectURL(p.previewUrl)
                onPendingChange(pending.filter((x) => x.id !== p.id))
              }}
              className="absolute top-1 right-1 rounded-full bg-black/60 p-0.5 text-white"
              aria-label={`Bỏ ảnh ${p.file.name}`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {total < JOURNAL_MAX_ATTACHMENTS && (
          <Button type="button" variant="outline" disabled={disabled} className="size-20 flex-col gap-1 border-dashed text-xs" onClick={() => ref.current?.click()}>
            <ImagePlus className="size-5" /> Thêm ảnh
          </Button>
        )}
      </div>
      <input
        ref={ref}
        type="file"
        multiple
        accept={JOURNAL_ATTACHMENT_TYPES.join(',')}
        className="hidden"
        onChange={(e) => {
          add(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}
