import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { DEVICE_STATUS_META } from '@/config/constants'
import { useFarms, usePlots, useSettings, useStationConfig } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { stationService } from '@/services'
import type { DeviceStatus, Station } from '@/types'
import { isApiError } from '@/utils/errors'

const timeList = z
  .string()
  .trim()
  .min(1, 'Nhập ít nhất một giờ chụp')
  .refine((v) => v.split(',').every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t.trim())), 'Định dạng HH:mm, phân tách bằng dấu phẩy')

const schema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Tối thiểu 3 ký tự')
    .max(16, 'Tối đa 16 ký tự')
    .regex(/^[A-Za-z0-9-]+$/, 'Chỉ gồm chữ, số và dấu gạch ngang'),
  name: z.string().trim().min(3, 'Vui lòng nhập tên trạm').max(80),
  farmId: z.string().min(1, 'Vui lòng chọn vườn'),
  plotId: z.string().min(1, 'Vui lòng chọn lô sản xuất'),
  deviceStatus: z.enum(['ONLINE', 'OFFLINE', 'MAINTENANCE', 'ERROR']),
  deviceCode: z.string().trim().min(3, 'Vui lòng nhập mã thiết bị').max(40),
  installPosition: z.string().trim().min(3, 'Vui lòng nhập vị trí lắp đặt').max(160),
  captureTimes: timeList,
  lat: z.number({ error: 'Vĩ độ không hợp lệ' }).min(-90).max(90),
  lng: z.number({ error: 'Kinh độ không hợp lệ' }).min(-180).max(180),
  note: z.string().max(300, 'Tối đa 300 ký tự'),
})
type Values = z.infer<typeof schema>

export function StationFormDialog({ open, onOpenChange, station }: { open: boolean; onOpenChange: (o: boolean) => void; station?: Station }) {
  const farms = useFarms()
  const settings = useSettings()
  const cfg = useStationConfig(station?.id)
  const form = useForm<Values>({ resolver: zodResolver(schema) })
  const { register, handleSubmit, formState, reset, watch, setValue, setError } = form
  const farmId = watch('farmId')
  const plots = usePlots(farmId || undefined)

  useEffect(() => {
    if (!open) return
    const f = farms.data?.[0]?.farm
    reset(
      station
        ? {
            code: station.code,
            name: station.name,
            farmId: station.farmId,
            plotId: station.plotId,
            deviceStatus: station.deviceStatus,
            deviceCode: cfg.data?.deviceCode ?? '',
            installPosition: cfg.data?.installPosition ?? '',
            captureTimes: (cfg.data?.captureTimes ?? ['07:00']).join(', '),
            lat: station.location.lat,
            lng: station.location.lng,
            note: station.note,
          }
        : {
            code: '',
            name: '',
            farmId: f?.id ?? '',
            plotId: '',
            deviceStatus: 'OFFLINE',
            deviceCode: '',
            installPosition: '',
            captureTimes: (settings.data?.schedule.defaultCaptureTimes ?? ['07:00']).join(', '),
            lat: f?.location.lat ?? 20.7047,
            lng: f?.location.lng ?? 105.3288,
            note: '',
          },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, station, cfg.data, reset])

  const mutation = useApiMutation(
    (v: Values) => {
      const input = { ...v, deviceStatus: v.deviceStatus as DeviceStatus, captureTimes: v.captureTimes.split(',').map((t) => t.trim()) }
      return station ? stationService.update(station.id, input) : stationService.create(input)
    },
    {
      success: station ? 'Đã cập nhật trạm giám sát' : 'Đã thêm trạm giám sát',
      onSuccess: () => onOpenChange(false),
      onError: (e) => {
        if (isApiError(e) && e.details?.code) setError('code', { message: e.details.code })
        if (isApiError(e) && e.details?.plotId) setError('plotId', { message: e.details.plotId })
      },
    },
  )
  const err = formState.errors
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{station ? `Chỉnh sửa trạm ${station.code}` : 'Thêm trạm giám sát'}</DialogTitle>
          <DialogDescription>Trạm bẫy dính thông minh: cọc trạm, bẫy dính vàng, camera và đèn chớp.</DialogDescription>
        </DialogHeader>
        <form noValidate className="contents" onSubmit={handleSubmit((v) => mutation.mutate(v))}>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Mã trạm" htmlFor="s-code" required error={err.code?.message} hint="vd: CP-03">
              <Input id="s-code" className="uppercase" {...register('code')} aria-invalid={!!err.code} />
            </FormField>
            <FormField label="Tên trạm" htmlFor="s-name" required error={err.name?.message}>
              <Input id="s-name" {...register('name')} aria-invalid={!!err.name} />
            </FormField>
            <FormField label="Vườn" htmlFor="s-farm" required error={err.farmId?.message}>
              <NativeSelect id="s-farm" {...register('farmId', { onChange: () => setValue('plotId', '') })} aria-invalid={!!err.farmId}>
                <option value="">— Chọn vườn —</option>
                {(farms.data ?? []).map((f) => (
                  <option key={f.farm.id} value={f.farm.id}>
                    {f.farm.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Lô sản xuất" htmlFor="s-plot" required error={err.plotId?.message}>
              <NativeSelect id="s-plot" {...register('plotId')} aria-invalid={!!err.plotId}>
                <option value="">— Chọn lô —</option>
                {(plots.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Mã thiết bị" htmlFor="s-device" required error={err.deviceCode?.message}>
              <Input id="s-device" {...register('deviceCode')} placeholder="AGT-CAM-2611-003" aria-invalid={!!err.deviceCode} />
            </FormField>
            <FormField label="Trạng thái thiết bị" htmlFor="s-status" required hint="Trạng thái Trực tuyến chỉ do thiết bị báo về, không chọn tay">
              <NativeSelect id="s-status" {...register('deviceStatus')}>
                {Object.entries(DEVICE_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k} disabled={k === 'ONLINE' && station?.deviceStatus !== 'ONLINE'}>
                    {v.label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Vị trí lắp đặt" htmlFor="s-pos" required error={err.installPosition?.message} className="sm:col-span-2">
              <Input id="s-pos" {...register('installPosition')} placeholder="vd: Giữa lô, hàng 10 – cây 05" aria-invalid={!!err.installPosition} />
            </FormField>
            <FormField label="Lịch chụp ảnh" htmlFor="s-times" required error={err.captureTimes?.message} hint="Giờ HH:mm, phân tách bằng dấu phẩy">
              <Input id="s-times" {...register('captureTimes')} aria-invalid={!!err.captureTimes} />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Vĩ độ" htmlFor="s-lat" required error={err.lat?.message}>
                <Input id="s-lat" type="number" step="0.0001" {...register('lat', { valueAsNumber: true })} />
              </FormField>
              <FormField label="Kinh độ" htmlFor="s-lng" required error={err.lng?.message}>
                <Input id="s-lng" type="number" step="0.0001" {...register('lng', { valueAsNumber: true })} />
              </FormField>
            </div>
            <FormField label="Ghi chú" htmlFor="s-note" error={err.note?.message} className="sm:col-span-2">
              <Textarea id="s-note" rows={2} {...register('note')} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {station ? 'Lưu thay đổi' : 'Thêm trạm'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
