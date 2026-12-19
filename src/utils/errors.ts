import { ApiError } from '@/types'

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}

export function isApiError(err: unknown, code?: ApiError['code']): err is ApiError {
  return err instanceof ApiError && (!code || err.code === code)
}
