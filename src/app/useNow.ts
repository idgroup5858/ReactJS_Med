import { useEffect, useState } from 'react'
import { nowMs, toISODate } from '@/domain/dates'
import type { ISODate } from '@/domain/types'

/**
 * Joriy payt (kompyuter soati server bo'yicha tuzatilgan — `app/clock.ts`); har [ms] da yangilanadi (soat, kechikkan
 * vazifalar uchun). Soat / sana sifatida ko'rsatish — `fmtTime`, `clinicParts`, `toISODate` orqali (klinika vaqti).
 */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date(nowMs()))
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date(nowMs())), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return now
}

/** Bugungi sana (klinika vaqti); sahifa ochiq tursa ham yarim tundan keyin bir daqiqa ichida yangi kunga o'tadi. */
export function useToday(): ISODate {
  return toISODate(useNow(60_000))
}
