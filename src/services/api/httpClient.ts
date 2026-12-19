/**
 * HTTP client cho backend FastAPI (VITE_API_MODE=http — chế độ mặc định).
 *
 * Quy ước backend (RESPONSE_STANDARD / ADR-030):
 *  - Thành công trả trực tiếp object hoặc JSON array (không có wrapper `data`).
 *  - DELETE / logout / read → 204 không body.
 *  - Lỗi: { detail, errors?, error: { code, message, request_id } } + header X-Request-ID.
 *
 * Client này KHÔNG có cơ chế tự chuyển sang mock khi lỗi, KHÔNG tự retry mutation,
 * KHÔNG log token. Mọi lỗi được ném ra dưới dạng ApiError có thông điệp tiếng Việt.
 */
import { env } from '@/config/env'
import { ApiError, type ApiErrorCode } from '@/types'
import { tokenStorage } from '../tokenStorage'

export type QueryValue = string | number | boolean | undefined | null | readonly string[]
export type Query = Record<string, QueryValue>

export interface RequestOptions {
  query?: Query
  /** JSON body (object) hoặc FormData (multipart — trình duyệt tự đặt boundary). */
  body?: unknown
  signal?: AbortSignal
  /** Thời gian chờ riêng (ms); mặc định env.requestTimeoutMs. */
  timeoutMs?: number
  /** Kiểu dữ liệu mong đợi khi thành công. */
  responseType?: 'json' | 'blob'
  /** Không gắn Authorization (ví dụ đăng nhập). */
  anonymous?: boolean
}

export interface BlobResponse {
  blob: Blob
  fileName: string | null
  contentType: string
}

/** Thành phần URL được chấp nhận trong query: bỏ giá trị rỗng, null, undefined và "ALL". */
export function buildUrl(path: string, query?: Query, base = env.apiBaseUrl): string {
  const url = new URL(base.replace(/\/$/, '') + path)
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v == null || v === '' || v === 'ALL') continue
      if (Array.isArray(v)) {
        for (const item of v) if (item != null && item !== '') url.searchParams.append(k, String(item))
      } else url.searchParams.set(k, String(v))
    }
  }
  return url.toString()
}

const STATUS_CODE: Record<number, ApiErrorCode> = {
  400: 'VALIDATION',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  411: 'LENGTH_REQUIRED',
  413: 'TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA',
  422: 'VALIDATION',
  429: 'RATE_LIMITED',
  500: 'SERVER',
  501: 'NOT_IMPLEMENTED',
  502: 'UNAVAILABLE',
  503: 'UNAVAILABLE',
  504: 'TIMEOUT',
}

/** Thông điệp dự phòng (tiếng Việt) khi backend không trả `detail` đọc được. */
const FALLBACK_MESSAGE: Partial<Record<ApiErrorCode, string>> = {
  UNAUTHORIZED: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu được yêu cầu.',
  VALIDATION: 'Dữ liệu gửi lên không hợp lệ.',
  CONFLICT: 'Yêu cầu xung đột với trạng thái hiện tại của dữ liệu.',
  TOO_LARGE: 'Dữ liệu gửi lên vượt quá kích thước cho phép.',
  UNSUPPORTED_MEDIA: 'Định dạng tệp không được hỗ trợ.',
  RATE_LIMITED: 'Thao tác quá nhiều lần. Vui lòng thử lại sau.',
  SERVER: 'Máy chủ gặp lỗi. Vui lòng thử lại sau.',
  UNAVAILABLE: 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.',
  TIMEOUT: 'Máy chủ phản hồi quá thời gian cho phép.',
  NOT_IMPLEMENTED: 'Chức năng chưa được hỗ trợ.',
}

type ErrorBody = {
  detail?: unknown
  message?: unknown
  errors?: unknown
  error?: { code?: unknown; message?: unknown; request_id?: unknown }
}

function asFieldErrors(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const out: Record<string, string> = {}
  for (const [k, msg] of Object.entries(v as Record<string, unknown>)) if (typeof msg === 'string') out[k] = msg
  return Object.keys(out).length ? out : undefined
}

/** Chuẩn hóa một response lỗi của backend thành ApiError (không bao giờ trả "thành công rỗng"). */
export function toApiError(status: number, data: unknown, requestIdHeader?: string | null): ApiError {
  const code = STATUS_CODE[status] ?? (status >= 500 ? 'SERVER' : 'UNKNOWN')
  const body = (data && typeof data === 'object' ? data : {}) as ErrorBody
  const detail =
    typeof body.detail === 'string' && body.detail.trim()
      ? body.detail
      : typeof body.error?.message === 'string'
        ? body.error.message
        : typeof body.message === 'string'
          ? body.message
          : undefined
  const message = detail ?? FALLBACK_MESSAGE[code] ?? `Yêu cầu thất bại (HTTP ${status}).`
  const errorCode = typeof body.error?.code === 'string' ? body.error.code : undefined
  const requestId = (typeof body.error?.request_id === 'string' ? body.error.request_id : undefined) ?? requestIdHeader ?? undefined
  return new ApiError(code, message, status, asFieldErrors(body.errors), { errorCode, requestId })
}

/** Lấy tên tệp từ Content-Disposition (ưu tiên filename*=UTF-8''…). */
export function parseContentDisposition(header: string | null): string | null {
  if (!header) return null
  const star = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(header)
  if (star?.[2]) {
    try {
      return decodeURIComponent(star[2].trim().replace(/^"|"$/g, ''))
    } catch {
      /* rơi xuống filename= */
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header)
  return plain?.[1]?.trim() ?? null
}

/** Sự kiện toàn cục khi backend báo 401 cho một request có token (phiên hết hạn / backend khởi động lại). */
type UnauthorizedListener = () => void
const unauthorizedListeners = new Set<UnauthorizedListener>()
export function onUnauthorized(listener: UnauthorizedListener) {
  unauthorizedListeners.add(listener)
  return () => {
    unauthorizedListeners.delete(listener)
  }
}

export async function http<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const session = options.anonymous ? null : tokenStorage.get()
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers: Record<string, string> = {
    Accept: options.responseType === 'blob' ? '*/*' : 'application/json',
  }
  // FormData: KHÔNG đặt Content-Type — trình duyệt tự thêm multipart boundary.
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (session) headers.Authorization = `Bearer ${session.accessToken}`

  const controller = new AbortController()
  const timeoutMs = options.timeoutMs ?? env.requestTimeoutMs
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onExternalAbort = () => controller.abort()
  if (options.signal) {
    if (options.signal.aborted) controller.abort()
    else options.signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  let res: Response
  try {
    res = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
      signal: controller.signal,
      credentials: 'omit',
    })
  } catch (err) {
    if (timedOut) throw new ApiError('TIMEOUT', 'Máy chủ phản hồi quá thời gian cho phép. Vui lòng thử lại.', 0)
    if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new ApiError('ABORTED', 'Yêu cầu đã bị hủy.', 0)
    }
    throw new ApiError('NETWORK', 'Không kết nối được máy chủ AgriGuard. Kiểm tra backend đang chạy và địa chỉ VITE_API_BASE_URL.', 0)
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onExternalAbort)
  }

  const requestId = res.headers.get('X-Request-ID')

  if (!res.ok) {
    const data: unknown = await res.json().catch(() => null)
    const error = toApiError(res.status, data, requestId)
    if (res.status === 401 && session) unauthorizedListeners.forEach((l) => l())
    throw error
  }

  if (res.status === 204 || res.status === 205) return undefined as T

  if (options.responseType === 'blob') {
    const contentType = res.headers.get('Content-Type') ?? 'application/octet-stream'
    // Không tải JSON lỗi dưới dạng tệp: endpoint tải tệp không bao giờ trả JSON khi thành công.
    if (contentType.includes('application/json')) {
      const data: unknown = await res.json().catch(() => null)
      throw toApiError(500, data, requestId)
    }
    const blob = await res.blob()
    const result: BlobResponse = { blob, contentType, fileName: parseContentDisposition(res.headers.get('Content-Disposition')) }
    return result as T
  }

  const text = await res.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiError('SERVER', 'Máy chủ trả về dữ liệu không đọc được.', res.status, undefined, { requestId: requestId ?? undefined })
  }
}

type Opts = Omit<RequestOptions, 'body' | 'query'>

export const get = <T>(path: string, query?: Query, opts: Opts = {}) => http<T>('GET', path, { ...opts, query })
export const post = <T>(path: string, body?: unknown, opts: Opts = {}) => http<T>('POST', path, { ...opts, body })
export const put = <T>(path: string, body?: unknown, opts: Opts = {}) => http<T>('PUT', path, { ...opts, body })
export const patch = <T>(path: string, body?: unknown, opts: Opts = {}) => http<T>('PATCH', path, { ...opts, body })
export const del = <T = void>(path: string, opts: Opts = {}) => http<T>('DELETE', path, opts)
export const getBlob = (path: string, opts: Opts = {}) => http<BlobResponse>('GET', path, { ...opts, responseType: 'blob' })
