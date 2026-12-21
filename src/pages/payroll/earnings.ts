import type { ShareItem } from '@/domain/clinic'
import { fmtDateTime, patientName } from '@/domain/format'
import { categoryLabel, shareBasisLabel } from '@/domain/labels'
import type { Db, ShareBasis } from '@/domain/types'
import type { LText, Tr } from '@/i18n'
import { downloadCsv } from '@/pages/admin/reports/csv'

/** "2026-12" → "2026-11" / "2027-01" */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** Ulush oladigan asoslar — rol bo'yicha (nol bo'lsa ham ko'rsatiladi). UZI/EKG vrachi va laborant — bajargan tekshiruvlari. */
export function basesForRole(role: string): ShareBasis[] {
  return role === 'diagnostics' || role === 'lab' ? ['performed'] : ['consult', 'referral', 'stay']
}

/** Ulushlar ro'yxatini CSV ga. */
export function exportEarningsCsv(fileName: string, items: ShareItem[], db: Db, tr: Tr, loc: (t: LText) => string, withStaff = false): void {
  const patients = new Map(db.patients.map((p) => [p.id, p]))
  const staff = new Map(db.staff.map((s) => [s.id, s]))
  const header = [
    tr('Sana', 'Дата'),
    tr('Chek №', 'Чек №'),
    ...(withStaff ? [tr('Xodim', 'Сотрудник')] : []),
    tr('Bemor', 'Пациент'),
    tr('Xizmat', 'Услуга'),
    tr('Asos', 'Основание'),
    tr('Summa', 'Сумма'),
    '%',
    tr('Ulush', 'Доля'),
  ]
  const rows = items.map((i) => [
    fmtDateTime(i.at),
    i.paymentNo,
    ...(withStaff ? [staff.get(i.staffId)?.fullName ?? ''] : []),
    patientName(patients.get(i.patientId)),
    loc(i.title),
    i.category && i.basis === 'referral' ? `${shareBasisLabel(tr, i.basis)} · ${categoryLabel(tr, i.category)}` : shareBasisLabel(tr, i.basis),
    i.base,
    i.percent,
    i.amount,
  ])
  downloadCsv(fileName, header, rows)
}
