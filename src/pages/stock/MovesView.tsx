import { ArrowDownToLine, ArrowUpFromLine, FlaskConical, History, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useToday } from '@/app/useNow'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState, StatTile } from '@/components/ui/misc'
import { removeStockMove } from '@/data/actions'
import { useDb } from '@/data/db'
import { monthOf } from '@/domain/clinic'
import { dateOf } from '@/domain/dates'
import { fmtDateTime, fmtSum, patientName, shortName } from '@/domain/format'
import { monthTitle, stockMoveLabel } from '@/domain/labels'
import { fmtQty, signedQty } from '@/domain/stock'
import type { StockMove, StockMoveKind } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { runAction } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { MonthPicker } from '../payroll/MonthPicker'

const TONE: Record<StockMoveKind, BadgeTone> = { in: 'aqua', use: 'blue', out: 'amber' }

/** Kirim-chiqim jurnali (admin, katta hamshira): oy va material bo'yicha; kirim va qo'lda chiqarishni bekor qilish mumkin. */
export function MovesView() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const today = useToday()
  const [month, setMonth] = useState(() => monthOf(today))
  const [itemId, setItemId] = useState('')
  const [kind, setKind] = useState<StockMoveKind | ''>('')

  const moves = useMemo(
    () =>
      db.stockMoves
        .filter((m) => monthOf(dateOf(m.at)) === month && (!itemId || m.itemId === itemId) && (!kind || m.kind === kind))
        .sort((a, b) => b.at.localeCompare(a.at)),
    [db.stockMoves, month, itemId, kind],
  )
  const ofKind = (k: StockMoveKind) => moves.filter((m) => m.kind === k)
  const inSum = ofKind('in').reduce((s, m) => s + (m.sum ?? 0), 0)
  const item = (id: string) => db.stockItems.find((i) => i.id === id)
  const staffName = (id: string) => shortName(db.staff.find((s) => s.id === id)?.fullName)

  const describe = (m: StockMove) => {
    if (m.kind !== 'use') return m.note
    const o = db.orders.find((x) => x.id === m.orderId)
    if (!o) return m.note
    const p = db.patients.find((x) => x.id === o.patientId)
    return `${loc(o.title)} · ${patientName(p)} · №${o.no}`
  }

  const remove = async (m: StockMove) => {
    const it = item(m.itemId)
    const ok = await confirmDialog(
      tr('Yozuvni bekor qilasizmi?', 'Отменить запись?'),
      tr(`${stockMoveLabel(tr, m.kind)}: ${it?.name ?? ''} ${fmtQty(m.qty)} ${it?.unit ?? ''}. Qoldiq qayta hisoblanadi.`, `${stockMoveLabel(tr, m.kind)}: ${it?.name ?? ''} ${fmtQty(m.qty)} ${it?.unit ?? ''}. Остаток будет пересчитан.`),
      tr('Bekor qilish', 'Отменить'),
      true,
    )
    if (!ok) return
    if (await runAction(() => removeStockMove(m.id))) toast(tr('Yozuv bekor qilindi', 'Запись отменена'))
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <MonthPicker value={month} onChange={setMonth} max={monthOf(today)} />
        <select className="input w-auto min-w-52" value={itemId} onChange={(e) => setItemId(e.target.value)}>
          <option value="">{tr('Barcha materiallar', 'Все материалы')}</option>
          {db.stockItems.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={kind} onChange={(e) => setKind(e.target.value as StockMoveKind | '')}>
          <option value="">{tr('Barcha turlar', 'Все типы')}</option>
          {(['in', 'use', 'out'] as const).map((k) => (
            <option key={k} value={k}>
              {stockMoveLabel(tr, k)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile label={tr('Kirim', 'Приход')} value={ofKind('in').length} hint={fmtSum(inSum)} icon={ArrowDownToLine} accent="aqua" />
        <StatTile label={tr('Xizmatga sarf', 'Расход на услуги')} value={ofKind('use').length} icon={FlaskConical} accent="brand" />
        <StatTile label={tr('Hisobdan chiqarildi', 'Списано')} value={ofKind('out').length} icon={ArrowUpFromLine} accent={ofKind('out').length ? 'amber' : 'navy'} className="col-span-2 lg:col-span-1" />
      </div>

      <Card>
        <CardHeader icon={History} title={tr('Kirim-chiqim jurnali', 'Журнал прихода и расхода')} subtitle={monthTitle(tr, month)} band />
        {moves.length === 0 ? (
          <EmptyState icon={History} title={tr("Bu oyda yozuv yo'q", 'В этом месяце записей нет')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Vaqti', 'Время')}</th>
                  <th>{tr('Material', 'Материал')}</th>
                  <th>{tr('Turi', 'Тип')}</th>
                  <th className="text-right">{tr('Miqdor', 'Количество')}</th>
                  <th className="text-right">{tr('Summa', 'Сумма')}</th>
                  <th>{tr('Izoh', 'Комментарий')}</th>
                  <th>{tr('Kim', 'Кто')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {moves.map((m) => {
                  const it = item(m.itemId)
                  const n = signedQty(m)
                  return (
                    <tr key={m.id}>
                      <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">{fmtDateTime(m.at)}</td>
                      <td className="font-semibold text-brand-950">{it?.name ?? '—'}</td>
                      <td className="whitespace-nowrap">
                        <Badge tone={TONE[m.kind]}>{stockMoveLabel(tr, m.kind)}</Badge>
                      </td>
                      <td className={n > 0 ? 'text-right font-bold whitespace-nowrap text-aqua-700 tabular-nums' : 'text-right font-bold whitespace-nowrap text-rose-600 tabular-nums'}>
                        {n > 0 ? '+' : '−'}
                        {fmtQty(Math.abs(n))} <span className="text-xs font-normal text-slate-500">{it?.unit}</span>
                      </td>
                      <td className="text-right whitespace-nowrap text-slate-700 tabular-nums">{m.sum != null ? fmtSum(m.sum) : '—'}</td>
                      <td className="max-w-[300px] text-[13px] text-slate-600">{describe(m) || <span className="text-slate-300">—</span>}</td>
                      <td className="text-[13px] whitespace-nowrap text-slate-600">{staffName(m.by)}</td>
                      <td className="text-right">
                        {m.kind !== 'use' && <Button variant="ghost" size="xs" icon={Trash2} onClick={() => void remove(m)} title={tr('Bekor qilish', 'Отменить')} />}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
