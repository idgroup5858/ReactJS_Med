import { useSyncExternalStore } from 'react'
import { http } from '@/api/http'
import { setClockOffset } from '@/domain/dates'

/**
 * Kompyuter soati tekshiruvi. Sana va vaqt hisobi (bugun, kechikkan vazifa, chek vaqti) brauzer soatiga tayanadi:
 * kompyuter soati noto'g'ri bo'lsa, "bugun" ham noto'g'ri. Shuning uchun server vaqti (`GET /api/health`) bilan
 * solishtiriladi: farq 30 soniyadan katta bo'lsa — ilova server vaqtidan foydalanadi (`domain/dates.ts → nowMs`),
 * 5 daqiqadan katta bo'lsa — ekranda ogohlantirish (`DataGate`): Windows soatini to'g'rilash kerak.
 * Kirgandan keyin va har 10 daqiqada (oyna qayta ochilganda ham) tekshiriladi.
 */

/** shundan katta farqda server vaqti ishlatiladi */
export const CLOCK_FIX_MS = 30_000
/** shundan katta farqda ogohlantiriladi */
export const CLOCK_WARN_MS = 5 * 60_000
const CHECK_EVERY_MS = 10 * 60_000
/** javob shundan sekin kelsa — o'lchov ishonchsiz (tarmoq kechikishi), natija olinmaydi */
const MAX_ROUND_TRIP_MS = 10_000

export interface ClockState {
  /** hali tekshirilmagan (birinchi javob kutilmoqda) */
  checking: boolean
  /** server soati − kompyuter soati, ms (tekshirilmagan / server javob bermagan — 0) */
  skew: number
}

let state: ClockState = { checking: true, skew: 0 }
const listeners = new Set<() => void>()

function setState(next: ClockState): void {
  state = next
  for (const l of listeners) l()
}

/** Bir marta tekshirish (xato bo'lsa — avvalgi farq qoladi). */
export async function checkClock(): Promise<void> {
  try {
    const t0 = Date.now()
    const res = await Promise.race([
      http.get<{ time?: string }>('/health', null),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), MAX_ROUND_TRIP_MS)),
    ])
    const t1 = Date.now()
    const server = Date.parse(res?.time ?? '')
    if (Number.isFinite(server) && t1 - t0 <= MAX_ROUND_TRIP_MS) {
      // so'rov yo'lning yarmida server vaqtni yozgan deb olinadi
      const skew = Math.round(server - (t0 + t1) / 2)
      setClockOffset(Math.abs(skew) > CLOCK_FIX_MS ? skew : 0)
      setState({ checking: false, skew })
      return
    }
  } catch {
    // server javob bermadi — keyingi tekshiruvda
  }
  if (state.checking) setState({ ...state, checking: false })
}

let timer: number | undefined
let users = 0

function onVisible(): void {
  if (document.visibilityState === 'visible') void checkClock()
}

/** Tekshiruvni boshlash (DataGate ochilganda); qaytgan funksiya — to'xtatish. */
export function startClockChecks(): () => void {
  users += 1
  if (users === 1) {
    void checkClock()
    timer = window.setInterval(() => void checkClock(), CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', onVisible)
  }
  return () => {
    users -= 1
    if (users === 0) {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useClock(): ClockState {
  return useSyncExternalStore(subscribe, () => state)
}
