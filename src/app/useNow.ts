import { useEffect, useState } from 'react'

/** Joriy vaqt; har [ms] da yangilanadi (soat, kechikkan vazifalar uchun). */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return now
}
