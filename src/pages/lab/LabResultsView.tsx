import { ArrowDown, ArrowUp } from 'lucide-react'
import { cx } from '@/components/ui/cx'
import { ageYears, dateOf } from '@/domain/dates'
import { flagValue, type LabFlag } from '@/domain/labNorms'
import type { LabTest, Order, Patient } from '@/domain/types'
import { useTr } from '@/i18n'
import { useLabNames } from './labNames'
import { groupParams } from './labUtil'

/** Me'yordan chetlanish belgisi: ↑ yuqori, ↓ past, ! sifat javobi me'yordan farqli. */
export function FlagMark({ flag, className }: { flag: LabFlag | undefined; className?: string }) {
  if (!flag || flag === 'normal') return null
  const Icon = flag === 'high' ? ArrowUp : flag === 'low' ? ArrowDown : undefined
  return (
    <span
      className={cx(
        'inline-grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white',
        flag === 'low' ? 'bg-brand-500' : 'bg-rose-500',
        className,
      )}
    >
      {Icon ? <Icon size={12} strokeWidth={3} /> : '!'}
    </span>
  )
}

/**
 * Tayyor natija jadvali (faqat to'ldirilgan ko'rsatkichlar): ekranda, chop etish va ochiq sahifa uchun.
 * `compact` — mobil (ochiq sahifa): me'yor ustuni nom ostida. Ko'rsatkich nomlari tanlangan tilda (`labNames.ts`);
 * `print` — chop etiladigan blanka: nomlar doim rus tilida (klinika blankasidek).
 */
export function LabResultsTable({ order, test, patient, compact, print }: { order: Order; test: LabTest | undefined; patient: Patient; compact?: boolean; print?: boolean }) {
  const tr = useTr()
  const ln = useLabNames()
  const nameOf = (p: LabTest['params'][number]) => (print ? p.name : ln.name(p))
  const sectionOf = (section: string) => (print ? section : ln.section(section))
  const values = order.lab?.values ?? {}
  const age = ageYears(patient.birthDate, dateOf(order.doneAt ?? order.createdAt))
  const params = (test?.params ?? []).filter((p) => values[p.id]?.trim())
  if (!test) return <div className="text-sm text-slate-500">{tr('Shablon topilmadi', 'Шаблон не найден')}</div>
  if (!params.length) return <div className="text-sm text-slate-500">{tr('Natija kiritilmagan', 'Результат не введён')}</div>

  if (compact)
    return (
      <div className="divide-y divide-slate-100">
        {groupParams(params).map((g, gi) => (
          <div key={gi}>
            {g.section && <div className="bg-brand-50/70 px-3 py-1.5 text-[11px] font-bold tracking-wide text-brand-700 uppercase">{sectionOf(g.section)}</div>}
            {g.params.map((p) => {
              const flag = flagValue(p, values[p.id], patient.sex, age)
              const bad = flag && flag !== 'normal'
              return (
                <div key={p.id} className="flex items-start gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-slate-800">
                      {nameOf(p)}
                      {p.abbr && <span className="ml-1 text-[11px] text-slate-400">{p.abbr}</span>}
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug whitespace-pre-line text-slate-500">
                      {tr("me'yor", 'норма')}: {p.normText}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-right">
                    <span className={cx('text-[15px] font-semibold tabular-nums', bad ? 'text-rose-700' : 'text-brand-950')}>{values[p.id]}</span>
                    {p.unit && <span className="text-[11px] text-slate-500">{p.unit}</span>}
                    <FlagMark flag={flag} />
                  </div>
                </div>
              )
            })}
          </div>
        ))}
        {order.lab?.comment && <div className="px-3 py-2.5 text-[13px] text-slate-600">{order.lab.comment}</div>}
      </div>
    )

  return (
    <div>
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="bg-brand-50 text-left text-[11px] tracking-wide text-brand-800 uppercase">
            <th className="border border-slate-300 px-2 py-1.5">{tr("Ko'rsatkich", "Показатель")}</th>
            <th className="w-28 border border-slate-300 px-2 py-1.5 text-center">{tr("Natija", "Результат")}</th>
            <th className="w-44 border border-slate-300 px-2 py-1.5">{tr("Me'yor", "Норма")}</th>
            <th className="w-20 border border-slate-300 px-2 py-1.5">{tr("Birlik", "Ед. изм.")}</th>
          </tr>
        </thead>
        <tbody>
          {groupParams(params).map((g, gi) =>
            [
              g.section ? (
                <tr key={`s${gi}`}>
                  <td colSpan={4} className="border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-600 uppercase">
                    {sectionOf(g.section)}
                  </td>
                </tr>
              ) : null,
              ...g.params.map((p) => {
                const flag = flagValue(p, values[p.id], patient.sex, age)
                const bad = flag && flag !== 'normal'
                return (
                  <tr key={p.id} className="break-inside-avoid">
                    <td className="border border-slate-300 px-2 py-1">
                      {nameOf(p)}
                      {p.abbr && <span className="ml-1 text-[10.5px] text-slate-500">({p.abbr})</span>}
                    </td>
                    <td className={cx('border border-slate-300 px-2 py-1 text-center tabular-nums', bad && 'font-bold')}>
                      {values[p.id]}
                      {flag === 'high' ? ' ↑' : flag === 'low' ? ' ↓' : flag === 'abnormal' ? ' !' : ''}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-[11px] leading-snug whitespace-pre-line">{p.normText}</td>
                    <td className="border border-slate-300 px-2 py-1 text-[11px]">{p.unit}</td>
                  </tr>
                )
              }),
            ],
          )}
        </tbody>
      </table>
      {order.lab?.comment && (
        <div className="mt-1.5 text-[12px]">
          <b>{tr("Izoh", "Примечание")}:</b> {order.lab.comment}
        </div>
      )}
    </div>
  )
}
