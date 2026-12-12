import type { ApiErrorBody, ErrorCode } from '@/domain/api'
import type { LText } from '@/domain/types'

/**
 * Backend (`C:\BACKEND APPS\NestJS_Med`, 3077) bilan HTTP. Ishlab chiqishda `/api` Vite orqali uzatiladi
 * (`vite.config.ts`); tayyor ilovani backend o'zi beradi — manzil nisbiy. Boshqa serverda bo'lsa — `VITE_API_URL`.
 */
export const SERVER_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const BASE = `${SERVER_URL}/api`

/**
 * Backend xatosi: `{ statusCode, code, message, text: { uz, ru }, detail? }` — `text` foydalanuvchiga ko'rsatiladi
 * (`api/errors.ts → errorText`). Server javob bermasa — `status: 0`, `code: 'network'`.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: ErrorCode | 'network' | 'unknown'
  readonly text?: LText
  readonly detail?: string

  constructor(status: number, code: ApiError['code'], message: string, text?: LText, detail?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.text = text
    this.detail = detail
  }
}

/** Sessiya moduli o'rnatadi (aylana import bo'lmasin): joriy xodim tokeni va 401 da nima qilish (rad etilgan token bilan). */
let tokenProvider: () => string | null = () => null
let onUnauthorized: (token: string) => void = () => {}

export function configureHttp(options: { token: () => string | null; unauthorized: (token: string) => void }): void {
  tokenProvider = options.token
  onUnauthorized = options.unauthorized
}

interface RequestOptions {
  body?: unknown
  /** `null` — tokensiz (kirish, ochiq natija sahifasi); berilmasa — sessiyadagi xodim tokeni */
  token?: string | null
}

export async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const staffToken = options.token === undefined
  const token = staffToken ? tokenProvider() : options.token
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'network', 'network')
  }

  if (response.status === 204) return undefined as T
  const raw = await response.text().catch(() => '')
  let data: unknown
  try {
    data = raw ? JSON.parse(raw) : undefined
  } catch {
    data = undefined
  }
  if (response.ok) return data as T

  const body = (data && typeof data === 'object' ? data : {}) as Partial<ApiErrorBody>
  // backend o'chiq / qayta ishga tushmoqda: proxy (Vite, nginx) o'zi 502/503/504 qaytaradi — server javobi emas
  if (!body.code && [502, 503, 504].includes(response.status)) throw new ApiError(0, 'network', `HTTP ${response.status}`)
  // token eskirgan / xodim nofaol qilingan — sessiya tugaydi (`wrong_login` ham 401, lekin u kirish sahifasida).
  // So'rov yuborilgandan beri boshqa xodim kirgan bo'lsa — eski tokenning javobi yangi sessiyaga tegmaydi.
  if (response.status === 401 && body.code === 'unauthorized' && token && staffToken && token === tokenProvider()) onUnauthorized(token)
  throw new ApiError(response.status, body.code ?? 'unknown', body.message ?? `HTTP ${response.status}`, body.text, body.detail)
}

export const http = {
  get: <T>(path: string, token?: string | null) => request<T>('GET', path, { token }),
  post: <T>(path: string, body?: unknown, token?: string | null) => request<T>('POST', path, { body, token }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
}
