import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { useApiMutation } from '@/hooks/useApiMutation'
import { plotService } from '@/services'
import type { Plot } from '@/types'
import { isApiError } from '@/utils/errors'

const year = new Date().getFullYear()
const schema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Tối thiểu 2 ký tự')
    .max(20, 'Tối đa 20 ký tự')
    .regex(/^[A-Za-z0-9-]+$/, 'Chỉ gồm chữ, số và dấu gạch ngang'),
  name: z.string().trim().min(2, 'Vui lòng nhập tên lô').max(80, 'Tối đa 80 ký tự'),
  areaHa: z.number({ error: 'Nhập diện tích hợp lệ' }).positive('Diện tích phải lớn hơn 0').max(1000, 'Diện tích quá lớn'),
  variety: z.string().trim().min(2, 'Vui lòng nhập giống cây'),
  plantingYear: z.number({ error: 'Năm không hợp lệ' }).int().min(1980, 'Năm không hợp lệ').max(year, 'Không được lớn hơn năm hiện tại'),
  treeCount: z.number({ error: 'Số cây không hợp lệ' }).int('Số nguyên').min(0, 'Không âm').max(100000),
  note: z.string().max(300, 'Tối đa 300 ký tự'),
})
type Values = z.infer<typeof schema>

export function PlotFormDialog({
  open,
  onOpenChange,
  farmId,
  plot,
  farmArea,
  usedArea,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  farmId: string
  plot?: Plot
  farmArea: number
  usedArea: number
}) {
  const form = useForm<Values>({ resolver: zodResolver(schema) })
  const { register, handleSubmit, formState, reset, setError } = form
  useEffect(() => {
    if (!open) return
    reset(
      plot
        ? { code: plot.code, name: plot.name, areaHa: plot.areaHa, variety: plot.variety, plantingYear: plot.plantingYear, treeCount: plot.treeCount, note: plot.note }
        : { code: '', name: '', areaHa: 0.5, variety: '', plantingYear: year - 3, treeCount: 200, note: '' },
    )
  }, [open, plot, reset])
  const remaining = Math.max(0, farmArea - usedArea + (plot?.areaHa ?? 0))
  const mutation = useApiMutation((v: Values) => (plot ? plotService.update(plot.id, { ...v, farmId }) : plotService.create({ ...v, farmId })), {
    success: plot ? 'Đã cập nhật lô sản xuất' : 'Đã thêm lô sản xuất',
    onSuccess: () => onOpenChange(false),
    onError: (e) => {
      if (isApiError(e) && e.details?.code) setError('code', { message: e.details.code })
    },
  })
  const err = formState.errors
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{plot ? 'Chỉnh sửa lô sản xuất' : 'Thêm lô sản xuất'}</DialogTitle>
          <DialogDescription>Diện tích còn lại có thể phân bổ: {remaining.toLocaleString('vi-VN')} ha</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={handleSubmit((v) => {
            if (v.areaHa > remaining + 1e-9) {
              setError('areaHa', { message: `Vượt diện tích vườn (còn ${remaining.toLocaleString('vi-VN')} ha)` })
              return
            }
            mutation.mutate(v)
          })}
        >
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Mã lô" htmlFor="p-code" required error={err.code?.message} hint="vd: PLOT-C">
              <Input id="p-code" className="uppercase" {...register('code')} aria-invalid={!!err.code} />
            </FormField>
            <FormField label="Tên lô" htmlFor="p-name" required error={err.name?.message}>
              <Input id="p-name" {...register('name')} aria-invalid={!!err.name} />
            </FormField>
            <FormField label="Diện tích (ha)" htmlFor="p-area" required error={err.areaHa?.message}>
              <Input id="p-area" type="number" step="0.1" {...register('areaHa', { valueAsNumber: true })} aria-invalid={!!err.areaHa} />
            </FormField>
            <FormField label="Giống cây" htmlFor="p-var" required error={err.variety?.message}>
              <Input id="p-var" {...register('variety')} aria-invalid={!!err.variety} />
            </FormField>
            <FormField label="Năm trồng" htmlFor="p-year" required error={err.plantingYear?.message}>
              <Input id="p-year" type="number" {...register('plantingYear', { valueAsNumber: true })} aria-invalid={!!err.plantingYear} />
            </FormField>
            <FormField label="Số cây" htmlFor="p-trees" required error={err.treeCount?.message}>
              <Input id="p-trees" type="number" {...register('treeCount', { valueAsNumber: true })} aria-invalid={!!err.treeCount} />
            </FormField>
            <FormField label="Ghi chú" htmlFor="p-note" error={err.note?.message} className="sm:col-span-2">
              <Textarea id="p-note" rows={2} {...register('note')} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {plot ? 'Lưu thay đổi' : 'Thêm lô'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
