import { dateOf } from './dates'
import type { Db, ISODate, Order, ServiceCategory } from './types'

/**
 * Qabulxona uchun tayyor natijalar (faqat brauzerda): tahlil, IFA, UZI, EKG — natijasi chop etilib bemorga beriladi.
 */

export const isResultCategory = (c: ServiceCategory) => c === 'lab' || c === 'ifa' || c === 'uzi' || c === 'ekg'

/** [date] kuni tayyor bo'lgan natijalar — yangisi tepada. */
export function readyResults(db: Db, date: ISODate): Order[] {
  return db.orders
    .filter((o) => o.status === 'done' && !!o.doneAt && isResultCategory(o.category) && dateOf(o.doneAt) === date)
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
}

/** Hali ochilmagan (ko'rilmagan / chop etilmagan) natijalar soni. */
export function unseenResultCount(db: Db, date: ISODate, seen: ReadonlySet<string>): number {
  return readyResults(db, date).filter((o) => !seen.has(o.id)).length
}
