import { tasksForDate, type NurseTask } from './clinic'
import { addDays, dateOf, nowMs, todayISO } from './dates'
import type { Db, ID, ISODate, NurseShift, Staff, TaskMark, TaskStatus } from './types'

/**
 * Katta hamshira nazorati (faqat brauzerda hisoblanadi, serverga ko'chirilmaydi). Vazifalar hamshiraga biriktirilmaydi —
 * istalgan smenadagi hamshira belgilaydi, shuning uchun "kechikkan" — bo'lim bo'yicha, hamshira bo'yicha — u qo'ygan belgilar.
 */

/** Smena shuncha soatdan ko'p ochiq tursa — "yopilmay qolgan" (oddiy smena 12 soat). */
export const STALE_SHIFT_HOURS = 14

export function shiftMinutes(s: NurseShift, now: Date): number {
  const end = s.closedAt ? new Date(s.closedAt).getTime() : now.getTime()
  return Math.max(0, (end - new Date(s.openedAt).getTime()) / 60_000)
}

/** Ochiq va juda uzoq davom etayotgan smena — hamshira yopishni unutgan. */
export function isStaleShift(s: NurseShift, now: Date): boolean {
  return !s.closedAt && shiftMinutes(s, now) > STALE_SHIFT_HOURS * 60
}

/** Hamshiralar: faollari oldin, keyin ism bo'yicha. */
export function nursesOf(db: Db): Staff[] {
  return db.staff.filter((s) => s.role === 'nurse').sort((a, b) => Number(b.active) - Number(a.active) || a.fullName.localeCompare(b.fullName))
}

export function openShifts(db: Db): NurseShift[] {
  return db.shifts.filter((s) => !s.closedAt).sort((a, b) => a.openedAt.localeCompare(b.openedAt))
}

/** Shu kunga to'g'ri keladigan smenalar (kun ichida ochilgan yoki o'tgan kundan davom etgan). */
export function shiftsOnDate(db: Db, date: ISODate): NurseShift[] {
  return db.shifts.filter((s) => dateOf(s.openedAt) <= date && (!s.closedAt || dateOf(s.closedAt) >= date)).sort((a, b) => a.openedAt.localeCompare(b.openedAt))
}

/** [from, to] oralig'ida ochilgan smenalar (yangisi tepada). */
export function shiftsBetween(db: Db, from: ISODate, to: ISODate, nurseId?: ID): NurseShift[] {
  return db.shifts
    .filter((s) => {
      const d = dateOf(s.openedAt)
      return d >= from && d <= to && (!nurseId || s.nurseId === nurseId)
    })
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
}

export interface NurseDayRow {
  nurse: Staff
  shifts: NurseShift[]
  /** hozir ochiq smenasi (faqat bugun uchun ma'noli) */
  open?: NurseShift
  marks: Record<TaskStatus, number>
  total: number
  /** katta hamshira tuzatgan belgilar */
  edited: number
}

/** Hamshiralar bo'yicha kun: smenalari va qo'ygan belgilari. Smenasi ham, belgisi ham yo'q nofaol hamshira — ko'rsatilmaydi. */
export function nurseDayRows(db: Db, date: ISODate, tasks: NurseTask[]): NurseDayRow[] {
  const shifts = shiftsOnDate(db, date)
  const rows: NurseDayRow[] = []
  for (const nurse of nursesOf(db)) {
    const mine = tasks.filter((t) => t.mark?.nurseId === nurse.id).map((t) => t.mark as TaskMark)
    const own = shifts.filter((s) => s.nurseId === nurse.id)
    if (!nurse.active && !own.length && !mine.length) continue
    const marks: Record<TaskStatus, number> = { done: 0, refused: 0, skipped: 0 }
    for (const m of mine) marks[m.status]++
    rows.push({
      nurse,
      shifts: own,
      open: own.find((s) => !s.closedAt),
      marks,
      total: mine.length,
      edited: mine.filter((m) => m.editedBy).length,
    })
  }
  // smenada bo'lganlar va ko'p belgi qo'yganlar tepada
  return rows.sort((a, b) => Number(!!b.open) - Number(!!a.open) || b.total - a.total || Number(b.shifts.length > 0) - Number(a.shifts.length > 0))
}

/** Menyu belgisi: bugungi kechikkan vazifalar + yopilmay qolgan smenalar. */
export function nurseAlertCount(db: Db, now: Date = new Date(nowMs())): number {
  const overdue = tasksForDate(db, todayISO(), now).filter((t) => t.overdue).length
  return overdue + db.shifts.filter((s) => isStaleShift(s, now)).length
}

/** Smenalar tarixi filtri uchun standart oraliq: oxirgi 7 kun. */
export function defaultRange(today: ISODate): { from: ISODate; to: ISODate } {
  return { from: addDays(today, -6), to: today }
}
