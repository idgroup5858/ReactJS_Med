import { useSyncExternalStore } from 'react'
import { ApiError, configureHttp, http } from '@/api/http'
import { closeDb, useDb } from '@/data/db'
import type { LoginResponse } from '@/domain/api'
import type { Role, Staff } from '@/domain/types'

/**
 * Kirgan xodim (`POST /api/auth/login`): token va xodim — har bir brauzer tab'ida alohida (sessionStorage). Shuning
 * uchun bitta kompyuterda bir tab'da hamshira, boshqasida vrach ochib, real vaqtdagi ishni sinab ko'rish mumkin.
 * Chop etish sahifasi yangi tab'da (`window.open`) ochilganda sessiya unga ham o'tadi.
 */

interface Session {
  token: string
  staff: Staff
}

const KEY = 'med.auth'
const listeners = new Set<() => void>()

function read(): Session | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Session | null
    return value && typeof value.token === 'string' && value.staff?.id ? value : null
  } catch {
    return null
  }
}

let session: Session | null = read()

function save(next: Session | null): void {
  session = next
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next))
    else sessionStorage.removeItem(KEY)
  } catch {
    // e'tiborsiz
  }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

const getSession = () => session

export function sessionToken(): string | null {
  return session?.token ?? null
}

/** Joriy token (parol almashgach yangilanadi — socket yangi token bilan qayta ulanadi). */
export function useSessionToken(): string | null {
  return useSyncExternalStore(subscribe, sessionToken)
}

export function getSessionId(): string | null {
  return session?.staff.id ?? null
}

/** Kirgan xodimning roli (kirishdagi nusxa) — hook'siz joylar uchun (chop etish xizmati). */
export function sessionRole(): Role | null {
  return session?.staff.role ?? null
}

export function useSessionId(): string | null {
  return useSyncExternalStore(subscribe, getSessionId)
}

/** Sessiya bormi (token) — ma'lumot yuklanishidan oldin ham. */
export function useHasSession(): boolean {
  return useSyncExternalStore(subscribe, getSession) !== null
}

/**
 * Kirgan xodim (bo'lmasa — undefined). Bazadagi jonli nusxasi (profil, rol o'zgarsa — darhol), baza hali
 * yuklanmagan bo'lsa — kirishdagi nusxa. Nofaol qilingan bo'lsa — undefined.
 */
export function useSession(): Staff | undefined {
  const s = useSyncExternalStore(subscribe, getSession)
  const db = useDb()
  if (!s) return undefined
  const live = db.staff.find((x) => x.id === s.staff.id)
  if (live) return live.active ? live : undefined
  return s.staff
}

/** Himoyalangan sahifalar ichida: kirgan xodim (RequireRole kafolatlaydi). */
export function useMe(): Staff {
  const me = useSession()
  if (!me) throw new Error('Sessiya yo‘q')
  return me
}

/** Login + parol bilan kirish. Xato bo'lsa — `ApiError` (`wrong_login`, `too_many_attempts`, tarmoq). */
export async function login(loginName: string, password: string): Promise<Staff> {
  const res = await http.post<LoginResponse>('/auth/login', { login: loginName.trim(), password }, null)
  closeDb()
  manualExit = false
  save({ token: res.token, staff: res.staff })
  return res.staff
}

/**
 * Xodimning o'zi "Chiqish" bosgan bo'lsa — keyingi kirish (boshqa xodim bo'lishi mumkin) o'z bosh sahifasidan
 * boshlanadi; token eskirgan bo'lsa — qayta kirgach, turgan sahifasiga qaytadi.
 */
let manualExit = false

export function logout(): void {
  manualExit = true
  save(null)
  closeDb()
}

/**
 * Parol o'zgarganda server xodimning barcha eski tokenlarini bekor qiladi. Shu tab'dagi sessiya uzilib qolmasligi
 * uchun token almashtiriladi: o'zi o'zgartirsa — javobdagi yangi token (`replaceToken`), admin "Xodimlar"da o'z
 * parolini o'zgartirsa — yangi parol bilan qayta kirish (`renewToken`). Shu amallar davomida eski tokenga kelgan 401 /
 * socket rad etishi sessiyani darhol tugatmaydi: amal tugagach qayta tekshiriladi (token yangilangan — hech narsa).
 */
let renewal: Promise<void> | null = null

export async function withTokenRenewal<T>(fn: () => Promise<T>): Promise<T> {
  const run = fn()
  const settled = run.then(
    () => undefined,
    () => undefined,
  )
  renewal = settled
  try {
    return await run
  } finally {
    if (renewal === settled) renewal = null
  }
}

/** Yangi token (xodim o'sha): ma'lumotlar qayta yuklanmaydi, socket yangi token bilan ulanadi. */
export function replaceToken(token: string): void {
  if (session && token) save({ ...session, token })
}

/** Shu xodim yangi paroli bilan qayta kiradi (eski token bekor qilingan) — ma'lumotlar qayta yuklanmaydi. */
export function renewToken(loginName: string, password: string): Promise<void> {
  const id = session?.staff.id
  return withTokenRenewal(async () => {
    const res = await http.post<LoginResponse>('/auth/login', { login: loginName.trim(), password }, null)
    // shu orada chiqib ketilgan yoki boshqa xodim kirgan bo'lsa — tegilmaydi
    if (session && session.staff.id === id && res.staff.id === id) save({ token: res.token, staff: res.staff })
  })
}

/**
 * Token eskirgan yoki xodim nofaol qilingan (server 401 / socket `auth_error`). [token] — rad etilgan token: sessiya
 * allaqachon boshqa tokenda bo'lsa (parol almashgach yangilangan, boshqa xodim kirgan) — hech narsa qilinmaydi.
 */
export function expireSession(token?: string): void {
  if (!session || (token !== undefined && token !== session.token)) return
  if (renewal) {
    const rejected = session.token
    void renewal.then(() => expireSession(rejected))
    return
  }
  save(null)
  closeDb()
}

/**
 * Socket rad etildi (`auth_error`): token haqiqatan yaroqsizmi? Token allaqachon almashgan bo'lsa — false (yangi
 * token bilan socket alohida ochiladi). Server 401 qaytarsa — sessiya tugaydi (http.ts → `expireSession`). Token
 * yaroqli yoki tekshirib bo'lmadi (tarmoq) — true: socket birozdan keyin qayta ulanadi.
 */
export async function recheckSession(token: string): Promise<boolean> {
  if (renewal) await renewal
  if (session?.token !== token) return false
  try {
    await http.get<Staff>('/auth/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return false
  }
  return session?.token === token
}

/** /login ga yo'naltirishda qaytish manzili (qo'lda chiqilgan bo'lsa — yo'q). */
export function loginRedirectState(from: string): { from: string } | undefined {
  return manualExit ? undefined : { from }
}

configureHttp({ token: sessionToken, unauthorized: expireSession })

/** Rolning bosh sahifasi. */
export function homePath(role: Role): string {
  switch (role) {
    case 'admin':
      return '/dashboard'
    case 'reception':
      return '/reception'
    case 'doctor':
      return '/doctor'
    case 'nurse':
      return '/nurse'
    case 'head_nurse':
      return '/nurse-control'
    case 'lab':
      return '/lab'
    case 'diagnostics':
      return '/diagnostics'
    case 'physio':
      return '/physio'
  }
}
