import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ROLE_META } from '@/config/constants'
import { passwordSchema, phoneSchema } from '@/features/auth/schemas'
import { useApiMutation } from '@/hooks/useApiMutation'
import { userService } from '@/services'
import type { RoleCode, User } from '@/types'
import { isApiError } from '@/utils/errors'

const base = z.object({
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên').max(80, 'Tối đa 80 ký tự'),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  username: z
    .string()
    .trim()
    .min(3, 'Tối thiểu 3 ký tự')
    .max(30, 'Tối đa 30 ký tự')
    .regex(/^[a-z0-9._]+$/, 'Chỉ gồm chữ thường không dấu, số, dấu chấm, gạch dưới'),
  phone: phoneSchema,
  roleCode: z.enum(['ADMIN', 'FARMER', 'TECHNICIAN']),
  organization: z.string().trim().min(2, 'Vui lòng nhập đơn vị').max(120, 'Tối đa 120 ký tự'),
  title: z.string().trim().min(2, 'Vui lòng nhập chức danh').max(80, 'Tối đa 80 ký tự'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  password: z.string(),
})
type Values = z.infer<typeof base>

const empty: Values = {
  fullName: '',
  email: '',
  username: '',
  phone: '',
  roleCode: 'FARMER',
  organization: 'Vườn cam Cao Phong',
  title: '',
  status: 'ACTIVE',
  password: '',
}

export function UserFormDialog({ open, onOpenChange, user }: { open: boolean; onOpenChange: (o: boolean) => void; user?: User }) {
  // Tạo mới: bắt buộc mật khẩu; chỉnh sửa: để trống = giữ nguyên
  const schema = base.superRefine((v, ctx) => {
    if (!user || v.password) {
      const r = passwordSchema.safeParse(v.password)
      if (!r.success) ctx.addIssue({ code: 'custom', path: ['password'], message: r.error.issues[0]?.message ?? 'Mật khẩu không hợp lệ' })
    }
  })
  const { register, handleSubmit, formState, reset, control, setError } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty })

  useEffect(() => {
    if (!open) return
    reset(
      user
        ? {
            fullName: user.fullName,
            email: user.email,
            username: user.username,
            phone: user.phone,
            roleCode: user.roleCode,
            organization: user.organization,
            title: user.title,
            status: user.status,
            password: '',
          }
        : empty,
    )
  }, [open, user, reset])

  const mutation = useApiMutation(
    (v: Values) => {
      const input = { ...v, password: v.password || undefined }
      return user ? userService.update(user.id, input) : userService.create(input)
    },
    {
      success: user ? 'Đã cập nhật người dùng' : 'Đã thêm người dùng',
      onSuccess: () => onOpenChange(false),
      onError: (e) => {
        const d = isApiError(e) ? e.details : undefined
        if (d?.email) setError('email', { message: d.email })
        if (d?.username) setError('username', { message: d.username })
      },
    },
  )
  const err = formState.errors

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{user ? 'Chỉnh sửa người dùng' : 'Thêm người dùng demo'}</DialogTitle>
          <DialogDescription>Tài khoản chỉ tồn tại trong dữ liệu demo trên trình duyệt này.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate className="contents">
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Họ và tên" htmlFor="u-name" required error={err.fullName?.message}>
              <Input id="u-name" {...register('fullName')} aria-invalid={!!err.fullName} />
            </FormField>
            <FormField label="Email" htmlFor="u-email" required error={err.email?.message}>
              <Input id="u-email" type="email" autoComplete="off" {...register('email')} aria-invalid={!!err.email} />
            </FormField>
            <FormField label="Tên đăng nhập" htmlFor="u-username" required error={err.username?.message}>
              <Input id="u-username" autoComplete="off" {...register('username')} aria-invalid={!!err.username} />
            </FormField>
            <FormField label="Số điện thoại" htmlFor="u-phone" required error={err.phone?.message}>
              <Input id="u-phone" {...register('phone')} aria-invalid={!!err.phone} />
            </FormField>
            <FormField label="Vai trò" required error={err.roleCode?.message}>
              <Controller
                control={control}
                name="roleCode"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={(v) => field.onChange(v as RoleCode)}>
                    <SelectTrigger aria-label="Vai trò">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(ROLE_META) as RoleCode[]).map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_META[r].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Trạng thái" required>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Trạng thái">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                      <SelectItem value="INACTIVE">Tạm khóa</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Đơn vị" htmlFor="u-org" required error={err.organization?.message}>
              <Input id="u-org" {...register('organization')} aria-invalid={!!err.organization} />
            </FormField>
            <FormField label="Chức danh" htmlFor="u-title" required error={err.title?.message}>
              <Input id="u-title" {...register('title')} aria-invalid={!!err.title} />
            </FormField>
            <FormField
              label={user ? 'Mật khẩu mới' : 'Mật khẩu'}
              htmlFor="u-pw"
              required={!user}
              error={err.password?.message}
              hint={user ? 'Để trống nếu không đổi mật khẩu' : 'Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số'}
              className="sm:col-span-2"
            >
              <Input id="u-pw" type="password" autoComplete="new-password" {...register('password')} aria-invalid={!!err.password} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />} {user ? 'Lưu thay đổi' : 'Thêm người dùng'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
