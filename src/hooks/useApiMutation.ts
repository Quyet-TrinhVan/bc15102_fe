import { useMutation, useQueryClient, type UseMutationOptions } from '@tanstack/react-query'
import { toast } from 'sonner'
import { errorMessage } from '@/utils/errors'

/**
 * Mutation chuẩn: hiển thị toast lỗi/thành công và làm mới toàn bộ dữ liệu liên quan
 * (dữ liệu mock liên kết chặt — ví dụ lưu kết quả AI ảnh hưởng Dashboard, cảnh báo, báo cáo).
 */
export function useApiMutation<TData, TVars>(
  fn: (vars: TVars) => Promise<TData>,
  options: {
    success?: string | ((data: TData, vars: TVars) => string | undefined)
    errorPrefix?: string
    onSuccess?: (data: TData, vars: TVars) => void
    onError?: (err: unknown) => void
    silentError?: boolean
  } & Omit<UseMutationOptions<TData, unknown, TVars>, 'mutationFn' | 'onSuccess' | 'onError'> = {},
) {
  const qc = useQueryClient()
  const { success, errorPrefix, onSuccess, onError, silentError, ...rest } = options
  return useMutation<TData, unknown, TVars>({
    mutationFn: fn,
    ...rest,
    onSuccess: async (data, vars) => {
      await qc.invalidateQueries()
      const msg = typeof success === 'function' ? success(data, vars) : success
      if (msg) toast.success(msg)
      onSuccess?.(data, vars)
    },
    onError: (err) => {
      if (!silentError) toast.error(errorPrefix ? `${errorPrefix}: ${errorMessage(err)}` : errorMessage(err))
      onError?.(err)
    },
  })
}
