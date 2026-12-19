import { AlertTriangle, CircleDot, LogOut, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button, type ButtonSize } from '@/components/ui/Button'
import { closeShiftFor } from '@/data/actions'
import { useDb } from '@/data/db'
import { dateOf } from '@/domain/dates'
import { fmtDate, fmtTime, shortName } from '@/domain/format'
import { isStaleShift, shiftMinutes } from '@/domain/nurseControl'
import type { NurseShift } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { promptText, toast } from '@/lib/swal'
import { durationText } from '../nurse/taskUi'

/** "07:55 – 20:05" (boshqa kunga o'tgan bo'lsa — sanasi bilan), ochiq bo'lsa "07:55 – hozir". */
export function ShiftRange({ shift }: { shift: NurseShift }) {
  const tr = useTr()
  const sameDay = shift.closedAt && dateOf(shift.closedAt) === dateOf(shift.openedAt)
  return (
    <span className="tabular-nums">
      {fmtTime(shift.openedAt)} –{' '}
      {shift.closedAt ? (sameDay ? fmtTime(shift.closedAt) : `${fmtDate(shift.closedAt).slice(0, 5)} ${fmtTime(shift.closedAt)}`) : tr('hozir', 'сейчас')}
    </span>
  )
}

/** Smena holati: ochiq / yopilmay qolgan (uzoq ochiq) / katta hamshira yopgan. */
export function ShiftStatus({ shift, now }: { shift: NurseShift; now: Date }) {
  const tr = useTr()
  const db = useDb()
  if (isStaleShift(shift, now))
    return (
      <Badge tone="red" icon={AlertTriangle}>
        {tr(`Yopilmay qolgan · ${durationText(tr, shiftMinutes(shift, now))}`, `Не закрыта · ${durationText(tr, shiftMinutes(shift, now))}`)}
      </Badge>
    )
  if (!shift.closedAt)
    return (
      <Badge tone="aqua" icon={CircleDot}>
        {tr(`Smenada · ${durationText(tr, shiftMinutes(shift, now))}`, `На смене · ${durationText(tr, shiftMinutes(shift, now))}`)}
      </Badge>
    )
  if (shift.closedBy) {
    const by = db.staff.find((s) => s.id === shift.closedBy)
    return (
      <Badge tone="violet" icon={ShieldCheck}>
        {tr(`Yopdi: ${shortName(by?.fullName)}`, `Закрыл(а): ${shortName(by?.fullName)}`)}
      </Badge>
    )
  }
  return <Badge tone="gray">{durationText(tr, shiftMinutes(shift, now))}</Badge>
}

/** Hamshira yopishni unutgan smenani yopish (izoh ixtiyoriy). */
export function CloseShiftButton({ shift, size = 'sm' }: { shift: NurseShift; size?: ButtonSize }) {
  const tr = useTr()
  const db = useDb()
  const [busy, run] = useBusy()
  const nurse = db.staff.find((s) => s.id === shift.nurseId)
  const close = async () => {
    const note = await promptText(
      tr(`${shortName(nurse?.fullName)} — smenani yopish`, `${shortName(nurse?.fullName)} — закрыть смену`),
      tr('Izoh (ixtiyoriy): masalan, yopishni unutgan', 'Комментарий (необязательно): например, забыла закрыть'),
    )
    if (note === null) return
    await run(async () => {
      await closeShiftFor(shift.id, note.trim() || undefined)
      toast(tr('Smena yopildi', 'Смена закрыта'))
    })
  }
  return (
    <Button size={size} variant="secondary" icon={LogOut} loading={busy} onClick={() => void close()}>
      {tr('Smenani yopish', 'Закрыть смену')}
    </Button>
  )
}
