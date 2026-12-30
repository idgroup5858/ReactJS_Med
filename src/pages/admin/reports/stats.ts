import { categoryOrder, findCategory, isBuiltinCategory, isCourseCategory } from '@/domain/categories'
import { currentBed, tasksForDate, taskStats, type TaskStats } from '@/domain/clinic'
import { categoryLabel, PAY_METHODS } from '@/domain/labels'
import { addDays, dateOf, diffDays, nowMs, todayISO } from '@/domain/dates'
import { PATIENT_SOURCES } from '@/domain/inputs'
import { isDeposit, paymentTenders } from '@/domain/payments'
import { groupBySourceNote } from '@/domain/sources'
import type {
  Db,
  Floor,
  ID,
  ISODate,
  ISODateTime,
  LText,
  Patient,
  PatientSource,
  PaymentMethod,
  PayMethod,
  RoomType,
  ServiceCategory,
  Staff,
  Stay,
  StayOutcome,
} from '@/domain/types'
import type { Tr } from '@/i18n'

/**
 * Admin hisob-kitoblari (dashboard + hisobotlar). Hammasi `db` dan sof funksiyalar — backend kelganda shu
 * shakldagi API javoblari bilan almashtiriladi.
 */

export interface Period {
  from: ISODate
  /** shu kun ham kiradi */
  to: ISODate
}

export function periodDates(p: Period): ISODate[] {
  const n = Math.max(0, diffDays(p.from, p.to))
  return Array.from({ length: n + 1 }, (_, i) => addDays(p.from, i))
}

export const inPeriod = (date: ISODate, p: Period): boolean => date >= p.from && date <= p.to
const atIn = (dt: ISODateTime | undefined, p: Period): boolean => !!dt && inPeriod(dateOf(dt), p)

/** Oldingi teng uzunlikdagi davr (taqqoslash uchun). */
export function previousPeriod(p: Period): Period {
  const len = diffDays(p.from, p.to) + 1
  return { from: addDays(p.from, -len), to: addDays(p.from, -1) }
}

const sum = <T>(list: T[], f: (x: T) => number): number => list.reduce((s, x) => s + f(x), 0)

// ─────────────────────────── tushum ───────────────────────────

/**
 * Tushum bo'limlari: vrach ko'rigi, xizmat toifalari (admin qo'shganlari ham), palata va statsionar oldindan to'lovi
 * (olingan kuni +, yakuniy hisobda ishlar yozilganda − — bo'limlar yig'indisi doim kassaga tushgan pulga teng).
 */
export type RevenueKey = 'consult' | ServiceCategory | 'room' | 'deposit'
export function revenueKeys(db: Db): RevenueKey[] {
  return ['consult', ...categoryOrder(db), 'room', 'deposit']
}

export function revenueKeyLabel(tr: Tr, key: RevenueKey): string {
  if (key === 'consult') return tr("Vrach ko'rigi", 'Приём врача')
  if (key === 'room') return tr('Palata (statsionar)', 'Палата (стационар)')
  if (key === 'deposit') return tr("Oldindan to'lov (statsionar)", 'Предоплата (стационар)')
  return categoryLabel(tr, key)
}

export function paymentsIn(db: Db, p: Period) {
  return db.payments.filter((x) => atIn(x.createdAt, p))
}

export function revenueTotal(db: Db, p: Period): number {
  return sum(paymentsIn(db, p), (x) => x.amount)
}

export function revenueByDay(db: Db, p: Period): { date: ISODate; amount: number; count: number }[] {
  const map = new Map<ISODate, { amount: number; count: number }>()
  for (const pay of paymentsIn(db, p)) {
    const d = dateOf(pay.createdAt)
    const cur = map.get(d) ?? { amount: 0, count: 0 }
    cur.amount += pay.amount
    cur.count += 1
    map.set(d, cur)
  }
  return periodDates(p).map((date) => ({ date, ...(map.get(date) ?? { amount: 0, count: 0 }) }))
}

/** Vositalar bo'yicha: aralash cheklar bo'linib qo'shiladi (count — shu vosita qatnashgan cheklar). */
export function revenueByMethod(db: Db, p: Period): { method: PayMethod; amount: number; count: number }[] {
  const tenders = paymentsIn(db, p).flatMap((x) => paymentTenders(x))
  return PAY_METHODS.map((method) => {
    const items = tenders.filter((x) => x.method === method)
    return { method, amount: sum(items, (x) => x.amount), count: items.length }
  })
}

/** Chegirmalar: soni, summasi va chegirmagacha bo'lgan summa. */
export function discountStats(db: Db, p: Period): { count: number; amount: number; gross: number } {
  const list = paymentsIn(db, p).filter((x) => x.discount)
  return { count: list.length, amount: sum(list, (x) => x.discount!.amount), gross: sum(list, (x) => x.subtotal ?? x.amount) }
}

/**
 * Bo'limlar bo'yicha tushum — `revenueKeys` tartibida (ro'yxatda yo'q toifa bo'lsa — oxirida).
 * Nofaol qo'shilgan toifa tushumi bo'lmasa — chiqmaydi.
 */
export function revenueByCategory(db: Db, p: Period): { key: RevenueKey; amount: number; lines: number }[] {
  const orderCat = new Map(db.orders.map((o) => [o.id, o.category]))
  const keys = revenueKeys(db)
  const acc = new Map<RevenueKey, { amount: number; lines: number }>(keys.map((k) => [k, { amount: 0, lines: 0 }]))
  for (const pay of paymentsIn(db, p))
    for (const line of pay.lines) {
      const key: RevenueKey = line.kind === 'visit' ? 'consult' : line.kind === 'room' || line.kind === 'deposit' ? line.kind : (orderCat.get(line.refId) ?? 'lab')
      const cur = acc.get(key) ?? { amount: 0, lines: 0 }
      cur.amount += line.amount
      cur.lines += 1
      acc.set(key, cur)
    }
  const known = new Set(keys)
  const shown = (key: RevenueKey) => key === 'consult' || key === 'room' || isBuiltinCategory(key) || !!findCategory(db, key)?.active
  return [...keys, ...[...acc.keys()].filter((k) => !known.has(k))]
    .map((key) => ({ key, ...acc.get(key)! }))
    .filter((r) => r.lines > 0 || shown(r.key))
}

// ─────────────────────────── vrachlar ───────────────────────────

export interface DoctorRow {
  doctor: Staff
  visits: number
  waiting: number
  inProgress: number
  done: number
  /** bepul qayta ko'riklar */
  free: number
  /** shu davrda to'langan ko'rik summasi */
  revenue: number
  /** yozgan yo'llanmalari */
  orders: number
  admissions: number
}

export function doctorStats(db: Db, p: Period): DoctorRow[] {
  const visitDoctor = new Map(db.visits.map((v) => [v.id, v.doctorId]))
  const revenue = new Map<ID, number>()
  for (const pay of paymentsIn(db, p))
    for (const line of pay.lines)
      if (line.kind === 'visit') {
        const d = visitDoctor.get(line.refId)
        if (d) revenue.set(d, (revenue.get(d) ?? 0) + line.amount)
      }
  const visits = db.visits.filter((v) => v.status !== 'cancelled' && inPeriod(v.date, p))
  const orders = db.orders.filter((o) => o.status !== 'cancelled' && atIn(o.createdAt, p))
  const stays = db.stays.filter((s) => atIn(s.admittedAt, p))
  return db.staff
    .filter((s) => s.role === 'doctor')
    .map((doctor) => {
      const mine = visits.filter((v) => v.doctorId === doctor.id)
      return {
        doctor,
        visits: mine.length,
        waiting: mine.filter((v) => v.status === 'waiting').length,
        inProgress: mine.filter((v) => v.status === 'in_progress').length,
        done: mine.filter((v) => v.status === 'done').length,
        free: mine.filter((v) => v.payment === 'free').length,
        revenue: revenue.get(doctor.id) ?? 0,
        orders: orders.filter((o) => o.orderedBy === doctor.id).length,
        admissions: stays.filter((s) => s.doctorId === doctor.id).length,
      }
    })
}

// ─────────────────────────── xizmatlar ───────────────────────────

export interface ServiceRow {
  serviceId: ID
  title: LText
  category: ServiceCategory
  /** yo'llanmalar soni */
  count: number
  /** seanslar (fizio/massaj) yoki 1 */
  qty: number
  amount: number
}

/** Shu davrda yozilgan (bekor qilinmagan) yo'llanmalar, xizmat bo'yicha. */
export function serviceStats(db: Db, p: Period): ServiceRow[] {
  const map = new Map<ID, ServiceRow>()
  for (const o of db.orders) {
    if (o.status === 'cancelled' || !atIn(o.createdAt, p)) continue
    const row = map.get(o.serviceId) ?? { serviceId: o.serviceId, title: o.title, category: o.category, count: 0, qty: 0, amount: 0 }
    row.count += 1
    row.qty += o.qty
    row.amount += o.total
    map.set(o.serviceId, row)
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount || b.count - a.count)
}

// ─────────────────────────── statsionar ───────────────────────────

/** Bemor shu kuni o'rinda bo'lganmi (chiqish kuni hisoblanmaydi; bir kunlik yotish — 1 kun). */
function occupiedOn(stay: Stay, d: ISODate, today: ISODate): boolean {
  const from = dateOf(stay.admittedAt)
  if (d < from) return false
  if (!stay.dischargedAt) return d <= today
  const to = dateOf(stay.dischargedAt)
  return d < to || (d === from && to === from)
}

function roomOn(stay: Stay, d: ISODate): ID | undefined {
  const seg = stay.beds.find((s) => dateOf(s.from) <= d && (!s.to || dateOf(s.to) > d)) ?? currentBed(stay) ?? stay.beds[stay.beds.length - 1]
  return seg?.roomId
}

export interface InpatientStats {
  admissions: number
  discharges: number
  emergency: number
  dayCare: number
  /** hozir yotganlar */
  activeNow: number
  bedDays: number
  /** shu davrda chiqarilganlarning o'rtacha yotish kuni */
  avgStay: number
  capacity: number
  /** o'rin-kun / (o'rinlar × kunlar) */
  occupancy: number
  roomRevenue: number
  byRoomType: { type: RoomType; rooms: number; beds: number; bedDays: number; occupancy: number; admissions: number }[]
  byOutcome: { outcome: StayOutcome; count: number }[]
}

export function inpatientStats(db: Db, p: Period): InpatientStats {
  const today = todayISO()
  const days = periodDates(p).filter((d) => d <= today)
  const rooms = db.rooms.filter((r) => r.active)
  const roomType = new Map(db.rooms.map((r) => [r.id, r.roomTypeId]))
  const capacity = sum(rooms, (r) => r.capacity)

  const typeDays = new Map<ID, number>()
  let bedDays = 0
  for (const d of days)
    for (const s of db.stays) {
      if (!occupiedOn(s, d, today)) continue
      bedDays += 1
      const t = roomType.get(roomOn(s, d) ?? '')
      if (t) typeDays.set(t, (typeDays.get(t) ?? 0) + 1)
    }

  const admitted = db.stays.filter((s) => atIn(s.admittedAt, p))
  const discharged = db.stays.filter((s) => atIn(s.dischargedAt, p))
  const avgStay = discharged.length
    ? sum(discharged, (s) => Math.max(1, diffDays(dateOf(s.admittedAt), dateOf(s.dischargedAt!)))) / discharged.length
    : 0

  const byRoomType = db.roomTypes.map((type) => {
    const tRooms = rooms.filter((r) => r.roomTypeId === type.id)
    const beds = sum(tRooms, (r) => r.capacity)
    const bd = typeDays.get(type.id) ?? 0
    return {
      type,
      rooms: tRooms.length,
      beds,
      bedDays: bd,
      occupancy: beds && days.length ? bd / (beds * days.length) : 0,
      admissions: admitted.filter((s) => roomType.get(s.beds[0]?.roomId ?? '') === type.id).length,
    }
  })

  const outcomes: StayOutcome[] = ['recovered', 'improved', 'unchanged', 'worse', 'transferred']
  return {
    admissions: admitted.length,
    discharges: discharged.length,
    emergency: admitted.filter((s) => s.emergency).length,
    dayCare: admitted.filter((s) => s.dayCare).length,
    activeNow: db.stays.filter((s) => s.status === 'active').length,
    bedDays,
    avgStay,
    capacity,
    occupancy: capacity && days.length ? bedDays / (capacity * days.length) : 0,
    roomRevenue: sum(paymentsIn(db, p), (x) => sum(x.lines, (l) => (l.kind === 'room' ? l.amount : 0))),
    byRoomType,
    byOutcome: outcomes.map((outcome) => ({ outcome, count: discharged.filter((s) => s.outcome === outcome).length })),
  }
}

/** Qavatlar bandligi (hozir). */
export function floorOccupancy(db: Db): { floor: Floor; capacity: number; occupied: number; rooms: number }[] {
  const occupiedByRoom = new Map<ID, number>()
  for (const s of db.stays) {
    if (s.status !== 'active') continue
    const seg = currentBed(s)
    if (seg) occupiedByRoom.set(seg.roomId, (occupiedByRoom.get(seg.roomId) ?? 0) + 1)
  }
  return [...db.floors]
    .sort((a, b) => a.number - b.number)
    .map((floor) => {
      const rooms = db.rooms.filter((r) => r.active && r.floorId === floor.id)
      return {
        floor,
        rooms: rooms.length,
        capacity: sum(rooms, (r) => r.capacity),
        occupied: sum(rooms, (r) => occupiedByRoom.get(r.id) ?? 0),
      }
    })
}

// ─────────────────────────── hamshiralar ───────────────────────────

export interface NurseRow {
  nurse: Staff
  shifts: number
  hours: number
  done: number
  refused: number
  skipped: number
}

export function nurseStats(db: Db, p: Period, now: Date = new Date(nowMs())): { plan: TaskStats; rows: NurseRow[] } {
  const today = todayISO()
  const plan: TaskStats = { total: 0, done: 0, refused: 0, skipped: 0, pending: 0, overdue: 0 }
  for (const d of periodDates(p)) {
    if (d > today) break
    const st = taskStats(tasksForDate(db, d, now))
    plan.total += st.total
    plan.done += st.done
    plan.refused += st.refused
    plan.skipped += st.skipped
    plan.pending += st.pending
    plan.overdue += st.overdue
  }
  const marks = db.taskMarks.filter((m) => inPeriod(m.date, p))
  const shifts = db.shifts.filter((s) => atIn(s.openedAt, p))
  const rows = db.staff
    .filter((s) => s.role === 'nurse')
    .map((nurse) => {
      const mine = marks.filter((m) => m.nurseId === nurse.id)
      const sh = shifts.filter((s) => s.nurseId === nurse.id)
      return {
        nurse,
        shifts: sh.length,
        hours: sum(sh, (s) => Math.max(0, (s.closedAt ? new Date(s.closedAt) : now).getTime() - new Date(s.openedAt).getTime()) / 3_600_000),
        done: mine.filter((m) => m.status === 'done').length,
        refused: mine.filter((m) => m.status === 'refused').length,
        skipped: mine.filter((m) => m.status === 'skipped').length,
      }
    })
  return { plan, rows }
}

// ─────────────────────────── laboratoriya / diagnostika / muolajalar ───────────────────────────

export interface ExecRow {
  category: ServiceCategory
  ordered: number
  done: number
  /** navbatda yoki jarayonda (to'lanmaganlar hisobga kirmaydi) */
  open: number
  unpaid: number
  /** natijagacha o'rtacha vaqt, soat (lab/ifa/uzi/ekg) */
  avgHours?: number
  /** shu davrda o'tkazilgan seanslar (fizio/massaj) */
  sessions?: number
}

export function execStats(db: Db, p: Period): { rows: ExecRow[]; labGroups: { group: string; count: number }[] } {
  const orders = db.orders.filter((o) => o.status !== 'cancelled' && atIn(o.createdAt, p))
  // qo'shilgan toifa: faol bo'lsa yoki shu davrda yo'llanmasi bo'lsa
  const categories = categoryOrder(db).filter((c) => isBuiltinCategory(c) || findCategory(db, c)?.active || orders.some((o) => o.category === c))
  const rows = categories.map((category): ExecRow => {
    const list = orders.filter((o) => o.category === category)
    const done = list.filter((o) => o.status === 'done')
    const timed = done.filter((o) => o.doneAt)
    const isCourse = isCourseCategory(db, category)
    return {
      category,
      ordered: list.length,
      done: done.length,
      open: list.filter((o) => o.status === 'queued' || o.status === 'in_progress').length,
      unpaid: list.filter((o) => o.status === 'unpaid').length,
      // qo'shilgan toifada alohida "boshlash" yo'q (bajarilganda belgilanadi) — yo'llanma yozilganidan hisoblanadi
      avgHours:
        !isCourse && timed.length
          ? sum(timed, (o) => (new Date(o.doneAt!).getTime() - new Date((isBuiltinCategory(category) && o.startedAt) || o.createdAt).getTime()) / 3_600_000) / timed.length
          : undefined,
      sessions: isCourse
        ? sum(
            db.orders.filter((o) => o.category === category),
            (o) => (o.sessions ?? []).filter((s) => atIn(s.at, p)).length,
          )
        : undefined,
    }
  })
  const testGroup = new Map(db.labTests.map((t) => [t.id, t.group]))
  const serviceTest = new Map(db.services.map((s) => [s.id, s.labTestId]))
  const groups = new Map<string, number>()
  for (const o of orders) {
    if (o.category !== 'lab' && o.category !== 'ifa') continue
    const g = testGroup.get(serviceTest.get(o.serviceId) ?? '') ?? (o.category === 'ifa' ? 'ИФА' : '—')
    groups.set(g, (groups.get(g) ?? 0) + 1)
  }
  return { rows, labGroups: [...groups.entries()].map(([group, count]) => ({ group, count })).sort((a, b) => b.count - a.count) }
}

// ─────────────────────────── manbalar ───────────────────────────

/** 'unknown' — manba qo'shilishidan oldin ro'yxatga olingan (manbasi yozilmagan) bemorlar. */
export type SourceKey = PatientSource | 'unknown'

export interface SourceNoteRow {
  /** '' — tafsilot yozilmagan */
  note: string
  patients: number
  revenue: number
}

export interface SourceRow {
  source: SourceKey
  /** shu davrda ro'yxatga olingan bemorlar */
  patients: number
  /** shu bemorlarning shu davrdagi to'lovlari */
  revenue: number
  /** tafsilot bo'yicha: qaysi kanal, banner, klinika, kim tavsiya qilgan */
  notes: SourceNoteRow[]
}

/** Shu davrda ro'yxatga olingan bemorlar qayerdan bilib kelgani va ularning shu davrdagi to'lovlari. */
export function sourceStats(db: Db, p: Period): SourceRow[] {
  const patients = db.patients.filter((x) => atIn(x.createdAt, p))
  const paid = new Map<ID, number>()
  for (const pay of paymentsIn(db, p)) paid.set(pay.patientId, (paid.get(pay.patientId) ?? 0) + pay.amount)
  const revenueOf = (list: Patient[]) => sum(list, (x) => paid.get(x.id) ?? 0)
  const row = (source: SourceKey): SourceRow => {
    const mine = patients.filter((x) => (x.source ?? 'unknown') === source)
    const notes = source === 'unknown' ? [] : groupBySourceNote(mine).map((g) => ({ note: g.note, patients: g.patients.length, revenue: revenueOf(g.patients) }))
    return { source, patients: mine.length, revenue: revenueOf(mine), notes }
  }
  const known = PATIENT_SOURCES.map(row).sort((a, b) => b.patients - a.patients || b.revenue - a.revenue)
  const unknown = row('unknown')
  return unknown.patients > 0 ? [...known, unknown] : known
}

// ─────────────────────────── so'nggi harakatlar ───────────────────────────

export interface FeedItem {
  id: string
  at: ISODateTime
  kind: 'payment' | 'admit' | 'discharge'
  patientId: ID
  amount?: number
  method?: PaymentMethod
  staffId?: ID
  /** statsionar to'lovi: yakuniy hisob-kitob yoki oldindan to'lov */
  stay?: 'settlement' | 'deposit'
}

export function recentFeed(db: Db, limit = 8): FeedItem[] {
  const items: FeedItem[] = []
  for (const pay of db.payments)
    items.push({ id: pay.id, at: pay.createdAt, kind: 'payment', patientId: pay.patientId, amount: pay.amount, method: pay.method, staffId: pay.cashierId, stay: isDeposit(pay) ? 'deposit' : pay.stayId ? 'settlement' : undefined })
  for (const s of db.stays) {
    items.push({ id: `${s.id}.in`, at: s.admittedAt, kind: 'admit', patientId: s.patientId, staffId: s.doctorId })
    if (s.dischargedAt) items.push({ id: `${s.id}.out`, at: s.dischargedAt, kind: 'discharge', patientId: s.patientId, staffId: s.doctorId })
  }
  const now = nowMs()
  return items
    .filter((i) => new Date(i.at).getTime() <= now)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
}
