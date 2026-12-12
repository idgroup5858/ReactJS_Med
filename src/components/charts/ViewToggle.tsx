import { ChartColumn, Table2 } from 'lucide-react'
import { cx } from '@/components/ui/cx'
import { useTr } from '@/i18n'

export type ChartView = 'chart' | 'table'

/** Grafik ↔ jadval almashtirgich (dataviz: har grafikning jadval ko'rinishi bo'lsin). */
export function ViewToggle({ value, onChange }: { value: ChartView; onChange: (v: ChartView) => void }) {
  const tr = useTr()
  const btn = (v: ChartView, Icon: typeof Table2, title: string) => (
    <button
      type="button"
      title={title}
      onClick={() => onChange(v)}
      className={cx('grid size-7 cursor-pointer place-items-center rounded-md transition', value === v ? 'bg-brand-50 text-brand-700' : 'text-slate-400 hover:text-slate-600')}
    >
      <Icon size={15} />
    </button>
  )
  return (
    <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
      {btn('chart', ChartColumn, tr('Grafik', 'График'))}
      {btn('table', Table2, tr('Jadval', 'Таблица'))}
    </div>
  )
}
