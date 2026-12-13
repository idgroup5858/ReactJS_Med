import { stayLocation } from '@/domain/clinic'
import { resultTemplateIds } from '@/domain/protocols'
import type { Db, LabParam, LabTest, Order, ProtocolField, ProtocolTemplate, ServiceCategory } from '@/domain/types'
import type { Tr } from '@/i18n'

/** Laboratoriya, diagnostika va fizio sahifalari uchun umumiy yordamchilar. */

export const isLabCategory = (c: ServiceCategory) => c === 'lab' || c === 'ifa'
export const isProtocolCategory = (c: ServiceCategory) => c === 'uzi' || c === 'ekg'

/** Buyurtmaning laboratoriya shabloni (xizmat → labTestId). */
export function orderLabTest(db: Db, o: Order): LabTest | undefined {
  const s = db.services.find((x) => x.id === o.serviceId)
  return s?.labTestId ? db.labTests.find((t) => t.id === s.labTestId) : undefined
}

/**
 * Buyurtmaning UZI/EKG shablonlari: xizmatdagi `protocolIds` (tartib saqlanadi), keyin saqlangan natijada qatnashgan,
 * lekin xizmatdan keyin uzilgan shablonlar — eski natija to'liq ko'rinsin.
 */
export function orderTemplates(db: Db, o: Order): ProtocolTemplate[] {
  const s = db.services.find((x) => x.id === o.serviceId)
  const ids = new Set([...(s?.protocolIds ?? []), ...resultTemplateIds(o)])
  return [...ids].map((id) => db.protocols.find((p) => p.id === id)).filter((t): t is ProtocolTemplate => !!t)
}

/** Parametrlarni bo'limlar bo'yicha (ketma-ketlik saqlanadi). */
export function groupParams(params: LabParam[]): { section?: string; params: LabParam[] }[] {
  const out: { section?: string; params: LabParam[] }[] = []
  for (const p of params) {
    const last = out[out.length - 1]
    if (last && last.section === p.section) last.params.push(p)
    else out.push({ section: p.section, params: [p] })
  }
  return out
}

/** Statsionar bemor joylashuvi: "2-qavat · 205-palata · 1-o'rin" */
export function stayPlace(db: Db, o: Order, tr: Tr): string | undefined {
  if (!o.stayId) return undefined
  const stay = db.stays.find((s) => s.id === o.stayId)
  if (!stay || stay.status !== 'active') return undefined
  const loc = stayLocation(db, stay)
  if (!loc.room) return undefined
  return tr(`${loc.room.number}-palata, ${loc.bed}-o'rin`, `палата ${loc.room.number}, место ${loc.bed}`)
}

/** Ijrochi navbati: avval jarayondagilar, keyin eng eski buyurtma. */
export function queueSort(a: Order, b: Order): number {
  const rank = (o: Order) => (o.status === 'in_progress' ? 0 : 1)
  return rank(a) - rank(b) || a.createdAt.localeCompare(b.createdAt)
}

// ─────────────────────────── protokol me'yor izohi ───────────────────────────

const NUM = String.raw`(\d+(?:[.,]\d+)?)`

/** "90–140" / "до 150" / "не более 20" → {min, max}; tushunilmasa — undefined. */
export function parseNormHint(norm: string | undefined): { min?: number; max?: number } | undefined {
  if (!norm) return undefined
  const s = norm.trim().toLowerCase()
  const toN = (x: string) => Number(x.replace(',', '.'))
  let m = s.match(new RegExp(`^${NUM}\\s*[–-]\\s*${NUM}$`))
  if (m) return { min: toN(m[1]), max: toN(m[2]) }
  m = s.match(new RegExp(`^(?:до|не более|≤)\\s*${NUM}$`))
  if (m) return { max: toN(m[1]) }
  return undefined
}

/** Sonli maydon qiymati me'yordan tashqarimi. */
export function protocolFieldFlag(f: ProtocolField, raw: string | undefined): 'low' | 'high' | undefined {
  if (f.kind !== 'number' || !raw?.trim()) return undefined
  const range = parseNormHint(f.norm)
  if (!range) return undefined
  const v = Number(raw.replace(',', '.').replace(/[^\d.-]/g, ''))
  if (Number.isNaN(v)) return undefined
  if (range.min !== undefined && v < range.min) return 'low'
  if (range.max !== undefined && v > range.max) return 'high'
  return undefined
}

/** Massaj: Ed → daqiqa (sozlamalardagi jadval; aniq qiymat bo'lmasa — eng yaqin kichigi bo'yicha proporsional). */
export function massageMinutes(db: Db, units: number | undefined): number | undefined {
  if (!units) return undefined
  const table = [...db.settings.massageMinutes].sort((a, b) => a.units - b.units)
  const exact = table.find((r) => r.units === units)
  if (exact) return exact.minutes
  const lower = [...table].reverse().find((r) => r.units < units)
  if (lower) return Math.round((lower.minutes / lower.units) * units)
  return table[0] ? Math.round((table[0].minutes / table[0].units) * units) : undefined
}

/** Natijani tekshirish havolasi (ochiq sahifa, blankadagi QR). */
export function resultUrl(ids: string[]): string {
  return `${window.location.origin}/r/${ids.join(',')}`
}
