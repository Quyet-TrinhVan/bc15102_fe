import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/common/FormField'
import { Logo, OrchardIllustration } from '@/components/common/Illustrations'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ROLE_META } from '@/config/constants'
import { DEMO_ACCOUNTS } from '@/config/demoAccounts'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/utils/cn'
import { errorMessage } from '@/utils/errors'

const schema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập hoặc email').max(120, 'Tối đa 120 ký tự'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu').max(256, 'Tối đa 256 ký tự'),
  remember: z.boolean(),
})
type FormValues = z.infer<typeof schema>

export default function LoginPage() {
  const login = useAuthStore((s) => s.login)
  const navigate = useNavigate()
  const location = useLocation()
  const [showPw, setShowPw] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: '', password: '', remember: true },
  })
  const { register, handleSubmit, formState, setValue, watch, setFocus } = form

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      const session = await login(values)
      toast.success(`Xin chào, ${session.user.fullName}!`)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/dashboard', { replace: true })
    } catch (err) {
      setServerError(errorMessage(err))
    }
  })

  // Chỉ điền tên đăng nhập; mật khẩu do người dùng nhập (không có mật khẩu trong mã nguồn).
  const applyDemo = (email: string) => {
    setValue('identifier', email, { shouldValidate: true })
    setServerError(null)
    setFocus('password')
  }

  return (
    <div className="grid min-h-dvh bg-card lg:grid-cols-[1.05fr_1fr]">
      {/* Cột trái: hình ảnh & thông điệp */}
      <div className="relative hidden overflow-hidden bg-sidebar lg:block">
        <OrchardIllustration className="absolute inset-0" variant={2} />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d2d1b]/90 via-[#0d2d1b]/35 to-[#0d2d1b]/10" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-12">
          <Logo light />
          <div className="max-w-lg text-white">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-medium backdrop-blur">
              <ShieldCheck className="size-3.5 text-secondary" /> Trạm bẫy dính thông minh · Thị giác máy tính
            </p>
            <h1 className="text-3xl leading-tight font-semibold xl:text-4xl">Chủ động giám sát – Bảo vệ mùa vụ</h1>
            <p className="mt-4 text-[15px] leading-relaxed text-white/80">
              Nền tảng giám sát rầy chổng cánh trên cây có múi: trạm bẫy dính tự chụp ảnh theo lịch, AI nhận diện và đếm rầy, cảnh báo sớm
              theo ngưỡng và lưu nhật ký canh tác điện tử cho từng vườn.
            </p>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6 text-sm">
              <div>
                <dt className="text-white/60">Giám sát</dt>
                <dd className="mt-1 font-semibold">Ảnh bẫy hằng ngày</dd>
              </div>
              <div>
                <dt className="text-white/60">Cảnh báo</dt>
                <dd className="mt-1 font-semibold">4 cấp độ</dd>
              </div>
              <div>
                <dt className="text-white/60">Nhật ký</dt>
                <dd className="mt-1 font-semibold">Truy xuất mùa vụ</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Cột phải: biểu mẫu đăng nhập */}
      <div className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Đăng nhập</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">Truy cập hệ thống giám sát dịch hại AgriGuard AI.</p>

          <form onSubmit={onSubmit} noValidate className="mt-7 space-y-4">
            {serverError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {serverError}
              </div>
            )}
            <FormField label="Tên đăng nhập hoặc email" htmlFor="identifier" error={formState.errors.identifier?.message}>
              <div className="relative">
                <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="identifier"
                  autoComplete="username"
                  placeholder="vd: farmer@agriguard.demo"
                  className="h-11 pl-9"
                  aria-invalid={!!formState.errors.identifier}
                  {...register('identifier')}
                />
              </div>
            </FormField>
            <FormField label="Mật khẩu" htmlFor="password" error={formState.errors.password?.message}>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  className="h-11 pr-10 pl-9"
                  aria-invalid={!!formState.errors.password}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-muted"
                  aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </FormField>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Checkbox id="remember" checked={watch('remember')} onCheckedChange={(v) => setValue('remember', v === true)} />
                <Label htmlFor="remember" className="font-normal">
                  Ghi nhớ đăng nhập
                </Label>
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={formState.isSubmitting}>
              {formState.isSubmitting ? <Loader2 className="animate-spin" /> : <ArrowRight />}
              {formState.isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </form>

          <div className="mt-8 rounded-xl border border-dashed border-secondary bg-secondary/10 p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[13px] font-semibold">Tài khoản demo</p>
              <span className="text-[11px] text-muted-foreground">Mật khẩu do Project Owner cung cấp</span>
            </div>
            <div className="grid gap-2">
              {DEMO_ACCOUNTS.map((a) => {
                const active = watch('identifier') === a.email
                return (
                  <button
                    key={a.email}
                    type="button"
                    onClick={() => applyDemo(a.email)}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2 text-left transition hover:border-primary/40 hover:bg-primary-soft/40',
                      active && 'border-primary bg-primary-soft/60',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold">{ROLE_META[a.role].label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{a.email}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-primary">{active ? 'Đã chọn' : 'Dùng'}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              Xác thực demo chỉ phục vụ trình diễn, không phải cơ chế bảo mật cho môi trường production. Phiên đăng nhập được lưu trong trình duyệt này.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
