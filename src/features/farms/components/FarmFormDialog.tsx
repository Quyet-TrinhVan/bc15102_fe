import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FARM_STATUS_META } from '@/config/constants'
import { useApiMutation } from '@/hooks/useApiMutation'
import { farmService } from '@/services'
import type { Farm, FarmStatus } from '@/types'
import { isApiError } from '@/utils/errors'

const schema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Mã vườn tối thiểu 3 ký tự')
    .max(20, 'Tối đa 20 ký tự')
    .regex(/^[A-Za-z0-9-]+$/, 'Chỉ gồm chữ, số và dấu gạch ngang'),
  name: z.string().trim().min(3, 'Tên vườn tối thiểu 3 ký tự').max(100, 'Tối đa 100 ký tự'),
  address: z.string().trim().min(5, 'Vui lòng nhập địa chỉ').max(200, 'Tối đa 200 ký tự'),
  province: z.string().trim().min(2, 'Vui lòng nhập tỉnh/thành'),
  areaHa: z.number({ error: 'Nhập diện tích hợp lệ' }).positive('Diện tích phải lớn hơn 0').max(10000, 'Diện tích quá lớn'),
  crop: z.string().trim().min(2, 'Vui lòng nhập cây trồng'),
  varieties: z.string().trim().max(200, 'Tối đa 200 ký tự'),
  ownerName: z.string().trim().min(2, 'Vui lòng nhập tên chủ vườn'),
  ownerPhone: z
    .string()
    .trim()
    .regex(/^(\+?84|0)[\d\s.]{8,12}$/, 'Số điện thoại không hợp lệ'),
  status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']),
  description: z.string().max(500, 'Tối đa 500 ký tự'),
  lat: z.number({ error: 'Vĩ độ không hợp lệ' }).min(-90).max(90),
  lng: z.number({ error: 'Kinh độ không hợp lệ' }).min(-180).max(180),
})
type Values = z.infer<typeof schema>

const empty: Values = {
  code: '',
  name: '',
  address: '',
  province: 'Phú Thọ',
  areaHa: 1,
  crop: 'Cam',
  varieties: '',
  ownerName: '',
  ownerPhone: '',
  status: 'ACTIVE',
  description: '',
  lat: 20.705,
  lng: 105.329,
}

export function FarmFormDialog({
  open,
  onOpenChange,
  farm,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  farm?: Farm
  onSaved?: (f: Farm) => void
}) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty })
  const { register, handleSubmit, formState, reset, control, setError } = form
  useEffect(() => {
    if (!open) return
    reset(
      farm
        ? {
            code: farm.code,
            name: farm.name,
            address: farm.address,
            province: farm.province,
            areaHa: farm.areaHa,
            crop: farm.crop,
            varieties: farm.varieties.join(', '),
            ownerName: farm.ownerName,
            ownerPhone: farm.ownerPhone,
            status: farm.status,
            description: farm.description,
            lat: farm.location.lat,
            lng: farm.location.lng,
          }
        : empty,
    )
  }, [open, farm, reset])

  const mutation = useApiMutation(
    (v: Values) => {
      const input = { ...v, varieties: v.varieties.split(',').map((x) => x.trim()).filter(Boolean) }
      return farm ? farmService.update(farm.id, input) : farmService.create(input)
    },
    {
      success: farm ? 'Đã cập nhật thông tin vườn' : 'Đã thêm vườn mới',
      onSuccess: (f) => {
        onOpenChange(false)
        onSaved?.(f)
      },
      onError: (e) => {
        if (isApiError(e) && e.details?.code) setError('code', { message: e.details.code })
      },
    },
  )
  const err = formState.errors

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{farm ? 'Chỉnh sửa vườn sản xuất' : 'Thêm vườn sản xuất'}</DialogTitle>
          <DialogDescription>Thông tin vườn thuộc vùng trồng Cao Phong (dữ liệu demo).</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate className="contents">
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Mã vườn" htmlFor="f-code" required error={err.code?.message} hint="vd: FARM-CP-002">
              <Input id="f-code" {...register('code')} aria-invalid={!!err.code} className="uppercase" />
            </FormField>
            <FormField label="Tên vườn" htmlFor="f-name" required error={err.name?.message}>
              <Input id="f-name" {...register('name')} aria-invalid={!!err.name} />
            </FormField>
            <FormField label="Địa chỉ" htmlFor="f-address" required error={err.address?.message} className="sm:col-span-2">
              <Input id="f-address" {...register('address')} aria-invalid={!!err.address} />
            </FormField>
            <FormField label="Tỉnh/thành" htmlFor="f-province" required error={err.province?.message}>
              <Input id="f-province" {...register('province')} aria-invalid={!!err.province} />
            </FormField>
            <FormField label="Diện tích (ha)" htmlFor="f-area" required error={err.areaHa?.message}>
              <Input id="f-area" type="number" step="0.1" {...register('areaHa', { valueAsNumber: true })} aria-invalid={!!err.areaHa} />
            </FormField>
            <FormField label="Cây trồng" htmlFor="f-crop" required error={err.crop?.message}>
              <Input id="f-crop" {...register('crop')} aria-invalid={!!err.crop} />
            </FormField>
            <FormField label="Giống cây" htmlFor="f-var" error={err.varieties?.message} hint="Phân tách bằng dấu phẩy">
              <Input id="f-var" {...register('varieties')} placeholder="Cam lòng vàng, Cam V2" />
            </FormField>
            <FormField label="Chủ vườn" htmlFor="f-owner" required error={err.ownerName?.message}>
              <Input id="f-owner" {...register('ownerName')} aria-invalid={!!err.ownerName} />
            </FormField>
            <FormField label="Số điện thoại chủ vườn" htmlFor="f-phone" required error={err.ownerPhone?.message}>
              <Input id="f-phone" {...register('ownerPhone')} aria-invalid={!!err.ownerPhone} />
            </FormField>
            <FormField label="Vĩ độ" htmlFor="f-lat" required error={err.lat?.message}>
              <Input id="f-lat" type="number" step="0.0001" {...register('lat', { valueAsNumber: true })} aria-invalid={!!err.lat} />
            </FormField>
            <FormField label="Kinh độ" htmlFor="f-lng" required error={err.lng?.message}>
              <Input id="f-lng" type="number" step="0.0001" {...register('lng', { valueAsNumber: true })} aria-invalid={!!err.lng} />
            </FormField>
            <FormField label="Trạng thái" required>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={(v) => field.onChange(v as FarmStatus)}>
                    <SelectTrigger aria-label="Trạng thái">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(FARM_STATUS_META).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Mô tả" htmlFor="f-desc" error={err.description?.message} className="sm:col-span-2">
              <Textarea id="f-desc" rows={3} {...register('description')} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {farm ? 'Lưu thay đổi' : 'Thêm vườn'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
