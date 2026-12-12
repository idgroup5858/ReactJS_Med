import { cx } from '@/components/ui/cx'

/**
 * Bandlik o'lchagichi: to'ldirish holatni bildiradi (ko'k → band ≥85% amber → to'liq qizil), bo'sh qismi — shu
 * rampning ochroq bosqichi. Holat matn bilan ham yoziladi (faqat rangga tayanmaydi).
 */
export function Meter({ label, value, max, stateText, className }: { label: string; value: number; max: number; stateText?: string; className?: string }) {
  const ratio = max > 0 ? value / max : 0
  const pct = Math.round(ratio * 100)
  const fill = ratio >= 1 ? 'bg-rose-500' : ratio >= 0.85 ? 'bg-amber-500' : 'bg-brand-500'
  const track = ratio >= 1 ? 'bg-rose-100' : ratio >= 0.85 ? 'bg-amber-100' : 'bg-brand-100'
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-500 tabular-nums">
          <span className="font-semibold text-slate-800">
            {value}/{max}
          </span>{' '}
          · {pct}%{stateText ? ` · ${stateText}` : ''}
        </span>
      </div>
      <div className={cx('h-2.5 overflow-hidden rounded-full', track)}>
        <div className={cx('h-full rounded-full transition-all', fill)} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  )
}
