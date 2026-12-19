import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildUrl, http, onUnauthorized, parseContentDisposition, toApiError } from '@/services/api/httpClient'
import { ApiError } from '@/types'

function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  }
}
const SESSION_KEY = 'agriguard.auth.session'

beforeEach(() => {
  vi.stubGlobal('window', { localStorage: memoryStorage(), sessionStorage: memoryStorage() })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

describe('buildUrl', () => {
  it('drops empty, null and ALL values and repeats array params', () => {
    const url = buildUrl('/detections', { a: undefined, b: null, c: '', d: 'ALL', e: 'x', ids: ['1', '2'], n: 0 }, 'http://h/api/v1')
    expect(url).toBe('http://h/api/v1/detections?e=x&ids=1&ids=2&n=0')
  })
})

describe('toApiError', () => {
  it('maps status to code and keeps backend Vietnamese detail + request id', () => {
    const e = toApiError(409, { detail: 'Ảnh đã được xử lý.', error: { code: 'IMAGE_ALREADY_PROCESSED', message: 'x', request_id: 'r1' } }, 'hdr')
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('CONFLICT')
    expect(e.status).toBe(409)
    expect(e.message).toBe('Ảnh đã được xử lý.')
    expect(e.errorCode).toBe('IMAGE_ALREADY_PROCESSED')
    expect(e.requestId).toBe('r1') // request_id trong body (backend đặt trùng header X-Request-ID)
  })
  it('falls back to a Vietnamese message when the body is empty', () => {
    const e = toApiError(503, null)
    expect(e.code).toBe('UNAVAILABLE')
    expect(e.message.length).toBeGreaterThan(0)
  })
})

describe('parseContentDisposition', () => {
  it('prefers RFC 5987 filename*', () => {
    expect(parseContentDisposition(`attachment; filename="bao-cao.csv"; filename*=UTF-8''B%C3%A1o%20c%C3%A1o.csv`)).toBe('Báo cáo.csv')
    expect(parseContentDisposition('attachment; filename="a.csv"')).toBe('a.csv')
    expect(parseContentDisposition(null)).toBeNull()
  })
})

describe('http()', () => {
  it('returns undefined for 204 and never falls back to mock data', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    await expect(http('DELETE', '/x')).resolves.toBeUndefined()
  })

  it('sends FormData without forcing a Content-Type (browser sets the multipart boundary)', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => json(201, { ok: true }))
    vi.stubGlobal('fetch', f)
    const fd = new FormData()
    fd.append('stationId', '1')
    await http('POST', '/detections/analyze', { body: fd })
    const init = f.mock.calls[0][1] as RequestInit
    expect(init.body).toBe(fd)
    expect(new Headers(init.headers).has('Content-Type')).toBe(false)
  })

  it('attaches the bearer token from storage and emits unauthorized on 401 with a token', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ accessToken: 'tok-123', expiresAt: '2999-01-01T00:00:00Z', remember: true }))
    const f = vi.fn(async (_url: string, _init?: RequestInit) => json(401, { detail: 'Phiên đăng nhập đã hết hạn.' }))
    vi.stubGlobal('fetch', f)
    const seen = vi.fn()
    const off = onUnauthorized(seen)
    await expect(http('GET', '/auth/me')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 })
    expect(new Headers((f.mock.calls[0][1] as RequestInit).headers).get('Authorization')).toBe('Bearer tok-123')
    expect(seen).toHaveBeenCalledTimes(1)
    off?.()
  })

  it('does not emit unauthorized for anonymous requests (wrong password at login)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(401, { detail: 'Tên đăng nhập hoặc mật khẩu không đúng.' })))
    const seen = vi.fn()
    const off = onUnauthorized(seen)
    await expect(http('POST', '/auth/login', { body: {}, anonymous: true })).rejects.toMatchObject({ status: 401 })
    expect(seen).not.toHaveBeenCalled()
    off?.()
  })

  it('maps network failures to NETWORK and aborts to TIMEOUT without retrying', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('fetch', f)
    await expect(http('POST', '/x', { body: {} })).rejects.toMatchObject({ code: 'NETWORK' })
    expect(f).toHaveBeenCalledTimes(1)

    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_u: string, init?: RequestInit) =>
          new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))),
      ),
    )
    await expect(http('GET', '/slow', { timeoutMs: 20 })).rejects.toMatchObject({ code: 'TIMEOUT' })
  })
})

describe('reportService.download (RPT-06, BE-10A FIX-02)', () => {
  const csv = () => new Response('\ufeffa,b\n', { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8' } })
  it('prefers the UTF-8 filename* of Content-Disposition', async () => {
    const res = csv()
    res.headers.set('Content-Disposition', `attachment; filename="BC-0001_tong-quan.csv"; filename*=UTF-8''BC-0001_T%E1%BB%95ng%20quan.csv`)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res))
    const { httpServices } = await import('@/services/api')
    const f = await httpServices.reportService.download('1', 'fallback.csv')
    expect(f.fileName).toBe('BC-0001_Tổng quan.csv')
    expect(f.contentType).toContain('text/csv')
    expect(await f.blob.text()).toContain('a,b')
  })
  it('falls back to the report metadata name when the header is not readable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(csv()))
    const { httpServices } = await import('@/services/api')
    expect((await httpServices.reportService.download('7', 'BC-0007.csv')).fileName).toBe('BC-0007.csv')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(csv()))
    expect((await httpServices.reportService.download('7')).fileName).toBe('bao-cao-7.csv')
  })
})
