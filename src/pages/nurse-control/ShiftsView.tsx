import { CalendarRange, Clock, History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNow } from '@/app/useNow'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, StatTile } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { toISODate } from '@/domain/dates'
import { fmtDate, shortName } from '@/domain/format'
import { defaultRange, isStaleShift, nursesOf, shiftMinutes, shiftsBetween } from '@/domain/nurseControl'
import { useTr } from '@/i18n'
import { durationText } from '../nurse/taskUi'
import { CloseShiftButton, ShiftRange, ShiftStatus } from './shiftUi'

/** Smenalar tarixi: sana oralig'i va hamshira bo'yicha, ochiq qolganini shu yerdan yopish mumkin. */
export function ShiftsView() {
  const tr = useTr()
  const db = useDb()
  const now = useNow(60_000)
  const today = toISODate(now)
  const [range, setRange] = useState(() => defaultRange(today))
  const [nurseId, setNurseId] = useState('')
  const from = range.from <= range.to ? range.from : range.to
  const to = range.from <= range.to ? range.to : range.from

  const nurses = useMemo(() => nursesOf(db), [db])
  const shifts = useMemo(() => shiftsBetween(db, from, to, nurseId || undefined), [db, from, to, nurseId])
  const totalMin = shifts.reduce((sum, s) => sum + shiftMinutes(s, now), 0)
  const byOthers = shifts.filter((s) => s.closedBy).length
  const name = (id?: string) => db.staff.find((s) => s.id === id)?.fullName

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarRange size={18} className="text-brand-500" />
        <input type="date" className="input w-auto" value={range.from} max={today} onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))} />
        <span className="text-slate-400">—</span>
        <input type="date" className="input w-auto" value={range.to} max={today} onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))} />
        <select className="input w-auto min-w-48" value={nurseId} onChange={(e) => setNurseId(e.target.value)}>
          <option value="">{tr('Barcha hamshiralar', 'Все медсёстры')}</option>
          {nurses.map((n) => (
            <option key={n.id} value={n.id}>
              {n.fullName}
              {n.active ? '' : ` (${tr('nofaol', 'неактивна')})`}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile label={tr('Smenalar', 'Смены')} value={shifts.length} icon={History} accent="brand" />
        <StatTile label={tr('Jami vaqt', 'Всего времени')} value={durationText(tr, totalMin)} icon={Clock} accent="aqua" />
        <StatTile
          label={tr('Katta hamshira yopgan', 'Закрыто старшей медсестрой')}
          value={byOthers}
          hint={tr('hamshira yopishni unutgan', 'медсестра забыла закрыть')}
          icon={History}
          accent={byOthers ? 'amber' : 'navy'}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <Card>
        <CardHeader icon={History} title={tr('Smenalar tarixi', 'История смен')} subtitle={`${fmtDate(from)} — ${fmtDate(to)}`} band />
        {shifts.length === 0 ? (
          <EmptyState icon={History} title={tr("Bu oraliqda smena yo'q", 'В этом периоде смен нет')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Sana', 'Дата')}</th>
                  <th>{tr('Hamshira', 'Медсестра')}</th>
                  <th>{tr('Vaqti', 'Время')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                  <th>{tr('Izoh', 'Комментарий')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shifts.map((s) => (
                  <tr key={s.id} className={cx(isStaleShift(s, now) && 'bg-rose-50/50')}>
                    <td className="font-semibold whitespace-nowrap text-brand-800 tabular-nums">{fmtDate(s.openedAt)}</td>
                    <td className="font-semibold whitespace-nowrap text-brand-950">{shortName(name(s.nurseId))}</td>
                    <td className="text-[13px] whitespace-nowrap text-slate-600">
                      <ShiftRange shift={s} />
                    </td>
                    <td className="whitespace-nowrap">
                      <ShiftStatus shift={s} now={now} />
                    </td>
                    <td className="max-w-[280px] text-[13px] text-slate-600">{s.note || <span className="text-slate-300">—</span>}</td>
                    <td className="text-right">{!s.closedAt && <CloseShiftButton shift={s} size="xs" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
