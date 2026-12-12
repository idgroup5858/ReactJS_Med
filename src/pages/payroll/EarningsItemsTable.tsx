import { Link } from 'react-router'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/misc'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { useDb } from '@/data/db'
import type { ShareItem } from '@/domain/clinic'
import { fmtDateTime, fmtMoney, patientShort } from '@/domain/format'
import { categoryLabel, shareBasisLabel } from '@/domain/labels'
import type { ShareBasis } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'

const BASIS_TONE: Record<ShareBasis, BadgeTone> = { consult: 'blue', referral: 'aqua', stay: 'navy', performed: 'violet' }

/** Ulush manbalari jadvali: har bir to'lov qatori → kimga, qancha foiz, qancha ulush. */
export function EarningsItemsTable({
  items,
  perPage = 12,
  showStaff,
  linkPatients = true,
}: {
  items: ShareItem[]
  perPage?: number
  showStaff?: boolean
  /** bemor kartasiga havola (diagnostika roli bemor kartasini ochmaydi) */
  linkPatients?: boolean
}) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const { page, setPage, pages, pageItems, total } = usePagination(items, perPage)
  if (items.length === 0)
    return <EmptyState title={tr("Bu oyda ulush yo'q", 'В этом месяце доли нет')} text={tr("To'lovlar tushganda shu yerda ko'rinadi", 'Появится, когда поступят оплаты')} />
  const sumBase = items.reduce((s, i) => s + i.base, 0)
  const sumAmount = items.reduce((s, i) => s + i.amount, 0)
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>{tr('Sana', 'Дата')}</th>
              <th>{tr('Chek', 'Чек')}</th>
              {showStaff && <th>{tr('Xodim', 'Сотрудник')}</th>}
              <th>{tr('Bemor', 'Пациент')}</th>
              <th>{tr('Xizmat', 'Услуга')}</th>
              <th>{tr('Asos', 'Основание')}</th>
              <th className="text-right">{tr('Summa', 'Сумма')}</th>
              <th className="text-right">%</th>
              <th className="text-right">{tr('Ulush', 'Доля')}</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((i, idx) => (
              <tr key={`${i.paymentId}.${i.basis}.${idx}`}>
                <td className="whitespace-nowrap text-slate-600 tabular-nums">{fmtDateTime(i.at)}</td>
                <td className="text-slate-500 tabular-nums">№{i.paymentNo}</td>
                {showStaff && <td className="whitespace-nowrap">{db.staff.find((s) => s.id === i.staffId)?.fullName ?? '—'}</td>}
                <td className="whitespace-nowrap">
                  {linkPatients ? (
                    <Link to={`/patients/${i.patientId}`} className="font-medium text-slate-800 hover:text-brand-700">
                      {patientShort(db.patients.find((p) => p.id === i.patientId))}
                    </Link>
                  ) : (
                    <span className="font-medium text-slate-800">{patientShort(db.patients.find((p) => p.id === i.patientId))}</span>
                  )}
                </td>
                <td className="max-w-72 truncate text-slate-700" title={loc(i.title)}>
                  {loc(i.title)}
                </td>
                <td>
                  <Badge tone={BASIS_TONE[i.basis]}>{shareBasisLabel(tr, i.basis)}</Badge>
                  {i.category && i.basis === 'referral' && <div className="mt-0.5 text-[11px] whitespace-nowrap text-slate-400">{categoryLabel(tr, i.category)}</div>}
                </td>
                <td className="text-right text-slate-600 tabular-nums">{fmtMoney(i.base)}</td>
                <td className="text-right text-slate-500 tabular-nums">{i.percent}%</td>
                <td className="text-right font-semibold text-slate-800 tabular-nums">{fmtMoney(i.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50/80 font-semibold text-slate-800">
              <td className="px-3 py-2.5" colSpan={showStaff ? 6 : 5}>
                {tr('Jami', 'Итого')}: {items.length} {tr('ta', 'шт.')}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{fmtMoney(sumBase)}</td>
              <td />
              <td className="px-3 py-2.5 text-right tabular-nums">{fmtMoney(sumAmount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {pages > 1 && <Pagination className="mt-3 px-1" page={page} pages={pages} total={total} onChange={setPage} />}
    </div>
  )
}
