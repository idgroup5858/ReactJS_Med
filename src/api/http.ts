import type { ApiErrorBody, ErrorCode } from '@/domain/api'
import type { LText } from '@/domain/types'

/**
 * Backend (`C:\BACKEND APPS\NestJS_Med`, 3000) bilan HTTP. Ishlab chiqishda `/api` Vite orqali uzatiladi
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

// ─────────────────────────── takroriy so'rovdan himoya ───────────────────────────
//
// Har bir o'zgartiruvchi amalga (xodim tokeni bilan; `/auth`, `/demo`, `/faceid` dan tashqari) `Idempotency-Key`
// qo'shiladi: server shu kalitli amalni bir marta bajaradi, qayta kelsa saqlangan javobni qaytaradi (`NestJS_Med`,
// API.md "Takroriy so'rovdan himoya"). Javob yo'lda yo'qolsa (tarmoq uzildi, proxy 502/503/504) so'rov shu kalit bilan
// 2 martagacha o'zi qayta yuboriladi; baribir javob bo'lmasa — kalit 10 daqiqa eslab qolinadi va foydalanuvchi xuddi
// shu amalni (yo'l + tana) qayta bossa, o'sha kalit ketadi. Javob kelishi bilan (muvaffaqiyat yoki server xatosi) kalit
// unutiladi: keyingi xuddi shunday amal (masalan, yana bitta seans) — yangi amal. Javob kutilayotganda ikkinchi bosish
// ham o'sha kalit bilan ketadi.

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const NO_KEY_PREFIXES = ['/auth', '/demo', '/faceid', '/hr']
/** javobsiz qolgan amal kaliti shuncha eslab qolinadi */
const KEY_REUSE_MS = 10 * 60_000
/** tarmoq xatosida avtomatik qayta yuborishlar orasidagi kutish (2 ta) */
const RETRY_DELAYS_MS = [700, 2000]

/** amal (metod + yo'l + tana) → kalit; javobi kelmagan (yo'lda yoki yo'qolgan) amallar */
const openKeys = new Map<string, { key: string; at: number }>()

function needsKey(method: string, path: string, staffToken: boolean): boolean {
  if (!staffToken || !MUTATING.has(method)) return false
  const bare = path.split('?')[0]
  return !NO_KEY_PREFIXES.some((p) => bare === p || bare.startsWith(`${p}/`))
}

/** Tasodifiy kalit (24 belgi, base64url). `crypto.randomUUID` LAN dagi http:// sahifada yo'q — getRandomValues bor. */
function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Shu amalning kaliti: 10 daqiqa ichida javobsiz qolgan xuddi shu amal bo'lsa — o'shaniki. */
function keyFor(signature: string, now = Date.now()): string {
  for (const [sig, entry] of openKeys) if (now - entry.at > KEY_REUSE_MS) openKeys.delete(sig)
  const entry = openKeys.get(signature) ?? { key: newIdempotencyKey(), at: now }
  entry.at = now
  openKeys.set(signature, entry)
  return entry.key
}

/** Server javob berdi (amal bajarildi yoki rad etildi) — kalit endi kerak emas. */
function settleKey(signature: string, key: string): void {
  if (openKeys.get(signature)?.key === key) openKeys.delete(signature)
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

export async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const staffToken = options.token === undefined
  const token = staffToken ? tokenProvider() : options.token
  if (token) headers.Authorization = `Bearer ${token}`
  const payload = options.body !== undefined ? JSON.stringify(options.body) : undefined
  if (payload !== undefined) headers['Content-Type'] = 'application/json'

  const keyed = needsKey(method, path, staffToken)
  const signature = `${method} ${path} ${payload ?? ''}`
  const idempotencyKey = keyed ? keyFor(signature) : ''
  if (keyed) headers['Idempotency-Key'] = idempotencyKey
  const retries = keyed ? RETRY_DELAYS_MS.length : 0

  let response: Response | undefined
  for (let attempt = 0; ; attempt++) {
    try {
      response = await fetch(`${BASE}${path}`, { method, headers, body: payload })
    } catch {
      response = undefined
    }
    // backend o'chiq / qayta ishga tushmoqda: proxy (Vite, nginx) o'zi 502/503/504 qaytaradi — server javobi emas
    const lost = !response || ([502, 503, 504].includes(response.status) && !(response.headers.get('content-type') ?? '').includes('json'))
    if (!lost || attempt >= retries) break
    await wait(RETRY_DELAYS_MS[attempt])
  }
  if (!response) throw new ApiError(0, 'network', 'network')

  if (response.status === 204) {
    if (keyed) settleKey(signature, idempotencyKey)
    return undefined as T
  }
  const raw = await response.text().catch(() => '')
  let data: unknown
  try {
    data = raw ? JSON.parse(raw) : undefined
  } catch {
    data = undefined
  }
  const body = (data && typeof data === 'object' ? data : {}) as Partial<ApiErrorBody>
  const gatewayDown = !body.code && [502, 503, 504].includes(response.status)
  // amal natijasi ma'lum (bajarildi yoki rad etildi) — keyingi xuddi shunday amal yangi kalit bilan
  if (keyed && !gatewayDown) settleKey(signature, idempotencyKey)
  if (response.ok) return data as T

  if (gatewayDown) throw new ApiError(0, 'network', `HTTP ${response.status}`)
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
