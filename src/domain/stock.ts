import { monthOf } from './clinic'
import { dateOf } from './dates'
import type { Db, Equipment, Expense, ExpenseCategory, ID, Service, StockItem, StockMove } from './types'

/**
 * Sklad va xarajatlar hisobi (faqat brauzerda). Summalar — o'rtacha kirim narxida: shu oy oxirigacha bo'lgan barcha
 * kirimlar summasi / miqdori. Sklad harakatlari faqat admin va katta hamshirada bor (boshqalarda ro'yxat bo'sh).
 */

const round3 = (n: number) => Math.round(n * 1000) / 1000

/** "1 250" / "12,5" — 3 kasr xonasigacha. */
export function fmtQty(n: number): string {
  return round3(n).toLocaleString('ru-RU', { maximumFractionDigits: 3 })
}

/** Qoldiqqa ta'siri: kirim +, sarf va hisobdan chiqarish −. */
export const signedQty = (m: StockMove) => (m.kind === 'in' ? m.qty : -m.qty)

/** Kam qolgan: faol material, qoldiq 0 yoki undan kam, yoki minimaldan oshmaydi. */
export function isLow(item: StockItem): boolean {
  return item.active && (item.qty <= 0 || (item.minQty != null && item.qty <= item.minQty))
}

export function lowStockCount(db: Db): number {
  return db.stockItems.filter(isLow).length
}

/** Materiallar: faollari oldin, keyin apparat va nom bo'yicha. */
export function sortedItems(db: Db): StockItem[] {
  const eq = new Map(db.equipment.map((e) => [e.id, e.name]))
  return [...db.stockItems].sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      (eq.get(a.equipmentId ?? '') ?? '\uffff').localeCompare(eq.get(b.equipmentId ?? '') ?? '\uffff') ||
      a.name.localeCompare(b.name),
  )
}

/** O'rtacha kirim narxi (1 birlik). [month] berilsa — shu oy oxirigacha bo'lgan kirimlar. Kirim yo'q — 0. */
export function avgCost(moves: readonly StockMove[], itemId: ID, month?: string): number {
  let qty = 0
  let sum = 0
  for (const m of moves) {
    if (m.itemId !== itemId || m.kind !== 'in') continue
    if (month && monthOf(dateOf(m.at)) > month) continue
    qty += m.qty
    sum += m.sum ?? 0
  }
  return qty > 0 ? sum / qty : 0
}

/** Shu materialni sarflaydigan xizmatlar (me'yori bilan). */
export function servicesUsing(db: Db, itemId: ID): { service: Service; qty: number }[] {
  const out: { service: Service; qty: number }[] = []
  for (const s of db.services) {
    const n = s.consumption?.find((x) => x.itemId === itemId)
    if (n) out.push({ service: s, qty: n.qty })
  }
  return out
}

export interface StockReportRow {
  item: StockItem
  opening: number
  inQty: number
  inSum: number
  useQty: number
  outQty: number
  closing: number
  /** o'rtacha kirim narxi (oy oxirigacha) */
  avg: number
  /** sarf summasi: (xizmatga + hisobdan chiqarilgan) × o'rtacha narx */
  spentSum: number
  closingSum: number
}

export interface ReportTotals {
  inSum: number
  spentSum: number
  closingSum: number
}

export interface StockReportGroup {
  /** apparatga bog'lanmagan materiallar — undefined */
  equipment?: Equipment
  rows: StockReportRow[]
  totals: ReportTotals
}

const addTotals = (a: ReportTotals, r: ReportTotals): ReportTotals => ({ inSum: a.inSum + r.inSum, spentSum: a.spentSum + r.spentSum, closingSum: a.closingSum + r.closingSum })
const ZERO: ReportTotals = { inSum: 0, spentSum: 0, closingSum: 0 }

/**
 * Oylik sklad hisoboti ('YYYY-MM'): har material bo'yicha oy boshidagi qoldiq, kirim (miqdor va summa), sarf, hisobdan
 * chiqarish, oy oxiridagi qoldiq va summalar — apparat bo'yicha guruhlangan. Hech qanday harakati va qoldig'i yo'q
 * material ko'rsatilmaydi.
 */
export function stockMonthReport(db: Db, month: string): { groups: StockReportGroup[]; totals: ReportTotals } {
  const rows = new Map<ID, StockReportRow>()
  const row = (item: StockItem): StockReportRow => {
    let r = rows.get(item.id)
    if (!r) {
      r = { item, opening: 0, inQty: 0, inSum: 0, useQty: 0, outQty: 0, closing: 0, avg: 0, spentSum: 0, closingSum: 0 }
      rows.set(item.id, r)
    }
    return r
  }
  const items = new Map(db.stockItems.map((i) => [i.id, i]))
  for (const m of db.stockMoves) {
    const item = items.get(m.itemId)
    if (!item) continue
    const mm = monthOf(dateOf(m.at))
    if (mm > month) continue
    const r = row(item)
    if (mm < month) r.opening += signedQty(m)
    else if (m.kind === 'in') {
      r.inQty += m.qty
      r.inSum += m.sum ?? 0
    } else if (m.kind === 'use') r.useQty += m.qty
    else r.outQty += m.qty
  }
  const groups = new Map<string, StockReportGroup>()
  for (const r of rows.values()) {
    r.opening = round3(r.opening)
    r.closing = round3(r.opening + r.inQty - r.useQty - r.outQty)
    r.avg = avgCost(db.stockMoves, r.item.id, month)
    r.spentSum = Math.round((r.useQty + r.outQty) * r.avg)
    r.closingSum = Math.round(Math.max(0, r.closing) * r.avg)
    if (!r.opening && !r.inQty && !r.useQty && !r.outQty) continue
    const key = r.item.equipmentId ?? ''
    let g = groups.get(key)
    if (!g) {
      g = { equipment: db.equipment.find((e) => e.id === key), rows: [], totals: ZERO }
      groups.set(key, g)
    }
    g.rows.push(r)
    g.totals = addTotals(g.totals, { inSum: r.inSum, spentSum: r.spentSum, closingSum: r.closingSum })
  }
  const list = [...groups.values()]
    .map((g) => ({ ...g, rows: g.rows.sort((a, b) => a.item.name.localeCompare(b.item.name)) }))
    .sort((a, b) => (a.equipment?.name ?? '\uffff').localeCompare(b.equipment?.name ?? '\uffff'))
  return { groups: list, totals: list.reduce((t, g) => addTotals(t, g.totals), ZERO) }
}

/** Oy xarajatlari (yangisi tepada) va toifalar bo'yicha jami. */
export function expensesOfMonth(db: Db, month: string): { list: Expense[]; byCategory: Map<ExpenseCategory, number>; total: number } {
  const list = db.expenses.filter((e) => monthOf(e.date) === month).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const byCategory = new Map<ExpenseCategory, number>()
  for (const e of list) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount)
  return { list, byCategory, total: list.reduce((s, e) => s + e.amount, 0) }
}
