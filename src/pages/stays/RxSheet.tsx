import { Ban, Check, ChevronLeft, ChevronRight, Clock, Minus, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNow } from '@/app/useNow'
import { PrescriptionForm } from '@/components/domain/PrescriptionForm'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { useDb } from '@/data/db'
import { rxBeforeCreated, rxDates, rxEndDate, taskKey } from '@/domain/clinic'
import { addDays, atTime, dateOf, diffDays, todayISO } from '@/domain/dates'
import { fmtDate, fmtTime, fmtWeekdayShort, shortName } from '@/domain/format'
import { routeShort, taskStatusLabel } from '@/domain/labels'
import type { ISODate, Prescription, Stay, TaskMark } from '@/domain/types'
import { useLang, useTr } from '@/i18n'
import { confirmStopRx } from '@/pages/doctor/rx'
import { routeIcon } from '@/pages/nurse/taskUi'

const WINDOW = 7

type ChipState = 'done' | 'refused' | 'skipped' | 'overdue' | 'pending'

const CHIP: Record<ChipState, string> = {
  done: 'bg-brand-500 text-white',
  refused: 'bg-rose-100 text-rose-700 ring-1 ring-rose-200',
  skipped: 'bg-amber-100 text-amber-700 ring-1 ring-amber-200',
  overdue: 'bg-white text-rose-600 ring-1 ring-rose-300',
  pending: 'bg-slate-100 text-slate-500',
}

function chipState(mark: TaskMark | undefined, due: Date, now: Date): ChipState {
  if (mark) return mark.status
  return due.getTime() + 30 * 60_000 < now.getTime() ? 'overdue' : 'pending'
}

/**
 * Rx tayinlovining [date] kunidagi ko'rinadigan vaqtlari (to'xtatilgan / chiqarilgan vaqtdan keyingilari va tayinlov
 * yozilishidan oldingilari yo'q — `tasksForDate` bilan bir xil qoida).
 */
function timesOn(rx: Prescription, stay: Stay, date: ISODate, marks: Map<string, TaskMark>): string[] {
  if (!rxDates(rx).includes(date)) return []
  return rx.times.filter((t) => {
    const due = atTime(date, t)
    if (rx.status === 'stopped' && rx.stoppedAt && due > new Date(rx.stoppedAt)) return false
    if (stay.dischargedAt && due > new Date(stay.dischargedAt)) return false
    if (!marks.has(taskKey(rx.id, date, t)) && rxBeforeCreated(rx, due)) return false
    return true
  })
}

/** Tayinlovlar varaqasi: dori × kun jadvali, har bir vaqt — hamshira belgisi holati. */
export function RxSheet({ stay, canEdit }: { stay: Stay; canEdit: boolean }) {
  const tr = useTr()
  const lang = useLang()
  const db = useDb()
  const now = useNow(30_000)
  const today = todayISO()
  const [open, setOpen] = useState(false)

  const list = db.prescriptions
    .filter((r) => r.stayId === stay.id)
    .sort((a, b) => (a.status === b.status ? a.createdAt.localeCompare(b.createdAt) : a.status === 'active' ? -1 : 1))
  const marks = useMemo(() => new Map(db.taskMarks.map((m) => [m.id, m])), [db.taskMarks])

  const first = dateOf(stay.admittedAt)
  const last = useMemo(() => {
    const ends = list.map(rxEndDate)
    const stop = stay.dischargedAt ? dateOf(stay.dischargedAt) : undefined
    const max = [today, ...ends].reduce((m, d) => (d > m ? d : m), first)
    return stop && stop < max ? stop : max
  }, [list, stay.dischargedAt, today, first])

  const maxStart = addDays(last, -(WINDOW - 1)) < first ? first : addDays(last, -(WINDOW - 1))
  const initial = (() => {
    const s = addDays(stay.dischargedAt ? dateOf(stay.dischargedAt) : today, -3)
    if (s < first) return first
    return s > maxStart ? maxStart : s
  })()
  const [start, setStart] = useState<ISODate>(initial)
  const dates = Array.from({ length: WINDOW }, (_, i) => addDays(start, i))
  const canPrev = start > first
  const canNext = start < maxStart

  const weekday = (d: ISODate) => fmtWeekdayShort(d, lang)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" icon={ChevronLeft} disabled={!canPrev} onClick={() => setStart(addDays(start, -WINDOW) < first ? first : addDays(start, -WINDOW))} aria-label={tr('Oldingi', 'Назад')}>
          <span className="hidden sm:inline">{tr('Oldingi', 'Назад')}</span>
        </Button>
        <span className="text-[13px] font-medium text-slate-600 tabular-nums sm:text-sm">
          {fmtDate(dates[0])} – {fmtDate(dates[WINDOW - 1])}
        </span>
        <Button size="sm" variant="ghost" iconRight={ChevronRight} disabled={!canNext} onClick={() => setStart(addDays(start, WINDOW) > maxStart ? maxStart : addDays(start, WINDOW))} aria-label={tr('Keyingi', 'Вперёд')}>
          <span className="hidden sm:inline">{tr('Keyingi', 'Вперёд')}</span>
        </Button>
        <div className="ml-2 hidden flex-wrap items-center gap-2 text-[11px] text-slate-500 md:flex">
          {(['done', 'refused', 'skipped', 'overdue', 'pending'] as ChipState[]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1">
              <span className={cx('inline-block size-3 rounded', CHIP[s])} />
              {s === 'overdue' ? tr('kechikkan', 'просрочено') : s === 'pending' ? tr('kutilmoqda', 'ожидает') : taskStatusLabel(tr, s)}
            </span>
          ))}
        </div>
        <div className="flex-1" />
        {canEdit && (
          <Button size="sm" variant="primary" icon={Plus} onClick={() => setOpen(true)}>
            {tr("Tayinlov qo'shish", 'Добавить назначение')}
          </Button>
        )}
      </div>

      {!list.length ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">{tr("Hali tayinlov yo'q", 'Назначений пока нет')}</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead>
              <tr className="bg-sky-soft/70 text-xs text-slate-500">
                <th className="sticky left-0 z-[1] w-40 bg-sky-soft sm:w-64 px-3 py-2 text-left font-semibold">{tr('Dori / usul', 'Препарат / путь')}</th>
                {dates.map((d) => (
                  <th key={d} className={cx('px-1.5 py-2 text-center font-semibold', d === today && 'bg-brand-500/10 text-brand-700')}>
                    <div className="tabular-nums">{fmtDate(d).slice(0, 5)}</div>
                    <div className="text-[10px] font-normal capitalize">{d === today ? tr('bugun', 'сегодня') : weekday(d)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((rx) => {
                const Icon = routeIcon(rx.route)
                const stopped = rx.status === 'stopped'
                return (
                  <tr key={rx.id} className="border-t border-slate-100 align-top">
                    <td className="sticky left-0 z-[1] bg-white px-3 py-2">
                      <div className="flex items-start gap-2">
                        <Icon size={15} className={cx('mt-0.5 shrink-0', stopped ? 'text-slate-300' : 'text-brand-500')} />
                        <div className="min-w-0 flex-1">
                          <div className={cx('font-semibold', stopped ? 'text-slate-400 line-through' : 'text-brand-950')}>
                            {rx.drug} <span className="font-normal text-slate-500">{rx.dose}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {routeShort(tr, rx.route)} · {rx.times.length}×/{tr('kun', 'день')} · {fmtDate(rx.startDate).slice(0, 5)}–{fmtDate(rxEndDate(rx)).slice(0, 5)}
                          </div>
                          {rx.note && <div className="truncate text-[11px] text-slate-400 italic">{rx.note}</div>}
                          {stopped && <Badge tone="red">{tr("to'xtatildi", 'отменено')} {rx.stoppedAt ? fmtDate(rx.stoppedAt).slice(0, 5) : ''}</Badge>}
                        </div>
                        {canEdit && !stopped && (
                          <button type="button" title={tr("To'xtatish", 'Отменить')} onClick={() => confirmStopRx(tr, rx)} className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                            <Ban size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                    {dates.map((d) => {
                      const times = d < first ? [] : timesOn(rx, stay, d, marks)
                      return (
                        <td key={d} className={cx('px-1 py-2 text-center', d === today && 'bg-brand-500/5')}>
                          {!times.length ? (
                            <Minus size={12} className="mx-auto text-slate-200" />
                          ) : (
                            <div className="flex flex-col items-center gap-1">
                              {times.map((t) => {
                                const mark = marks.get(taskKey(rx.id, d, t))
                                const st = chipState(mark, atTime(d, t), now)
                                const nurse = mark ? db.staff.find((s) => s.id === mark.nurseId) : undefined
                                const tip = mark
                                  ? `${t} — ${taskStatusLabel(tr, mark.status)} · ${fmtTime(mark.at)} · ${shortName(nurse?.fullName)}${mark.note ? ` · ${mark.note}` : ''}`
                                  : `${t} — ${st === 'overdue' ? tr('bajarilmagan (kechikkan)', 'не выполнено (просрочено)') : tr('kutilmoqda', 'ожидает')}`
                                return (
                                  <span key={t} title={tip} className={cx('inline-flex h-6 min-w-[58px] items-center justify-center gap-0.5 rounded-md px-1.5 text-[11px] font-semibold tabular-nums', CHIP[st])}>
                                    {st === 'done' ? <Check size={11} /> : st === 'refused' ? <X size={11} /> : st === 'overdue' ? <Clock size={11} /> : null}
                                    {t}
                                  </span>
                                )
                              })}
                            </div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="text-[11px] text-slate-400">
        {tr(
          `Statsionarda ${diffDays(first, stay.dischargedAt ? dateOf(stay.dischargedAt) : today) + 1}-kun. Chipga sichqoncha olib boring — kim va qachon belgilagani ko'rinadi.`,
          `${diffDays(first, stay.dischargedAt ? dateOf(stay.dischargedAt) : today) + 1}-й день в стационаре. Наведите на отметку — видно кто и когда.`,
        )}
      </div>

      <PrescriptionForm open={open} onClose={() => setOpen(false)} patientId={stay.patientId} stayId={stay.id} />
    </div>
  )
}
