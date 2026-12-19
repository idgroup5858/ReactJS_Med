import { AlertTriangle, Ban, CheckCircle2, ClipboardList, ListChecks, NotebookPen, PencilLine, Trash2, UserRoundCheck, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useNow } from '@/app/useNow'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { removeTaskMark } from '@/data/actions'
import { useDb } from '@/data/db'
import { taskStats, tasksForDate, type NurseTask } from '@/domain/clinic'
import { addDays, toISODate } from '@/domain/dates'
import { fmtDate, fmtTime, patientName, shortName } from '@/domain/format'
import { taskStatusLabel } from '@/domain/labels'
import { isStaleShift, nurseDayRows, openShifts } from '@/domain/nurseControl'
import type { TaskMark, TaskStatus } from '@/domain/types'
import { useTr } from '@/i18n'
import { runAction } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { durationText, locationText } from '../nurse/taskUi'
import { FixMarkModal } from './FixMarkModal'
import { CloseShiftButton, ShiftRange, ShiftStatus } from './shiftUi'

const STATUS_TONE: Record<TaskStatus, BadgeTone> = { done: 'aqua', refused: 'amber', skipped: 'gray' }

type Marked = NurseTask & { mark: TaskMark }

/** Kun bo'yicha nazorat: kim smenada, hamshiralar bo'yicha belgilar, kechikkan vazifalar va belgilar jurnali. */
export function DayView() {
  const tr = useTr()
  const db = useDb()
  const now = useNow(30_000)
  const today = toISODate(now)
  const [picked, setPicked] = useState(today)
  const date = picked > today ? today : picked
  const [nurseId, setNurseId] = useState('')
  const [fixing, setFixing] = useState<Marked>()

  const tasks = useMemo(() => tasksForDate(db, date, now), [db, date, now])
  const stats = taskStats(tasks)
  const rows = useMemo(() => nurseDayRows(db, date, tasks), [db, date, tasks])
  const open = openShifts(db)
  const stale = open.filter((s) => isStaleShift(s, now)).length
  const overdue = tasks.filter((t) => t.overdue)
  const marked = useMemo(
    () =>
      tasks
        .filter((t): t is Marked => !!t.mark && (!nurseId || t.mark.nurseId === nurseId))
        .sort((a, b) => b.mark.at.localeCompare(a.mark.at)),
    [tasks, nurseId],
  )
  const staffName = (id?: string) => shortName(db.staff.find((s) => s.id === id)?.fullName)

  const remove = async (t: Marked) => {
    const ok = await confirmDialog(
      tr("Belgini o'chirasizmi?", 'Удалить отметку?'),
      `${patientName(t.patient)} · ${t.rx.drug} · ${t.time} — ${taskStatusLabel(tr, t.mark.status)} (${staffName(t.mark.nurseId)}). ${tr('Vazifa yana belgilanmagan bo‘ladi.', 'Задача снова станет неотмеченной.')}`,
      tr("O'chirish", 'Удалить'),
      true,
    )
    if (!ok) return
    if (await runAction(() => removeTaskMark(t.key))) toast(tr("Belgi o'chirildi", 'Отметка удалена'), 'info')
  }

  const dayTabs = [
    { id: addDays(today, -1), label: `${tr('Kecha', 'Вчера')} · ${fmtDate(addDays(today, -1)).slice(0, 5)}` },
    { id: today, label: `${tr('Bugun', 'Сегодня')} · ${fmtDate(today).slice(0, 5)}` },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs items={dayTabs} value={dayTabs.some((d) => d.id === date) ? date : ''} onChange={setPicked} />
        <input type="date" className="input w-auto" value={date} max={today} onChange={(e) => e.target.value && setPicked(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile
          label={tr('Hozir smenada', 'Сейчас на смене')}
          value={open.length}
          hint={stale ? tr(`${stale} ta yopilmagan`, `${stale} не закрыто`) : undefined}
          icon={UserRoundCheck}
          accent={stale ? 'red' : 'aqua'}
        />
        <StatTile label={tr('Jami vazifa', 'Всего задач')} value={stats.total} icon={ListChecks} accent="brand" />
        <StatTile
          label={tr('Bajarildi', 'Выполнено')}
          value={stats.done}
          hint={stats.total ? `${Math.round((stats.done / stats.total) * 100)}%` : undefined}
          icon={CheckCircle2}
          accent="aqua"
        />
        <StatTile label={tr('Kechikkan', 'Просрочено')} value={stats.overdue} icon={AlertTriangle} accent="red" />
        <StatTile
          label={tr("Rad / o'tkazildi", 'Отказ / пропуск')}
          value={stats.refused + stats.skipped}
          hint={stats.pending - stats.overdue > 0 ? tr(`${stats.pending - stats.overdue} kutilmoqda`, `${stats.pending - stats.overdue} ожидают`) : undefined}
          icon={Ban}
          accent="amber"
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card>
          <CardHeader icon={UserRoundCheck} title={tr('Hozir smenada', 'Сейчас на смене')} subtitle={tr('Yopishni unutgan smenani shu yerdan yoping', 'Забытую смену можно закрыть здесь')} band />
          {open.length === 0 ? (
            <EmptyState icon={Users} title={tr('Hozir hech kim smenada emas', 'Сейчас никого нет на смене')} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {open.map((s) => (
                <li key={s.id} className={cx('flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5', isStaleShift(s, now) && 'bg-rose-50/50')}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-brand-950">{db.staff.find((x) => x.id === s.nurseId)?.fullName ?? '—'}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-slate-500">
                      <span>
                        {fmtDate(s.openedAt).slice(0, 5)} {fmtTime(s.openedAt)} {tr('dan', 'с')}
                      </span>
                      <ShiftStatus shift={s} now={now} />
                    </div>
                  </div>
                  <CloseShiftButton shift={s} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon={Users} title={tr("Hamshiralar bo'yicha", 'По медсёстрам')} subtitle={`${fmtDate(date)} · ${tr('smena va qo‘yilgan belgilar', 'смены и поставленные отметки')}`} band />
          {rows.length === 0 ? (
            <EmptyState icon={Users} title={tr("Hamshiralar yo'q", 'Медсёстер нет')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Hamshira', 'Медсестра')}</th>
                    <th>{tr('Smena', 'Смена')}</th>
                    <th className="text-right">{tr('Bajardi', 'Выполнила')}</th>
                    <th className="text-right">{tr('Rad', 'Отказ')}</th>
                    <th className="text-right">{tr("O'tkazdi", 'Пропуск')}</th>
                    <th className="text-right">{tr('Tuzatilgan', 'Исправлено')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.nurse.id} className={cx(!r.nurse.active && 'opacity-60')}>
                      <td className="font-semibold whitespace-nowrap text-brand-950">
                        {shortName(r.nurse.fullName)}
                        {r.open && <span className="ml-1.5 inline-block size-2 rounded-full bg-aqua-500" title={tr('Smenada', 'На смене')} />}
                      </td>
                      <td className="text-[13px] whitespace-nowrap text-slate-600">
                        {r.shifts.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          r.shifts.map((s) => (
                            <div key={s.id}>
                              <ShiftRange shift={s} />
                            </div>
                          ))
                        )}
                      </td>
                      <td className="text-right font-semibold text-aqua-700 tabular-nums">{r.marks.done || '—'}</td>
                      <td className="text-right text-amber-700 tabular-nums">{r.marks.refused || '—'}</td>
                      <td className="text-right text-slate-600 tabular-nums">{r.marks.skipped || '—'}</td>
                      <td className="text-right text-violet-700 tabular-nums">{r.edited || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          icon={AlertTriangle}
          title={tr('Kechikkan vazifalar', 'Просроченные задачи')}
          subtitle={tr("Vaqti o'tgan, hali hech kim belgilamagan", 'Время прошло, никто не отметил')}
          actions={overdue.length > 0 ? <Badge tone="red">{overdue.length}</Badge> : undefined}
        />
        {overdue.length === 0 ? (
          <EmptyState icon={CheckCircle2} title={tr("Kechikkan vazifa yo'q", 'Просроченных задач нет')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Vaqt', 'Время')}</th>
                  <th>{tr('Bemor', 'Пациент')}</th>
                  <th>{tr('Joyi', 'Место')}</th>
                  <th>{tr('Tayinlov', 'Назначение')}</th>
                  <th>{tr('Kechikish', 'Опоздание')}</th>
                </tr>
              </thead>
              <tbody>
                {overdue.map((t) => (
                  <tr key={t.key}>
                    <td className="font-bold whitespace-nowrap text-rose-600 tabular-nums">{t.time}</td>
                    <td className="whitespace-nowrap">
                      <Link to={`/stays/${t.stay.id}`} className="font-semibold text-brand-950 hover:text-brand-600">
                        {patientName(t.patient)}
                      </Link>
                    </td>
                    <td className="text-[13px] whitespace-nowrap text-slate-600">{locationText(tr, t.floorNumber, t.room?.number, t.bed)}</td>
                    <td>
                      <span className="font-medium text-slate-800">{t.rx.drug}</span> <span className="text-[13px] text-slate-500">{t.rx.dose}</span>
                    </td>
                    <td className="whitespace-nowrap">
                      <Badge tone="red">{durationText(tr, (now.getTime() - t.due.getTime()) / 60_000)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          icon={NotebookPen}
          title={tr('Belgilar jurnali', 'Журнал отметок')}
          subtitle={`${fmtDate(date)} · ${tr('noto‘g‘ri belgini tuzating yoki o‘chiring', 'исправьте или удалите неверную отметку')}`}
          actions={
            <select className="input h-9 w-40 text-[13px] sm:w-48" value={nurseId} onChange={(e) => setNurseId(e.target.value)}>
              <option value="">{tr('Barcha hamshiralar', 'Все медсёстры')}</option>
              {rows.map((r) => (
                <option key={r.nurse.id} value={r.nurse.id}>
                  {shortName(r.nurse.fullName)}
                </option>
              ))}
            </select>
          }
        />
        {marked.length === 0 ? (
          <EmptyState icon={ClipboardList} title={tr("Bu kunda belgi yo'q", 'В этот день отметок нет')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Vaqt', 'Время')}</th>
                  <th>{tr('Bemor', 'Пациент')}</th>
                  <th>{tr('Tayinlov', 'Назначение')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                  <th>{tr('Kim · qachon', 'Кто · когда')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {marked.map((t) => (
                  <tr key={t.key}>
                    <td className="font-semibold whitespace-nowrap text-brand-800 tabular-nums">{t.time}</td>
                    <td className="whitespace-nowrap">
                      <Link to={`/stays/${t.stay.id}`} className="font-semibold text-brand-950 hover:text-brand-600">
                        {patientName(t.patient)}
                      </Link>
                      <div className="text-[12px] text-slate-500">{locationText(tr, t.floorNumber, t.room?.number, t.bed)}</div>
                    </td>
                    <td>
                      <span className="font-medium text-slate-800">{t.rx.drug}</span> <span className="text-[13px] text-slate-500">{t.rx.dose}</span>
                    </td>
                    <td className="max-w-[260px]">
                      <Badge tone={STATUS_TONE[t.mark.status]}>{taskStatusLabel(tr, t.mark.status)}</Badge>
                      {t.mark.note && <div className="mt-0.5 text-[12px] text-slate-500">{t.mark.note}</div>}
                      {t.mark.editedBy && (
                        <div className="mt-1 text-[12px] text-violet-700">
                          <PencilLine size={12} className="mr-1 inline" />
                          {staffName(t.mark.editedBy)} · {fmtTime(t.mark.editedAt)}: {t.mark.editNote}
                        </div>
                      )}
                    </td>
                    <td className="text-[13px] whitespace-nowrap text-slate-600">
                      {staffName(t.mark.nurseId)} · <span className="tabular-nums">{fmtTime(t.mark.at)}</span>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <Button size="xs" variant="soft" icon={PencilLine} onClick={() => setFixing(t)}>
                        {tr('Tuzatish', 'Исправить')}
                      </Button>{' '}
                      <Button size="xs" variant="ghost" icon={Trash2} aria-label={tr("O'chirish", 'Удалить')} title={tr("O'chirish", 'Удалить')} onClick={() => void remove(t)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {fixing && <FixMarkModal task={fixing} mark={fixing.mark} onClose={() => setFixing(undefined)} />}
    </div>
  )
}
