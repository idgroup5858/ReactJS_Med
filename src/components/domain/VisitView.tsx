import { Eye, Printer, Stethoscope } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useDxText } from '@/components/domain/diagnosis'
import { ResultActions } from '@/components/domain/ResultView'
import { OrderStatusBadge, VisitStatusBadge } from '@/components/domain/StatusBadge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/Modal'
import { useDb } from '@/data/db'
import { fmtDate, fmtTime, shortName } from '@/domain/format'
import { categoryLabel, diagnosisKindLabel, vitalsText } from '@/domain/labels'
import type { Visit } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { rxLine } from '@/pages/doctor/rx'

/** Ko'rishga arziydigan qabul: boshlangan yoki yakunlangan. */
export function visitViewable(v: Visit): boolean {
  return v.status === 'done' || v.status === 'in_progress'
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[11.5px] font-bold tracking-wide text-brand-700 uppercase">{title}</div>
      <div className="text-[13.5px] leading-relaxed whitespace-pre-line text-slate-800">{children}</div>
    </div>
  )
}

/** Qabul mazmuni: shikoyat, anamnez, ko'rik, tashxis, yo'llanmalar, davolash, tavsiya, qayta ko'rik. */
export function VisitBody({ visit }: { visit: Visit }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const dxText = useDxText()
  const rx = db.prescriptions.filter((r) => r.visitId === visit.id && !r.stayId && r.status === 'active')
  const orders = db.orders.filter((o) => o.visitId === visit.id && o.status !== 'cancelled')
  const vt = vitalsText(tr, visit.vitals)
  const empty = !visit.complaints && !visit.anamnesis && !visit.examination && !vt && !visit.diagnoses.length && !orders.length && !rx.length && !visit.recommendations

  if (empty) return <div className="py-6 text-center text-sm text-slate-500">{tr("Ko'rik ma'lumotlari hali kiritilmagan", 'Данные приёма ещё не внесены')}</div>

  return (
    <div className="space-y-4">
      {visit.complaints && <Section title={tr('Shikoyatlar', 'Жалобы')}>{visit.complaints}</Section>}
      {visit.anamnesis && <Section title={tr('Kasallik anamnezi', 'Анамнез заболевания')}>{visit.anamnesis}</Section>}
      {(visit.examination || vt) && (
        <Section title={tr("Ob'ektiv ko'rik", 'Объективный статус')}>
          {vt && <div className="mb-1 inline-block rounded-md bg-brand-50 px-2 py-0.5 text-[12.5px] font-medium text-brand-800">{vt}</div>}
          {visit.examination && <div>{visit.examination}</div>}
        </Section>
      )}
      {visit.diagnoses.length > 0 && (
        <Section title={tr('Tashxis', 'Диагноз')}>
          <div className="space-y-1">
            {visit.diagnoses.map((d, i) => (
              <div key={i} className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-xs text-slate-500">{diagnosisKindLabel(tr, d.kind)}:</span>
                {d.code && <b className="text-brand-800 tabular-nums">{d.code}</b>}
                <span className={cx(d.kind === 'main' && 'font-semibold')}>{dxText(d)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      {orders.length > 0 && (
        <Section title={tr("Tekshiruvlarga yo'llanma", 'Направления на обследования')}>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{loc(o.title)}</span> <span className="text-xs text-slate-500">· {categoryLabel(tr, o.category)}</span>
                </div>
                <OrderStatusBadge status={o.status} />
                <ResultActions order={o} />
              </div>
            ))}
          </div>
        </Section>
      )}
      {rx.length > 0 && (
        <Section title={tr('Davolash', 'Лечение')}>
          <ol className="list-decimal space-y-0.5 pl-5">
            {rx.map((r) => (
              <li key={r.id}>
                {rxLine(tr, r)}
                {r.note && <span className="text-slate-500"> ({r.note})</span>}
              </li>
            ))}
          </ol>
        </Section>
      )}
      {visit.recommendations && <Section title={tr('Tavsiyalar', 'Рекомендации')}>{visit.recommendations}</Section>}
      {visit.nextVisitDate && (
        <Section title={tr("Qayta ko'rik", 'Повторный приём')}>
          <b>{fmtDate(visit.nextVisitDate)}</b>
          <span className="text-slate-500"> — {tr(`${db.settings.freeFollowUpDays} kun ichida bepul`, `бесплатно в течение ${db.settings.freeFollowUpDays} дней`)}</span>
        </Section>
      )}
    </div>
  )
}

/** Qabulni ko'rish oynasi. */
export function VisitModal({ visit, onClose }: { visit: Visit | undefined; onClose: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const doctor = visit && db.staff.find((s) => s.id === visit.doctorId)
  return (
    <Modal
      open={!!visit}
      onClose={onClose}
      size="lg"
      icon={Stethoscope}
      title={`${tr("Vrach ko'rigi", 'Приём врача')} — ${shortName(doctor?.fullName)}`}
      subtitle={
        visit && (
          <span className="flex flex-wrap items-center gap-x-2">
            {doctor?.specialty && <span>{loc(doctor.specialty)}</span>}
            <span>
              · {fmtDate(visit.date)}
              {visit.startedAt ? `, ${fmtTime(visit.startedAt)}` : ''}
            </span>
            <VisitStatusBadge status={visit.status} />
          </span>
        )
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Yopish', 'Закрыть')}
          </Button>
          {visit?.status === 'done' && (
            <Button variant="secondary" icon={Printer} onClick={() => window.open(`/print/visit/${visit.id}`, '_blank')}>
              {tr('Chop etish', 'Печать')}
            </Button>
          )}
        </>
      }
    >
      {visit && <VisitBody visit={visit} />}
    </Modal>
  )
}

/** "Ko'rish" (boshlangan/yakunlangan qabul) + "Chop etish" (yakunlangan). */
export function VisitActions({ visit, className }: { visit: Visit; className?: string }) {
  const tr = useTr()
  const [open, setOpen] = useState(false)
  if (!visitViewable(visit)) return null
  const btn = 'inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50'
  return (
    <span className={cx('inline-flex items-center gap-0.5', className)} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={btn} onClick={() => setOpen(true)} title={tr("Ko'rik xulosasini ko'rish", 'Посмотреть заключение')}>
        <Eye size={14} />
        {tr("Ko'rish", 'Просмотр')}
      </button>
      {visit.status === 'done' && (
        // rel="opener" — yangi tab'ga sessiya (sessionStorage) o'tsin
        <a href={`/print/visit/${visit.id}`} target="_blank" rel="opener" className={btn} title={tr('Xulosani chop etish', 'Печать заключения')}>
          <Printer size={14} />
          {tr('Chop etish', 'Печать')}
        </a>
      )}
      <VisitModal visit={open ? visit : undefined} onClose={() => setOpen(false)} />
    </span>
  )
}
