import { AlertTriangle, Ban, CheckCircle2, ChevronDown, Clock, MinusCircle, Undo2, UserRound } from 'lucide-react'
import { createElement, useState } from 'react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { markTask, unmarkTask } from '@/data/actions'
import type { NurseTask } from '@/domain/clinic'
import { fmtTime, patientName, shortName } from '@/domain/format'
import { routeDoneLabel, routeShort, taskStatusLabel } from '@/domain/labels'
import type { Staff, TaskStatus } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { promptText, toast } from '@/lib/swal'
import { durationText, locationText, routeIcon } from './taskUi'

const STATUS_STYLE: Record<TaskStatus, { border: string; line: string; icon: typeof CheckCircle2 }> = {
  done: { border: 'border-l-aqua-500', line: 'bg-aqua-50 text-aqua-700 ring-aqua-200', icon: CheckCircle2 },
  refused: { border: 'border-l-amber-400', line: 'bg-amber-50 text-amber-700 ring-amber-200', icon: Ban },
  skipped: { border: 'border-l-slate-300', line: 'bg-slate-100 text-slate-600 ring-slate-200', icon: MinusCircle },
}

/**
 * Bitta vazifa (dori / ukol / kapelnitsa). [canMark] — bugun va smena ochiq; aks holda [lockReason] ko'rinadi.
 */
export function TaskCard({
  task,
  me,
  staff,
  canMark,
  lockReason,
  now,
}: {
  task: NurseTask
  me: Staff
  staff: Staff[]
  canMark: boolean
  lockReason?: string
  now: Date
}) {
  const tr = useTr()
  const [menu, setMenu] = useState(false)
  // har bir kartaning o'z busy holati (qatorma-qator ko'rinadi)
  const [busy, run] = useBusy()
  const { rx, mark } = task
  const RouteIcon = routeIcon(rx.route)
  const doctor = staff.find((s) => s.id === rx.doctorId)
  const markedBy = mark ? staff.find((s) => s.id === mark.nurseId) : undefined
  const lateMin = (now.getTime() - task.due.getTime()) / 60_000

  const done = () =>
    run(async () => {
      await markTask({ rxId: rx.id, date: task.date, time: task.time, status: 'done', nurseId: me.id })
      toast(routeDoneLabel(tr, rx.route))
    })
  const other = async (status: TaskStatus) => {
    setMenu(false)
    // avval izoh so'raladi, keyin serverga yuboriladi
    const note = await promptText(
      status === 'refused' ? tr('Bemor rad etdi — izoh', 'Пациент отказался — комментарий') : tr("O'tkazildi — sababi", 'Пропущено — причина'),
      tr('Masalan: vrachga xabar berildi', 'Например: сообщено врачу'),
    )
    if (note === null) return
    await run(async () => {
      await markTask({ rxId: rx.id, date: task.date, time: task.time, status, nurseId: me.id, note: note.trim() || undefined })
      toast(taskStatusLabel(tr, status), 'info')
    })
  }
  const undo = () =>
    run(async () => {
      await unmarkTask(task.key)
    })

  const border = mark ? STATUS_STYLE[mark.status].border : task.overdue ? 'border-l-rose-500' : 'border-l-brand-200'

  return (
    <div className={cx('card relative border-l-4 p-3.5 sm:p-4', border, task.overdue && !mark && 'bg-rose-50/40')}>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {/* chap: kim va nima */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-lg bg-sky-soft px-2 py-0.5 text-[12px] font-semibold text-brand-700">
              {locationText(tr, task.floorNumber, task.room?.number, task.bed)}
            </span>
            {task.overdue && !mark && (
              <Badge tone="red" icon={AlertTriangle}>
                {tr(`Kechikdi ${durationText(tr, lateMin)}`, `Опоздание ${durationText(tr, lateMin)}`)}
              </Badge>
            )}
          </div>
          <Link to={`/stays/${task.stay.id}`} className="mt-1.5 block text-[15px] leading-snug font-semibold break-words text-brand-950 hover:text-brand-600">
            {patientName(task.patient)}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-2 py-1 text-[12px] font-semibold text-brand-700 ring-1 ring-brand-100">
              {createElement(RouteIcon, { size: 14 })}
              {routeShort(tr, rx.route)}
            </span>
            <span className="text-[14px] font-semibold text-slate-800">{rx.drug}</span>
            <span className="text-[13px] text-slate-500">{rx.dose}</span>
          </div>
          {rx.note && <div className="mt-1 text-[12.5px] text-slate-500 italic">{rx.note}</div>}
          <div className="mt-1 inline-flex items-center gap-1 text-[12px] text-slate-400">
            <UserRound size={12} /> {tr('Vrach', 'Врач')}: {shortName(doctor?.fullName)}
          </div>
        </div>

        {/* o'ng: holat va amal */}
        <div className="flex shrink-0 flex-col items-stretch gap-2 md:w-64">
          {mark ? (
            <>
              <div className={cx('flex items-start gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold ring-1', STATUS_STYLE[mark.status].line)}>
                {(() => {
                  const Icon = STATUS_STYLE[mark.status].icon
                  return <Icon size={17} className="mt-0.5 shrink-0" />
                })()}
                <div className="min-w-0">
                  <div>
                    {mark.status === 'done' ? routeDoneLabel(tr, rx.route) : taskStatusLabel(tr, mark.status)} · {fmtTime(mark.at)}
                  </div>
                  <div className="truncate text-[12px] font-medium opacity-80">{shortName(markedBy?.fullName)}</div>
                  {mark.note && <div className="mt-0.5 text-[12px] font-normal opacity-90">{mark.note}</div>}
                </div>
              </div>
              {canMark && mark.nurseId === me.id && (
                <Button size="sm" variant="ghost" icon={Undo2} loading={busy} onClick={undo}>
                  {tr('Bekor qilish', 'Отменить')}
                </Button>
              )}
            </>
          ) : canMark ? (
            <div className="relative flex gap-2">
              <Button variant="primary" size="lg" icon={RouteIcon} className="flex-1" loading={busy} onClick={done}>
                {routeDoneLabel(tr, rx.route)}
              </Button>
              <Button variant="secondary" size="lg" icon={ChevronDown} aria-label={tr('Boshqa', 'Другое')} disabled={busy} onClick={() => setMenu((v) => !v)} />
              {menu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                  <div className="absolute top-full right-0 z-20 mt-1 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop">
                    <button type="button" onClick={() => other('refused')} className="flex w-full cursor-pointer items-center gap-2 px-3 py-3 text-left text-sm text-amber-700 hover:bg-amber-50">
                      <Ban size={16} /> {tr('Bemor rad etdi', 'Пациент отказался')}
                    </button>
                    <button type="button" onClick={() => other('skipped')} className="flex w-full cursor-pointer items-center gap-2 border-t border-slate-100 px-3 py-3 text-left text-sm text-slate-600 hover:bg-slate-50">
                      <MinusCircle size={16} /> {tr("O'tkazildi (sababi bilan)", 'Пропущено (с причиной)')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-500 ring-1 ring-slate-200">
              <Clock size={15} className="shrink-0" />
              {lockReason}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
