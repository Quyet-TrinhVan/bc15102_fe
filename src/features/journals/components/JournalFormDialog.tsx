import { zodResolver } from '@hookform/resolvers/zod'
import { Info, Loader2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { JOURNAL_OUTCOME_META, JOURNAL_TYPE_META, JOURNAL_TYPES } from '@/config/constants'
import { useAlerts, useFarms, usePlots, useStation, useStations } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { journalService } from '@/services'
import { useCurrentUser } from '@/stores/authStore'
import type { AlertAttachment, FarmJournal, JournalInput, JournalOutcome, JournalType } from '@/types'
import { toLocalInputValue } from '@/utils/date'
import { errorMessage } from '@/utils/errors'
import { journalPerformedAt, trapReplacementTimeError } from '@/utils/trapReplacement'
import { AttachmentPicker, revokePending, type PendingFile } from './AttachmentPicker'

const schema = z
  .object({
    title: z.string().trim().min(5, 'Tiêu đề tối thiểu 5 ký tự').max(150, 'Tối đa 150 ký tự'),
    type: z.enum(JOURNAL_TYPES as [JournalType, ...JournalType[]]),
    farmId: z.string().min(1, 'Vui lòng chọn vườn'),
    plotId: z.string(),
    stationId: z.string(),
    performedAt: z.string().min(1, 'Vui lòng chọn thời gian'),
    performedBy: z.string().trim().min(2, 'Vui lòng nhập người thực hiện').max(80),
    content: z.string().trim().min(5, 'Nội dung tối thiểu 5 ký tự').max(2000, 'Tối đa 2000 ký tự'),
    alertId: z.string(),
    outcome: z.enum(['COMPLETED', 'FOLLOW_UP', 'NOT_COMPLETED']),
    resultNote: z.string().max(500, 'Tối đa 500 ký tự'),
  })
  .refine((v) => v.type !== 'TRAP_REPLACEMENT' || !!v.stationId, {
    path: ['stationId'],
    message: 'Bắt buộc chọn trạm khi ghi nhận thay bẫy',
  })
  .refine((v) => new Date(v.performedAt).getTime() <= Date.now() + 5 * 60_000, {
    path: ['performedAt'],
    message: 'Thời gian thực hiện không được ở tương lai',
  })
type Values = z.infer<typeof schema>

export interface JournalDefaults {
  type?: JournalType
  title?: string
  farmId?: string
  plotId?: string
  stationId?: string
  alertId?: string
  content?: string
}

export function JournalFormDialog({
  open,
  onOpenChange,
  journal,
  defaults,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  journal?: FarmJournal
  defaults?: JournalDefaults
  onSaved?: (j: FarmJournal) => void
}) {
  const user = useCurrentUser()
  const farms = useFarms()
  const qc = useQueryClient()
  // Nhật ký đã được tạo trong lần lưu trước nhưng còn ảnh chưa tải lên → lần lưu sau chỉ cập nhật, không tạo trùng.
  const [savedJournal, setSavedJournal] = useState<FarmJournal>()
  const [existing, setExisting] = useState<AlertAttachment[]>([])
  const [pending, setPending] = useState<PendingFile[]>([])
  const [removingId, setRemovingId] = useState<string>()
  const [uploadError, setUploadError] = useState<string>()
  const base = journal ?? savedJournal
  const form = useForm<Values>({ resolver: zodResolver(schema) })
  const { register, handleSubmit, formState, reset, watch, setValue, setError } = form
  // Giá trị mặc định của ô thời gian lúc mở form (để biết người dùng có sửa hay không).
  const initialAtRef = useRef('')
  const farmId = watch('farmId')
  const plotId = watch('plotId')
  const stationId = watch('stationId')
  const type = watch('type')
  const plots = usePlots(farmId || undefined)
  const stations = useStations({ farmId: farmId || undefined })
  const alerts = useAlerts({ farmId: farmId || undefined })
  const trapCreate = type === 'TRAP_REPLACEMENT' && !base
  const trapStation = useStation(trapCreate ? stationId || undefined : undefined)

  useEffect(() => {
    if (!open) return
    setSavedJournal(undefined)
    setExisting(journal?.attachments ?? [])
    setPending((prev) => {
      revokePending(prev)
      return []
    })
    setUploadError(undefined)
    const firstFarm = farms.data?.[0]?.farm.id ?? ''
    reset(
      journal
        ? {
            title: journal.title,
            type: journal.type,
            farmId: journal.farmId,
            plotId: journal.plotId ?? '',
            stationId: journal.stationId ?? '',
            performedAt: toLocalInputValue(journal.performedAt),
            performedBy: journal.performedBy,
            content: journal.content,
            alertId: journal.alertId ?? '',
            outcome: journal.outcome,
            resultNote: journal.resultNote,
          }
        : {
            title: defaults?.title ?? '',
            type: defaults?.type ?? 'FIELD_INSPECTION',
            farmId: defaults?.farmId ?? firstFarm,
            plotId: defaults?.plotId ?? '',
            stationId: defaults?.stationId ?? '',
            performedAt: (initialAtRef.current = toLocalInputValue()),
            performedBy: user?.fullName ?? '',
            content: defaults?.content ?? '',
            alertId: defaults?.alertId ?? '',
            outcome: 'COMPLETED',
            resultNote: '',
          },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, journal, reset])

  // Chọn trạm → tự điền lô tương ứng
  useEffect(() => {
    if (!stationId) return
    const st = stations.data?.find((s) => s.station.id === stationId)
    if (st && st.station.plotId !== plotId) setValue('plotId', st.station.plotId)
  }, [stationId, stations.data, plotId, setValue])

  const mutation = useApiMutation(
    async (v: Values) => {
      const locked = base?.type === 'TRAP_REPLACEMENT' ? base : undefined
      const input: JournalInput = {
        title: v.title,
        type: locked ? locked.type : v.type,
        farmId: locked ? locked.farmId : v.farmId,
        performedAt: journalPerformedAt({
          value: v.performedAt,
          initialValue: initialAtRef.current,
          trapCreate: v.type === 'TRAP_REPLACEMENT' && !base,
          lockedPerformedAt: locked?.performedAt,
        }),
        performedBy: v.performedBy,
        content: v.content,
        resultNote: v.resultNote,
        plotId: v.plotId || undefined,
        stationId: locked ? (locked.stationId ?? undefined) : v.stationId || undefined,
        alertId: v.alertId || undefined,
        outcome: v.outcome as JournalOutcome,
      }
      const created = !base
      const j = base ? await journalService.update(base.id, input) : await journalService.create(input)
      setSavedJournal(j)
      // Tải ảnh mới lần lượt (JRN-06). Ảnh lỗi được giữ lại để thử lại; nhật ký không bị tạo lại.
      let failed = 0
      let lastError = ''
      for (const p of pending) {
        try {
          const att = await journalService.addAttachment(j.id, p.file)
          setExisting((prev) => [...prev, att])
          URL.revokeObjectURL(p.previewUrl)
          setPending((prev) => prev.filter((x) => x.id !== p.id))
        } catch (e) {
          failed += 1
          lastError = errorMessage(e)
          setPending((prev) => prev.map((x) => (x.id === p.id ? { ...x, error: lastError } : x)))
        }
      }
      return { j, created, failed, lastError }
    },
    {
      silentError: true,
      onError: (e) => setUploadError(errorMessage(e)),
      onSuccess: ({ j, created, failed, lastError }) => {
        if (failed > 0) {
          setUploadError(`Nhật ký ${j.code} đã được lưu nhưng ${failed} ảnh chưa tải lên được (${lastError}). Nhấn “Lưu” để thử tải lại hoặc bỏ ảnh lỗi.`)
          return
        }
        toast.success(
          !created ? 'Đã cập nhật nhật ký' : j.type === 'TRAP_REPLACEMENT' ? 'Đã ghi nhận thay bẫy và tạo phiên bẫy mới' : 'Đã thêm nhật ký canh tác',
        )
        onOpenChange(false)
        onSaved?.(j)
      },
    },
  )
  const removeExisting = async (a: AlertAttachment) => {
    if (!base) return
    setRemovingId(a.id)
    try {
      await journalService.removeAttachment(base.id, a.id)
      setExisting((prev) => prev.filter((x) => x.id !== a.id))
      toast.success('Đã xóa ảnh đính kèm')
      void qc.invalidateQueries()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setRemovingId(undefined)
    }
  }
  const err = formState.errors
  const isTrapLocked = base?.type === 'TRAP_REPLACEMENT'
  const stationOptions = (stations.data ?? []).filter((s) => !plotId || s.station.plotId === plotId || s.station.id === stationId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{base ? `Chỉnh sửa nhật ký ${base.code}` : 'Thêm nhật ký canh tác'}</DialogTitle>
          <DialogDescription>Ghi nhận hoạt động kiểm tra, thay bẫy, bảo trì, phòng trừ trên vườn.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={handleSubmit((v) => {
            if (v.type === 'TRAP_REPLACEMENT' && !base) {
              const at = journalPerformedAt({ value: v.performedAt, initialValue: initialAtRef.current, trapCreate: true })
              const snap = trapStation.data
              const problem = trapReplacementTimeError(at, snap?.currentSession, snap?.latestImage)
              if (problem) return setError('performedAt', { message: problem })
            }
            mutation.mutate(v)
          })}
        >
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tiêu đề" htmlFor="j-title" required error={err.title?.message} className="sm:col-span-2">
              <Input id="j-title" {...register('title')} aria-invalid={!!err.title} />
            </FormField>
            <FormField label="Loại hoạt động" htmlFor="j-type" required error={err.type?.message}>
              <NativeSelect id="j-type" {...register('type')} disabled={isTrapLocked}>
                {JOURNAL_TYPES.map((t) => (
                  <option key={t} value={t} disabled={!!base && !isTrapLocked && t === 'TRAP_REPLACEMENT'}>
                    {JOURNAL_TYPE_META[t].label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Thời gian thực hiện" htmlFor="j-at" required error={err.performedAt?.message}>
              <Input id="j-at" type="datetime-local" {...register('performedAt')} disabled={isTrapLocked} aria-invalid={!!err.performedAt} />
            </FormField>
            {trapCreate && (
              <p className="-mt-2 text-xs text-muted-foreground sm:col-start-2">
                Giữ nguyên để dùng thời điểm bấm Lưu (theo đồng hồ thiết bị này). Phải sau thời điểm bắt đầu phiên bẫy hiện tại.
              </p>
            )}
            {isTrapLocked && (
              <div className="flex gap-2 rounded-lg border bg-muted/50 p-3 text-[13px] text-muted-foreground sm:col-span-2">
                <Info className="mt-0.5 size-4 shrink-0" />
                Nhật ký thay bẫy gắn với một phiên bẫy: không đổi được loại, vườn, trạm và thời gian thực hiện.
              </div>
            )}
            {type === 'TRAP_REPLACEMENT' && !base && (
              <div className="flex gap-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-[13px] text-yellow-900 sm:col-span-2">
                <Info className="mt-0.5 size-4 shrink-0" />
                Khi lưu, hệ thống đóng phiên bẫy hiện tại của trạm và tạo phiên bẫy mới. Số rầy của phiên cũ không cộng vào phiên mới; phiên mới
                hiển thị “Chưa có dữ liệu” cho tới khi có ảnh được xác minh.
              </div>
            )}
            <FormField label="Vườn" htmlFor="j-farm" required error={err.farmId?.message}>
              <NativeSelect
                id="j-farm"
                {...register('farmId', {
                  onChange: () => {
                    setValue('plotId', '')
                    setValue('stationId', '')
                    setValue('alertId', '')
                  },
                })}
                disabled={isTrapLocked}
              >
                <option value="">— Chọn vườn —</option>
                {(farms.data ?? []).map((f) => (
                  <option key={f.farm.id} value={f.farm.id}>
                    {f.farm.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Lô sản xuất" htmlFor="j-plot">
              <NativeSelect id="j-plot" {...register('plotId')} disabled={isTrapLocked}>
                <option value="">— Toàn vườn —</option>
                {(plots.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Trạm liên quan" htmlFor="j-station" required={type === 'TRAP_REPLACEMENT'} error={err.stationId?.message}>
              <NativeSelect id="j-station" {...register('stationId')} disabled={isTrapLocked} aria-invalid={!!err.stationId}>
                <option value="">— Không chọn —</option>
                {stationOptions.map((s) => (
                  <option key={s.station.id} value={s.station.id}>
                    {s.station.code} — {s.station.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Cảnh báo liên quan" htmlFor="j-alert">
              <NativeSelect id="j-alert" {...register('alertId')}>
                <option value="">— Không liên kết —</option>
                {(alerts.data ?? [])
                  .filter((a) => !stationId || a.stationId === stationId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.stationCode} · {a.pestCount} con{a.status === 'RESOLVED' ? ' (đã xử lý)' : ''}
                    </option>
                  ))}
              </NativeSelect>
            </FormField>
            <FormField label="Người thực hiện" htmlFor="j-by" required error={err.performedBy?.message}>
              <Input id="j-by" {...register('performedBy')} aria-invalid={!!err.performedBy} />
            </FormField>
            <FormField label="Kết quả thực hiện" htmlFor="j-outcome" required>
              <NativeSelect id="j-outcome" {...register('outcome')}>
                {Object.entries(JOURNAL_OUTCOME_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Nội dung" htmlFor="j-content" required error={err.content?.message} className="sm:col-span-2">
              <Textarea id="j-content" rows={3} {...register('content')} aria-invalid={!!err.content} />
            </FormField>
            <FormField label="Ghi chú kết quả" htmlFor="j-result" error={err.resultNote?.message} className="sm:col-span-2">
              <Textarea id="j-result" rows={2} {...register('resultNote')} placeholder="vd: Rầy trên 5/30 chồi lộc non" />
            </FormField>
            <FormField label="Hình ảnh đính kèm" className="sm:col-span-2" hint="JPEG, PNG · tối đa 10 MB/ảnh, 6 ảnh · ảnh mới được tải lên sau khi lưu nhật ký">
              <AttachmentPicker
                existing={existing}
                pending={pending}
                onPendingChange={(v) => {
                  setPending(v)
                  setUploadError(undefined)
                }}
                onRemoveExisting={base ? (a) => void removeExisting(a) : undefined}
                removingId={removingId}
                disabled={mutation.isPending}
              />
            </FormField>
            {uploadError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">
                {uploadError}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              {savedJournal ? 'Đóng' : 'Hủy'}
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {base ? 'Lưu thay đổi' : 'Lưu nhật ký'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
