import { useEffect, useState } from 'react'
import { nowMs } from '@/domain/dates'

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
