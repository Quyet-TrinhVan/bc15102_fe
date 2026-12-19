import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CheckCircle2, Loader2, MailCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { FormField } from '@/components/common/FormField'
import { Logo } from '@/components/common/Illustrations'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { authService } from '@/services'
import type { ForgotPasswordResult } from '@/types'
import { formatTime } from '@/utils/date'
import { errorMessage } from '@/utils/errors'
import { passwordSchema } from './schemas'

const step1 = z.object({ identifier: z.string().trim().min(1, 'Vui lòng nhập email hoặc tên đăng nhập') })
const step2 = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, 'Mã xác nhận gồm 6 chữ số'),
    newPassword: passwordSchema,
    confirm: z.string().min(1, 'Vui lòng nhập lại mật khẩu'),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Mật khẩu nhập lại không khớp' })

export default function ForgotPasswordPage() {
  const [request, setRequest] = useState<ForgotPasswordResult | null>(null)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const f1 = useForm<z.infer<typeof step1>>({ resolver: zodResolver(step1), defaultValues: { identifier: '' } })
  const f2 = useForm<z.infer<typeof step2>>({ resolver: zodResolver(step2), defaultValues: { code: '', newPassword: '', confirm: '' } })

  const submit1 = f1.handleSubmit(async (v) => {
    setError(null)
    try {
      setRequest(await authService.forgotPassword(v.identifier))
    } catch (e) {
      setError(errorMessage(e))
    }
  })
  const submit2 = f2.handleSubmit(async (v) => {
    if (!request) return
    setError(null)
    try {
      await authService.resetPassword({ requestId: request.requestId, code: v.code, newPassword: v.newPassword })
      setDone(true)
    } catch (e) {
      setError(errorMessage(e))
    }
  })

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-sm sm:p-8">
        <Logo />
        {done ? (
          <div className="mt-8 text-center">
            <CheckCircle2 className="mx-auto size-12 text-success" />
            <h1 className="mt-3 text-xl font-semibold">Đặt lại mật khẩu thành công</h1>
            <p className="mt-2 text-sm text-muted-foreground">Bạn có thể đăng nhập bằng mật khẩu mới.</p>
            <Button asChild className="mt-6 w-full">
              <Link to="/login">Về trang đăng nhập</Link>
            </Button>
          </div>
        ) : (
          <>
            <h1 className="mt-8 text-xl font-semibold">Quên mật khẩu</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {request ? 'Nhập mã xác nhận và mật khẩu mới.' : 'Nhập email hoặc tên đăng nhập để nhận mã xác nhận đặt lại mật khẩu.'}
            </p>
            {error && (
              <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}
            {!request ? (
              <form onSubmit={submit1} noValidate className="mt-5 space-y-4">
                <FormField label="Email hoặc tên đăng nhập" htmlFor="fp-id" error={f1.formState.errors.identifier?.message}>
                  <Input id="fp-id" placeholder="vd: farmer@agriguard.demo" {...f1.register('identifier')} aria-invalid={!!f1.formState.errors.identifier} />
                </FormField>
                <Button type="submit" className="w-full" disabled={f1.formState.isSubmitting}>
                  {f1.formState.isSubmitting && <Loader2 className="animate-spin" />} Gửi mã xác nhận
                </Button>
              </form>
            ) : (
              <form onSubmit={submit2} noValidate className="mt-5 space-y-4">
                <div className="rounded-lg border border-dashed border-secondary bg-secondary/10 p-3.5 text-sm">
                  <p className="flex items-center gap-2 font-medium">
                    <MailCheck className="size-4 text-primary" /> Mô phỏng gửi email tới {request.maskedEmail}
                  </p>
                  <p className="mt-1.5 text-muted-foreground">
                    Bản demo không gửi email thật. Mã xác nhận của bạn:{' '}
                    <span className="tabular rounded bg-card px-1.5 py-0.5 font-mono text-base font-semibold text-foreground">{request.demoCode}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Hiệu lực đến {formatTime(request.expiresAt)}.</p>
                </div>
                <FormField label="Mã xác nhận" htmlFor="fp-code" error={f2.formState.errors.code?.message}>
                  <Input id="fp-code" inputMode="numeric" maxLength={6} {...f2.register('code')} aria-invalid={!!f2.formState.errors.code} />
                </FormField>
                <FormField label="Mật khẩu mới" htmlFor="fp-new" error={f2.formState.errors.newPassword?.message} hint="Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số">
                  <Input id="fp-new" type="password" autoComplete="new-password" {...f2.register('newPassword')} aria-invalid={!!f2.formState.errors.newPassword} />
                </FormField>
                <FormField label="Nhập lại mật khẩu mới" htmlFor="fp-confirm" error={f2.formState.errors.confirm?.message}>
                  <Input id="fp-confirm" type="password" autoComplete="new-password" {...f2.register('confirm')} aria-invalid={!!f2.formState.errors.confirm} />
                </FormField>
                <Button type="submit" className="w-full" disabled={f2.formState.isSubmitting}>
                  {f2.formState.isSubmitting && <Loader2 className="animate-spin" />} Đặt lại mật khẩu
                </Button>
                <button type="button" className="w-full text-sm text-muted-foreground hover:text-foreground" onClick={() => setRequest(null)}>
                  Gửi lại mã
                </button>
              </form>
            )}
            <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              <ArrowLeft className="size-4" /> Quay lại đăng nhập
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
