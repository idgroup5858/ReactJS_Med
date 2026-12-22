import { stayLocation } from '@/domain/clinic'
import { dateOf } from '@/domain/dates'
import { pickNorm } from '@/domain/labNorms'
import { resultTemplateIds } from '@/domain/protocols'
import type { Db, LabParam, LabTest, Order, ProtocolField, ProtocolTemplate, ServiceCategory, Sex } from '@/domain/types'
import type { Tr } from '@/i18n'

/** Laboratoriya, diagnostika va fizio sahifalari uchun umumiy yordamchilar. */

export const isLabCategory = (c: ServiceCategory) => c === 'lab' || c === 'ifa'
export const isProtocolCategory = (c: ServiceCategory) => c === 'uzi' || c === 'ekg'

/** Buyurtmaning laboratoriya shabloni (xizmat → labTestId). */
export function orderLabTest(db: Db, o: Order): LabTest | undefined {
  const s = db.services.find((x) => x.id === o.serviceId)
  return s?.labTestId ? db.labTests.find((t) => t.id === s.labTestId) : undefined
}

/** Bir jinsga oid shablonlar: umumiy UZIda (jinsiy a'zolar) erkakka — prostata, ayolga — kichik chanoq. */
const TEMPLATE_SEX: Record<string, Sex> = { prostate: 'M', pelvic: 'F' }

/**
 * Buyurtmaning UZI/EKG shablonlari: xizmatdagi `protocolIds` (tartib saqlanadi; boshqa jinsga oidi — chiqmaydi), keyin
 * saqlangan natijada qatnashgan, lekin xizmatdan keyin uzilgan shablonlar — eski natija to'liq ko'rinsin.
 */
export function orderTemplates(db: Db, o: Order): ProtocolTemplate[] {
  const s = db.services.find((x) => x.id === o.serviceId)
  const sex = db.patients.find((p) => p.id === o.patientId)?.sex
  const fits = (id: string) => !sex || !TEMPLATE_SEX[id] || TEMPLATE_SEX[id] === sex
  const ids = new Set([...(s?.protocolIds ?? []).filter(fits), ...resultTemplateIds(o)])
  return [...ids].map((id) => db.protocols.find((p) => p.id === id)).filter((t): t is ProtocolTemplate => !!t)
}

/** Xizmat guruhi kaliti ("Umumiy klinik tahlillar"); guruhsiz xizmat — undefined. */
function serviceGroupKey(db: Db, o: Order): string | undefined {
  const g = db.services.find((s) => s.id === o.serviceId)?.group
  return (g?.uz || g?.ru || '').trim().toLowerCase() || undefined
}

/**
 * Bitta varaqqa chiqadigan tahlillar (qog'oz tejaladi): shu bemorning, shu kuni yozilgan, bir guruhdagi
 * (masalan, "Umumiy klinik tahlillar": qonning umumiy tahlili + gemoglobin + EChT) tayyor natijalari —
 * jadvallar birin-ketin. Guruhsiz xizmat, tayyor bo'lmagan yoki laboratoriyaga oid bo'lmagan yo'llanma — o'zi yolg'iz.
 */
export function labSheetOrders(db: Db, o: Order): Order[] {
  const group = o.status === 'done' && isLabCategory(o.category) ? serviceGroupKey(db, o) : undefined
  if (!group) return [o]
  const day = dateOf(o.createdAt)
  const sortOf = (x: Order) => db.services.find((s) => s.id === x.serviceId)?.sort ?? 0
  return db.orders
    .filter((x) => x.patientId === o.patientId && x.status === 'done' && isLabCategory(x.category) && dateOf(x.createdAt) === day && serviceGroupKey(db, x) === group)
    .sort((a, b) => sortOf(a) - sortOf(b) || a.no - b.no)
}

/** Laboratoriya blankasi havolasi: bir nechta yo'llanma — bitta varaqda (`?ids=`). */
export function labPrintPath(orders: Order[]): string {
  return `/print/lab/${orders[0].id}${orders.length > 1 ? `?ids=${orders.map((o) => o.id).join(',')}` : ''}`
}

/** Chop etishda shu qatorgacha bo'lgan jadval varaqlar orasida bo'linmaydi. */
const KEEP_WHOLE_ROWS = 12

/**
 * Chop etish: kichik tahlil jadvali (sarlavha + bir necha qator) varaq oxirida bo'linib ketmasin — butunligicha turadi.
 * Kattasi (va UZI/EKG bayonnomasi) esa bo'sh joy qoldirmay shu varaqdan boshlanib, keyingisida davom etadi.
 */
export function keepWholeOnPrint(db: Db, o: Order): boolean {
  if (!isLabCategory(o.category)) return false
  const values = o.lab?.values ?? {}
  return (orderLabTest(db, o)?.params ?? []).filter((p) => values[p.id]?.trim()).length <= KEEP_WHOLE_ROWS
}

/**
 * "Me'yor bilan to'ldirish" qiymati (laborant keyin faqat farq qilganini o'zgartiradi):
 *  - tanlov — me'yoriy javob (birinchi variant); me'yori yo'q tanlov (qon guruhi, rezus: normText "—") — yo'q;
 *  - son — bemorning jinsi va yoshiga mos me'yor oralig'ining o'rtasi ("до 41" — 0 dan), blankadagi me'yor yozuvi
 *    aniqligida: "3,50 – 9,50" → "6,50", "115 – 150" → "133"; faqat pastki chegarasi bo'lsa — yo'q;
 *  - matn (izoh, miqdor) — yo'q.
 */
export function labNormalValue(p: LabParam, sex: Sex, age: number): string | undefined {
  if (p.kind === 'select') return p.options?.length && p.normText.trim() !== '—' ? p.options[0] : undefined
  if (p.kind !== 'number') return undefined
  const n = pickNorm(p, sex, age)
  if (n?.max === undefined) return undefined
  const decimals = Math.max(0, ...[...p.normText.matchAll(/\d[.,](\d+)/g)].map((m) => m[1].length))
  return (((n.min ?? 0) + n.max) / 2).toFixed(decimals).replace('.', ',')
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

/** Massaj: birlik → daqiqa (sozlamalardagi jadval; aniq qiymat bo'lmasa — eng yaqin kichigi bo'yicha proporsional). */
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
