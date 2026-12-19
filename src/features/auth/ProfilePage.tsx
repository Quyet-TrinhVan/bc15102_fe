import { zodResolver } from '@hookform/resolvers/zod'
import { KeyRound, Loader2, Save, ShieldCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Badge } from '@/components/common/Badges'
import { FormField } from '@/components/common/FormField'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/misc'
import { PERMISSION_META, ROLE_META } from '@/config/constants'
import { isMockMode } from '@/config/env'
import { useApiMutation } from '@/hooks/useApiMutation'
import { authService } from '@/services'
import { useAuthStore } from '@/stores/authStore'
import { formatDateTime } from '@/utils/date'
import { passwordSchema, phoneSchema } from './schemas'

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự').max(80, 'Tối đa 80 ký tự'),
  phone: phoneSchema,
  organization: z.string().trim().max(120, 'Tối đa 120 ký tự'),
  title: z.string().trim().max(80, 'Tối đa 80 ký tự'),
})

const pwSchema = z
  .object({
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    newPassword: passwordSchema,
    confirm: z.string().min(1, 'Vui lòng nhập lại mật khẩu mới'),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Mật khẩu nhập lại không khớp' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'Mật khẩu mới phải khác mật khẩu hiện tại' })

export default function ProfilePage() {
  const session = useAuthStore((s) => s.session)
  const setUser = useAuthStore((s) => s.setUser)
  const user = session?.user
  const role = session?.role

  const pf = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    values: {
      fullName: user?.fullName ?? '',
      phone: user?.phone ?? '',
      organization: user?.organization ?? '',
      title: user?.title ?? '',
    },
  })
  const pw = useForm<z.infer<typeof pwSchema>>({
    resolver: zodResolver(pwSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
  })

  const saveProfile = useApiMutation(authService.updateProfile, {
    success: 'Đã cập nhật hồ sơ',
    onSuccess: (u) => setUser(u),
  })
  const changePw = useApiMutation(authService.changePassword, {
    success: 'Đã đổi mật khẩu',
    onSuccess: () => pw.reset(),
    onError: (e) => {
      if (e instanceof Error && 'details' in e) {
        const d = (e as { details?: Record<string, string> }).details
        if (d?.currentPassword) pw.setError('currentPassword', { message: d.currentPassword })
      }
    },
  })

  if (!user || !role) return null

  return (
    <div>
      <PageHeader title="Hồ sơ cá nhân" description="Thông tin tài khoản, vai trò và quyền truy cập trong hệ thống." />
      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-5">
          <Card>
            <CardContent className="flex flex-col items-center pt-6 text-center">
              <Avatar name={user.fullName} color={user.avatarColor} className="size-20 text-2xl" />
              <p className="mt-3 text-base font-semibold">{user.fullName}</p>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              <Badge tone={ROLE_META[user.roleCode].tone} className="mt-3">
                {ROLE_META[user.roleCode].label}
              </Badge>
              <dl className="mt-5 w-full space-y-2 border-t pt-4 text-left text-[13px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Tên đăng nhập</dt>
                  <dd className="font-medium">{user.username}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Đăng nhập gần nhất</dt>
                  <dd className="font-medium">{formatDateTime(user.lastLoginAt)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Phiên hết hạn</dt>
                  <dd className="font-medium">{formatDateTime(session.expiresAt)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" /> Quyền của vai trò
                </CardTitle>
                <CardDescription>{role.description}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1.5 text-[13px]">
                {role.permissions.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                    {PERMISSION_META[p]?.label ?? p}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {!isMockMode ? (
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Thông tin tài khoản demo</CardTitle>
                  <CardDescription>Tài khoản demo được cấu hình sẵn trên máy chủ; bản demo không hỗ trợ sửa hồ sơ hay đổi mật khẩu.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  {[
                    ['Họ và tên', user.fullName],
                    ['Email', user.email],
                    ['Số điện thoại', user.phone || 'Chưa có dữ liệu'],
                    ['Đơn vị', user.organization || 'Chưa có dữ liệu'],
                    ['Chức danh', user.title || 'Chưa có dữ liệu'],
                    ['Vai trò', ROLE_META[user.roleCode].label],
                  ].map(([k, v]) => (
                    <div key={k} className="border-b pb-2">
                      <dt className="text-xs text-muted-foreground">{k}</dt>
                      <dd className="font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 rounded-lg bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
                  Quyền hiển thị ở cột bên trái lấy trực tiếp từ máy chủ. Ẩn nút trên giao diện chỉ hỗ trợ trải nghiệm — máy chủ vẫn kiểm tra quyền ở mọi thao tác.
                </p>
              </CardContent>
            </Card>
          </div>
        ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Thông tin cá nhân</CardTitle>
                <CardDescription>Cập nhật họ tên, số điện thoại và đơn vị công tác.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={pf.handleSubmit((v) => saveProfile.mutate(v))} noValidate className="grid gap-4 sm:grid-cols-2">
                <FormField label="Họ và tên" htmlFor="p-name" required error={pf.formState.errors.fullName?.message}>
                  <Input id="p-name" {...pf.register('fullName')} aria-invalid={!!pf.formState.errors.fullName} />
                </FormField>
                <FormField label="Số điện thoại" htmlFor="p-phone" required error={pf.formState.errors.phone?.message}>
                  <Input id="p-phone" {...pf.register('phone')} aria-invalid={!!pf.formState.errors.phone} />
                </FormField>
                <FormField label="Đơn vị" htmlFor="p-org" error={pf.formState.errors.organization?.message}>
                  <Input id="p-org" {...pf.register('organization')} />
                </FormField>
                <FormField label="Chức danh" htmlFor="p-title" error={pf.formState.errors.title?.message}>
                  <Input id="p-title" {...pf.register('title')} />
                </FormField>
                <FormField label="Email" htmlFor="p-email" hint="Liên hệ quản trị viên để đổi email.">
                  <Input id="p-email" value={user.email} disabled readOnly />
                </FormField>
                <div className="flex items-end justify-end sm:col-span-1">
                  <Button type="submit" disabled={saveProfile.isPending || !pf.formState.isDirty}>
                    {saveProfile.isPending ? <Loader2 className="animate-spin" /> : <Save />} Lưu thay đổi
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="size-4 text-primary" /> Đổi mật khẩu
                </CardTitle>
                <CardDescription>Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={pw.handleSubmit((v) => changePw.mutate({ currentPassword: v.currentPassword, newPassword: v.newPassword }))}
                noValidate
                className="grid gap-4 sm:grid-cols-3"
              >
                <FormField label="Mật khẩu hiện tại" htmlFor="pw-cur" error={pw.formState.errors.currentPassword?.message}>
                  <Input id="pw-cur" type="password" autoComplete="current-password" {...pw.register('currentPassword')} />
                </FormField>
                <FormField label="Mật khẩu mới" htmlFor="pw-new" error={pw.formState.errors.newPassword?.message}>
                  <Input id="pw-new" type="password" autoComplete="new-password" {...pw.register('newPassword')} />
                </FormField>
                <FormField label="Nhập lại mật khẩu mới" htmlFor="pw-confirm" error={pw.formState.errors.confirm?.message}>
                  <Input id="pw-confirm" type="password" autoComplete="new-password" {...pw.register('confirm')} />
                </FormField>
                <div className="sm:col-span-3 flex justify-end">
                  <Button type="submit" variant="outline" disabled={changePw.isPending}>
                    {changePw.isPending && <Loader2 className="animate-spin" />} Cập nhật mật khẩu
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
        )}
      </div>
    </div>
  )
}
