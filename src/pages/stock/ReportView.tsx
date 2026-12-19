import { ArrowDownToLine, BarChart3, Boxes, Microscope, Package, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useToday } from '@/app/useNow'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, StatTile } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { monthOf } from '@/domain/clinic'
import { fmtSum } from '@/domain/format'
import { equipmentStatusLabel, monthTitle } from '@/domain/labels'
import { fmtQty, stockMonthReport } from '@/domain/stock'
import { useTr } from '@/i18n'
import { MonthPicker } from '../payroll/MonthPicker'

const num = 'text-right whitespace-nowrap tabular-nums'

/**
 * Oylik sklad hisoboti (admin, katta hamshira): apparat bo'yicha — oy boshidagi qoldiq, kirim, sarf, hisobdan
 * chiqarish, oy oxiridagi qoldiq va summalar (o'rtacha kirim narxida). Tushum/foyda hisobotlariga kirmaydi.
 */
export function ReportView() {
  const tr = useTr()
  const db = useDb()
  const today = useToday()
  const [month, setMonth] = useState(() => monthOf(today))
  const report = useMemo(() => stockMonthReport(db, month), [db, month])
  const { totals } = report

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <MonthPicker value={month} onChange={setMonth} max={monthOf(today)} />
        <span className="text-[13px] text-slate-500">{tr("Summalar — o'rtacha kirim narxida", 'Суммы — по средней цене прихода')}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile label={tr('Kirim summasi', 'Сумма прихода')} value={fmtSum(totals.inSum)} icon={ArrowDownToLine} accent="aqua" />
        <StatTile label={tr('Sarf summasi', 'Сумма расхода')} value={fmtSum(totals.spentSum)} hint={tr('xizmatlarga + hisobdan chiqarilgan', 'на услуги + списано')} icon={Wallet} accent="brand" />
        <StatTile label={tr('Oy oxiridagi qoldiq', 'Остаток на конец месяца')} value={fmtSum(totals.closingSum)} icon={Boxes} accent="navy" className="col-span-2 lg:col-span-1" />
      </div>

      {report.groups.length === 0 ? (
        <Card>
          <EmptyState icon={BarChart3} title={tr(`${monthTitle(tr, month)}: harakat yo'q`, `${monthTitle(tr, month)}: движений нет`)} />
        </Card>
      ) : (
        report.groups.map((g) => (
          <Card key={g.equipment?.id ?? '-'}>
            <CardHeader
              icon={g.equipment ? Microscope : Package}
              title={g.equipment?.name ?? tr('Umumiy materiallar (apparatsiz)', 'Общие материалы (без аппарата)')}
              subtitle={g.equipment ? equipmentStatusLabel(tr, g.equipment.status) : undefined}
              band
              actions={
                <div className="text-right text-[13px] text-slate-600">
                  {tr('Sarf', 'Расход')}: <b className="text-brand-950 tabular-nums">{fmtSum(g.totals.spentSum)}</b>
                </div>
              }
            />
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Material', 'Материал')}</th>
                    <th className="text-right">{tr('Oy boshida', 'На начало')}</th>
                    <th className="text-right">{tr('Kirim', 'Приход')}</th>
                    <th className="text-right">{tr('Xizmatga', 'На услуги')}</th>
                    <th className="text-right">{tr('Hisobdan chiq.', 'Списано')}</th>
                    <th className="text-right">{tr('Oy oxirida', 'На конец')}</th>
                    <th className="text-right">{tr("O'rtacha narx", 'Средняя цена')}</th>
                    <th className="text-right">{tr('Sarf summasi', 'Сумма расхода')}</th>
                    <th className="text-right">{tr('Qoldiq summasi', 'Сумма остатка')}</th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((r) => (
                    <tr key={r.item.id}>
                      <td>
                        <div className="font-semibold text-brand-950">{r.item.name}</div>
                        <div className="text-xs text-slate-500">{r.item.unit}</div>
                      </td>
                      <td className={cx(num, 'text-slate-600')}>{fmtQty(r.opening)}</td>
                      <td className={num}>
                        {r.inQty ? (
                          <>
                            <div className="font-semibold text-aqua-700">+{fmtQty(r.inQty)}</div>
                            <div className="text-xs text-slate-500">{fmtSum(r.inSum)}</div>
                          </>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className={cx(num, 'text-slate-700')}>{r.useQty ? fmtQty(r.useQty) : <span className="text-slate-300">—</span>}</td>
                      <td className={cx(num, r.outQty ? 'text-amber-700' : '')}>{r.outQty ? fmtQty(r.outQty) : <span className="text-slate-300">—</span>}</td>
                      <td className={cx(num, 'font-bold', r.closing <= 0 ? 'text-rose-600' : 'text-brand-950')}>{fmtQty(r.closing)}</td>
                      <td className={cx(num, 'text-slate-600')}>{r.avg ? fmtSum(Math.round(r.avg)) : '—'}</td>
                      <td className={cx(num, 'font-semibold text-brand-900')}>{fmtSum(r.spentSum)}</td>
                      <td className={cx(num, 'text-slate-700')}>{fmtSum(r.closingSum)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-semibold">
                    <td colSpan={2}>{tr('Jami', 'Итого')}</td>
                    <td className={num}>{fmtSum(g.totals.inSum)}</td>
                    <td colSpan={4} />
                    <td className={cx(num, 'text-brand-950')}>{fmtSum(g.totals.spentSum)}</td>
                    <td className={num}>{fmtSum(g.totals.closingSum)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        ))
      )}
    </div>
  )
}
