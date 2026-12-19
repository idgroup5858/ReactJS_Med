// Faqat frontend (backendga nusxalanmaydi — `sync:domain` ro'yxatida yo'q): qabulxona uchun qayta ko'rik eslatmalari.
import { followUpInfo } from './clinic'
import { addDays } from './dates'
import type { Db, ISODate, Patient, Staff, Visit } from './types'

/** O'tgan shuncha kun ichida belgilangan, lekin bemor kelmagan qayta ko'riklar — "o'tkazib yuborilgan". */
export const MISSED_DAYS = 30
/** "Kelgusi": ertadan keyingi shuncha kun. */
export const UPCOMING_DAYS = 30

export interface FollowUp {
  /** vrach qayta ko'rik sanasini belgilagan qabul */
  visit: Visit
  /** belgilangan sana (`visit.nextVisitDate`) */
  date: ISODate
  patient?: Patient
  doctor?: Staff
  /**
   * Bemorning shu vrachga keyingi qabuli (kelgan yoki ro'yxatga olingan) — eslatma kerak emas. O'sha qabulda yangi
   * sana belgilansa, u alohida qayta ko'rik bo'ladi.
   */
  came?: Visit
  /** shu sanada kelsa ko'rik bepul (oxirgi pullik qabuldan `freeFollowUpDays` ichida) */
  free: boolean
}

/** Vrach belgilagan qayta ko'riklar, sanasi [from, to] ichida. Tartib: sana, bemor. */
export function followUps(db: Db, from: ISODate, to: ISODate): FollowUp[] {
  const out: FollowUp[] = []
  for (const visit of db.visits) {
    const date = visit.nextVisitDate
    if (!date || date < from || date > to || visit.status === 'cancelled') continue
    const came = db.visits
      .filter((w) => w.patientId === visit.patientId && w.doctorId === visit.doctorId && w.status !== 'cancelled' && w.createdAt > visit.createdAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
    out.push({
      visit,
      date,
      patient: db.patients.find((p) => p.id === visit.patientId),
      doctor: db.staff.find((s) => s.id === visit.doctorId),
      came,
      free: followUpInfo(db, visit.patientId, visit.doctorId, date).free,
    })
  }
  const name = (f: FollowUp) => (f.patient ? `${f.patient.lastName} ${f.patient.firstName}` : '')
  return out.sort((a, b) => a.date.localeCompare(b.date) || name(a).localeCompare(name(b)))
}

export interface FollowUpBoard {
  /** ertaga keladiganlar — bir kun oldin eslatiladi */
  tomorrow: FollowUp[]
  /** bugun kelishi kerak, hali ro'yxatga olinmagan */
  todayPending: FollowUp[]
  /** bugun kelishi kerak edi va bugun ro'yxatga olindi */
  todayCame: FollowUp[]
  /** ertadan keyin, `UPCOMING_DAYS` kungacha */
  upcoming: FollowUp[]
  /** o'tgan `MISSED_DAYS` kun ichida, kelmagan (yaqinlari birinchi) */
  missed: FollowUp[]
}

/**
 * Qabulxona eslatmalari [today] ga nisbatan. Belgilangan sanadan oldin kelib ketgan bemor (keyingi qabuli bor) hech
 * qayerda chiqmaydi.
 */
export function followUpBoard(db: Db, today: ISODate): FollowUpBoard {
  const tomorrow = addDays(today, 1)
  const all = followUps(db, addDays(today, -MISSED_DAYS), addDays(tomorrow, UPCOMING_DAYS))
  const pending = all.filter((f) => !f.came)
  return {
    tomorrow: pending.filter((f) => f.date === tomorrow),
    todayPending: pending.filter((f) => f.date === today),
    todayCame: all.filter((f) => f.date === today && f.came?.date === today),
    upcoming: pending.filter((f) => f.date > tomorrow),
    missed: pending.filter((f) => f.date < today).sort((a, b) => b.date.localeCompare(a.date)),
  }
}

/** Eslatish kerak bo'lganlar soni (menyu belgisi): ertaga + bugun hali kelmagan. */
export function followUpAlertCount(db: Db, today: ISODate): number {
  const b = followUpBoard(db, today)
  return b.tomorrow.length + b.todayPending.length
}
