import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { useApiMutation } from '@/hooks/useApiMutation'
import { stationService } from '@/services'
import type { TrapSession } from '@/types'
import { formatDateTime, fromLocalInputValue } from '@/utils/date'

/**
 * TRAP-01 (replace) — đóng phiên ACTIVE tại thời điểm thay và mở phiên mới.
 * TRAP-02 (close) — kết thúc phiên, không mở phiên mới.
 * Backend kiểm tra thời điểm (không ở tương lai, sau thời điểm bắt đầu phiên hiện tại, sau ảnh cuối của phiên) và trả 409/422 với `detail`.
 * Bỏ trống thời điểm → không gửi, máy chủ dùng giờ hiện tại của nó (tránh lệch phút do ô datetime-local làm tròn).
 */
export function TrapSessionDialog({
  mode,
  open,
  onOpenChange,
  stationId,
  stationCode,
  session,
}: {
  mode: 'replace' | 'close'
  open: boolean
  onOpenChange: (open: boolean) => void
  stationId: string
  stationCode: string
  session?: TrapSession | null
}) {
  const [at, setAt] = useState('')
  const [trapType, setTrapType] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setAt('')
      setTrapType(session?.trapType ?? '')
      setNote('')
      setError(null)
    }
  }, [open, session])

  const mutation = useApiMutation(
    () => {
      const when = at ? fromLocalInputValue(at) : undefined
      return mode === 'replace'
        ? stationService.replaceTrap(stationId, { startedAt: when, trapType: trapType.trim() || undefined, note: note.trim() || undefined })
        : stationService.closeTrapSession(session?.id ?? '', { endedAt: when, note: note.trim() || undefined })
    },
    {
      success: (s) => (mode === 'replace' ? `Đã mở phiên bẫy mới ${s.code}` : `Đã kết thúc phiên ${s.code}`),
      silentError: true,
      onError: (e) => setError(e instanceof Error ? e.message : 'Không thực hiện được thao tác.'),
      onSuccess: () => onOpenChange(false),
    },
  )

  const chosen = at ? new Date(at).getTime() : null
  const future = chosen != null && chosen > Date.now() + 5 * 60_000
  const beforeStart = chosen != null && !!session?.startedAt && chosen <= new Date(session.startedAt).getTime()
  const timeError = future ? 'Không được ở tương lai' : beforeStart ? `Phải sau thời điểm bắt đầu phiên hiện tại (${formatDateTime(session?.startedAt)})` : undefined
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'replace' ? `Thay tấm bẫy tại ${stationCode}` : `Kết thúc phiên ${session?.code ?? ''}`}</DialogTitle>
          <DialogDescription>
            {mode === 'replace'
              ? 'Phiên bẫy hiện tại được đóng tại thời điểm thay và một phiên mới bắt đầu. Số rầy của phiên mới được đếm lại từ đầu, không cộng với phiên cũ.'
              : 'Phiên bẫy được kết thúc và không mở phiên mới. Ảnh chụp sau thời điểm này sẽ không thuộc phiên nào cho tới khi thay tấm bẫy.'}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            if (timeError) return
            mutation.mutate(undefined)
          }}
        >
          <DialogBody className="grid gap-4">
            {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            <FormField
              label={mode === 'replace' ? 'Thời điểm thay bẫy' : 'Thời điểm kết thúc'}
              htmlFor="ts-at"
              hint="Bỏ trống: dùng thời điểm hiện tại theo giờ máy chủ"
              error={timeError}
            >
              <Input id="ts-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
            </FormField>
            {mode === 'replace' && (
              <FormField label="Loại tấm bẫy" htmlFor="ts-type" hint="Bỏ trống để dùng mặc định của máy chủ">
                <Input id="ts-type" maxLength={200} value={trapType} onChange={(e) => setTrapType(e.target.value)} />
              </FormField>
            )}
            <FormField label="Ghi chú" htmlFor="ts-note">
              <Textarea id="ts-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending || !!timeError} variant={mode === 'close' ? 'destructive' : 'default'}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {mode === 'replace' ? 'Thay tấm bẫy' : 'Kết thúc phiên'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
