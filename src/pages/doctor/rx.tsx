import { Ban, Clock, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { stopPrescription } from '@/data/actions'
import { rxEndDate } from '@/domain/clinic'
import { fmtDate } from '@/domain/format'
import { routeLabel, routeShort } from '@/domain/labels'
import type { ID, Prescription } from '@/domain/types'
import { useTr, type Tr } from '@/i18n'
import { runAction, useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { routeIcon } from '@/pages/nurse/taskUi'

/** "kuniga 2 marta (08:00, 20:00)" */
export function rxTimesText(tr: Tr, rx: Pick<Prescription, 'times'>): string {
  return tr(`kuniga ${rx.times.length} marta (${rx.times.join(', ')})`, `${rx.times.length} р/день (${rx.times.join(', ')})`)
}

/** Retsept satri: "Seftriakson 1 g — m/o, kuniga 2 marta (08:00, 20:00), 7 kun" */
export function rxLine(tr: Tr, rx: Prescription): string {
  const dose = rx.dose ? ` ${rx.dose}` : ''
  return `${rx.drug}${dose} — ${routeLabel(tr, rx.route).toLowerCase()}, ${rxTimesText(tr, rx)}, ${tr(`${rx.days} kun`, `${rx.days} дн.`)}`
}

/**
 * Tasdiqlab, tayinlovni to'xtatish. [run] — sahifaning `useBusy` funksiyasi (tugmada spinner uchun), berilmasa —
 * `runAction`. Xato bo'lsa — server matni bilan oyna.
 */
export async function confirmStopRx(tr: Tr, rx: Prescription, run: typeof runAction = runAction): Promise<void> {
  const ok = await confirmDialog(
    tr("Tayinlovni to'xtatasizmi?", 'Отменить назначение?'),
    tr(`${rx.drug} — qolgan vazifalar hamshiralarda ko'rinmaydi`, `${rx.drug} — оставшиеся задачи исчезнут у медсестёр`),
    tr("To'xtatish", 'Отменить'),
    true,
  )
  if (!ok) return
  await run(async () => {
    await stopPrescription(rx.id)
    toast(tr("Tayinlov to'xtatildi", 'Назначение отменено'))
  })
}

/** Ambulator retsept ro'yxati. [onEdit] — tahrirlash oynasini ochadi (sahifada). */
export function RxTable({ list, canEdit, onEdit }: { list: Prescription[]; canEdit: boolean; onEdit: (rx: Prescription) => void }) {
  const tr = useTr()
  const [busy, run] = useBusy()
  // qaysi qatorda "To'xtatish" bosilgan — spinner o'sha tugmada (faqat so'rov davomida)
  const [stoppingId, setStoppingId] = useState<ID>()
  const stop = (rx: Prescription) => {
    setStoppingId(rx.id)
    void confirmStopRx(tr, rx, run)
  }
  if (!list.length) return <div className="py-6 text-center text-sm text-slate-400">{tr('Dori yozilmagan', 'Препараты не назначены')}</div>
  return (
    <ul className="divide-y divide-slate-100">
      {list.map((rx, i) => {
        const Icon = routeIcon(rx.route)
        const stopped = rx.status === 'stopped'
        return (
          <li key={rx.id} className="flex items-start gap-3 py-2.5">
            <div className={stopped ? 'grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400' : 'grid size-9 shrink-0 place-items-center rounded-xl bg-sky-soft text-brand-600'}>
              <Icon size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className={stopped ? 'font-semibold text-slate-400 line-through' : 'font-semibold text-brand-950'}>
                {i + 1}. {rx.drug} <span className="font-normal text-slate-500">{rx.dose}</span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>{routeShort(tr, rx.route)}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={12} /> {rx.times.join(' · ')}
                </span>
                <span className="tabular-nums">
                  {fmtDate(rx.startDate)} – {fmtDate(rxEndDate(rx))} ({tr(`${rx.days} kun`, `${rx.days} дн.`)})
                </span>
                {stopped && <Badge tone="red">{tr("to'xtatilgan", 'отменено')} {rx.stoppedAt ? fmtDate(rx.stoppedAt) : ''}</Badge>}
              </div>
              {rx.note && <div className="mt-0.5 text-xs text-slate-400 italic">{rx.note}</div>}
            </div>
            {canEdit && !stopped && (
              <div className="flex shrink-0 flex-col items-stretch sm:flex-row lg:flex-col xl:flex-row">
                <Button size="xs" variant="ghost" icon={Pencil} disabled={busy} onClick={() => onEdit(rx)}>
                  {tr('Tahrirlash', 'Изменить')}
                </Button>
                <Button size="xs" variant="ghost" icon={Ban} loading={busy && stoppingId === rx.id} disabled={busy} onClick={() => stop(rx)}>
                  {tr("To'xtatish", 'Отменить')}
                </Button>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
