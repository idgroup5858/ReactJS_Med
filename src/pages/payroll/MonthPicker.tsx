import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { monthTitle } from '@/domain/labels'
import { useTr } from '@/i18n'
import { shiftMonth } from './earnings'

/** Oy tanlash: ← Dekabr 2026 → (kelajak oyga o'tmaydi). */
export function MonthPicker({ value, onChange, max }: { value: string; onChange: (m: string) => void; max?: string }) {
  const tr = useTr()
  const next = shiftMonth(value, 1)
  const nextDisabled = !!max && next > max
  const btn = 'grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 transition hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-35'
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
      <button type="button" className={btn} onClick={() => onChange(shiftMonth(value, -1))} title={tr('Oldingi oy', 'Предыдущий месяц')}>
        <ChevronLeft size={17} />
      </button>
      <div className="flex min-w-36 items-center justify-center gap-1.5 px-2 text-sm font-semibold text-brand-950">
        <CalendarDays size={15} className="text-brand-500" />
        {monthTitle(tr, value)}
      </div>
      <button type="button" className={btn} disabled={nextDisabled} onClick={() => onChange(next)} title={tr('Keyingi oy', 'Следующий месяц')}>
        <ChevronRight size={17} />
      </button>
    </div>
  )
}
