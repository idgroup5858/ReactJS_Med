import type { Tr } from '@/i18n'

/** Grafik o'qi uchun "chiroyli" yuqori chegara: 1, 2, 2.5, 5 × 10^n */
export function niceMax(value: number): number {
  if (value <= 0) return 1
  const exp = Math.floor(Math.log10(value))
  const base = 10 ** exp
  for (const m of [1, 2, 2.5, 5, 10]) if (value <= m * base) return m * base
  return 10 * base
}

/** 1 250 000 → "1,3 mln"; 350 000 → "350 ming" (joriy tilda). */
export function fmtCompact(n: number, tr: Tr): string {
  const abs = Math.abs(n)
  const fmt = (v: number, digits: number) => v.toFixed(digits).replace(/\.0$/, '').replace('.', ',')
  if (abs >= 1e9) return `${fmt(n / 1e9, 1)} ${tr('mlrd', 'млрд')}`
  if (abs >= 1e6) return `${fmt(n / 1e6, abs >= 1e7 ? 0 : 1)} ${tr('mln', 'млн')}`
  if (abs >= 1e3) return `${Math.round(n / 1e3)} ${tr('ming', 'тыс.')}`
  return String(Math.round(n))
}
