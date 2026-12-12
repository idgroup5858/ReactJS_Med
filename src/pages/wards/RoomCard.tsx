import { Accessibility, AlertTriangle, BedDouble, BedSingle, Siren, Stethoscope, Sun, Users } from 'lucide-react'
import { Link } from 'react-router'
import { cx } from '@/components/ui/cx'
import { Avatar } from '@/components/ui/misc'
import type { BedInfo } from '@/domain/clinic'
import { stayDays } from '@/domain/clinic'
import { fmtMoney, patientName, patientShort, shortName } from '@/domain/format'
import type { Room, RoomType, Staff } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'

export interface StayTaskSummary {
  total: number
  marked: number
  overdue: number
}

/** Palata kartasi: sarlavha (raqam, turi, narx), bandlik chizig'i va o'rinlar. */
export function RoomCard({
  room,
  type,
  beds,
  staff,
  taskByStay,
  meId,
}: {
  room: Room
  type: RoomType | undefined
  beds: BedInfo[]
  staff: Staff[]
  taskByStay: Map<string, StayTaskSummary>
  meId: string
}) {
  const tr = useTr()
  const loc = useLoc()
  const occupied = beds.filter((b) => b.stay).length
  const dayCare = !!type?.dayCare
  const pct = room.capacity ? (occupied / room.capacity) * 100 : 0
  const full = occupied >= room.capacity

  return (
    <div className={cx('card flex flex-col overflow-hidden', dayCare && 'ring-2 ring-aqua-300/70', room.capacity > 2 && 'sm:col-span-2')}>
      <div className={cx('flex items-start gap-3 px-4 pt-4 pb-3', dayCare ? 'bg-aqua-50/70' : 'bg-sky-soft/60')}>
        <div
          className={cx(
            'grid size-12 shrink-0 place-items-center rounded-2xl text-[17px] font-bold',
            dayCare ? 'bg-aqua-100 text-aqua-700' : 'bg-brand-100 text-brand-700',
          )}
        >
          {room.number}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[13.5px] leading-tight font-semibold text-brand-950">
            {dayCare && <Sun size={14} className="shrink-0 text-aqua-600" />}
            <span className="line-clamp-2">{loc(type?.name) || '—'}</span>
          </div>
          <div className="mt-1 text-[12px] text-slate-500 tabular-nums">
            {type ? (
              <>
                {fmtMoney(type.pricePerDay)} {tr("so'm/kun", 'сум/день')}
                {type.priceWithCompanion ? (
                  <span className="text-slate-400">
                    {' '}
                    · <Users size={11} className="inline -translate-y-px" /> {fmtMoney(type.priceWithCompanion)}
                  </span>
                ) : null}
              </>
            ) : (
              '—'
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className={cx('text-[15px] font-bold tabular-nums', full ? 'text-brand-800' : 'text-brand-600')}>
            {occupied}/{room.capacity}
          </div>
          <div className="text-[11px] text-slate-400">{tr('band', 'занято')}</div>
        </div>
      </div>
      <div className="h-1.5 bg-brand-100">
        <div className={cx('h-full transition-all', dayCare ? 'bg-sky-ramp' : 'bg-brand-gradient')} style={{ width: `${pct}%` }} />
      </div>

      <div className={cx('grid flex-1 content-start gap-2 p-3', room.capacity > 2 && 'sm:grid-cols-2 xl:grid-cols-3')}>
        {beds.map((b) => {
          if (!b.stay) {
            return (
              <div
                key={b.bed}
                className="flex min-h-[64px] items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 px-3 py-2 text-[13px] text-slate-400"
              >
                {room.capacity > 1 ? <BedDouble size={18} /> : <BedSingle size={18} />}
                <span className="font-semibold">{tr(`${b.bed}-o'rin`, `Койка ${b.bed}`)}</span>
                <span>· {tr("Bo'sh o'rin", 'Свободно')}</span>
              </div>
            )
          }
          const stay = b.stay
          const doctor = staff.find((s) => s.id === stay.doctorId)
          const tasks = taskByStay.get(stay.id)
          const mine = stay.doctorId === meId
          const days = stayDays(stay)
          return (
            <Link
              key={b.bed}
              to={`/stays/${stay.id}`}
              title={patientName(b.patient)}
              className={cx(
                'group flex min-h-[64px] items-center gap-2.5 rounded-xl bg-white px-3 py-2 ring-1 transition hover:shadow-card',
                mine ? 'ring-brand-400' : 'ring-slate-200 hover:ring-brand-300',
              )}
            >
              <Avatar name={patientName(b.patient)} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13.5px] font-semibold text-brand-950 group-hover:text-brand-600">{patientShort(b.patient)}</span>
                  {stay.emergency && <Siren size={13} className="shrink-0 text-rose-500" />}
                  {stay.withCompanion && <Users size={13} className="shrink-0 text-brand-500" />}
                  {stay.transport !== 'walking' && <Accessibility size={13} className="shrink-0 text-amber-600" />}
                </div>
                <div className="flex items-center gap-1 truncate text-[11.5px] text-slate-500">
                  <span className="font-semibold text-brand-700">{tr(`${b.bed}-o'rin`, `к. ${b.bed}`)}</span>
                  <span>· {tr(`${days}-kun`, `${days}-й день`)}</span>
                  <Stethoscope size={11} className="ml-0.5 shrink-0" />
                  <span className="truncate">{shortName(doctor?.fullName)}</span>
                </div>
                {tasks && tasks.total > 0 && (
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-brand-100">
                      <div className="h-full rounded-full bg-sky-ramp" style={{ width: `${(tasks.marked / tasks.total) * 100}%` }} />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      {tasks.marked}/{tasks.total}
                    </span>
                    {tasks.overdue > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-600">
                        <AlertTriangle size={11} />
                        {tasks.overdue}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </Link>
          )
        })}
      </div>
      {room.note && <div className="border-t border-slate-100 px-4 py-2 text-[11.5px] text-slate-400">{room.note}</div>}
    </div>
  )
}
