import { useState, type ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { niceMax } from './format'

export interface BarDatum {
  key: string
  /** o'q ostidagi qisqa yozuv */
  label: string
  value: number
  /** tooltip sarlavhasi (masalan, to'liq sana) */
  title?: string
}

/**
 * Bitta qatorli vertikal ustunli grafik (dataviz: bitta rang, ingichka ustunlar, 4px yumaloq uchlar asosga
 * tayangan, 2px oraliq, xira to'r chiziqlar, har ustunga hover tooltip; bitta qator — legend yo'q).
 */
export function BarChart({
  data,
  height = 220,
  format,
  axisFormat,
  ariaLabel,
  emptyText,
}: {
  data: BarDatum[]
  height?: number
  /** tooltipdagi qiymat */
  format: (v: number) => ReactNode
  /** o'qdagi qisqa qiymat */
  axisFormat: (v: number) => string
  ariaLabel: string
  emptyText?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)))
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max)
  const every = Math.max(1, Math.ceil(data.length / 12))
  const empty = data.every((d) => d.value === 0)

  return (
    <div role="img" aria-label={ariaLabel} className="select-none">
      <div className="flex">
        {/* Y o'qi */}
        <div className="relative w-14 shrink-0" style={{ height }}>
          {ticks.map((t, i) => (
            <div key={i} className="absolute right-2 -translate-y-1/2 text-[10.5px] text-slate-400 tabular-nums" style={{ bottom: `${(t / max) * 100}%` }}>
              {axisFormat(t)}
            </div>
          ))}
        </div>
        {/* maydon */}
        <div className="relative flex-1" style={{ height }} onMouseLeave={() => setHover(null)}>
          {ticks.map((t, i) => (
            <div key={i} className={cx('absolute inset-x-0 border-t', i === 0 ? 'border-slate-300' : 'border-dashed border-slate-100')} style={{ bottom: `${(t / max) * 100}%` }} />
          ))}
          {empty && emptyText && <div className="absolute inset-0 grid place-items-center text-sm text-slate-400">{emptyText}</div>}
          <div className="absolute inset-0 flex items-end gap-[2px] px-1">
            {data.map((d, i) => {
              const pct = max > 0 ? (d.value / max) * 100 : 0
              const active = hover === i
              return (
                <div
                  key={d.key}
                  tabIndex={0}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="relative flex h-full flex-1 cursor-default items-end justify-center outline-none"
                >
                  {active && <div className="absolute inset-x-0 inset-y-0 rounded-md bg-brand-50/70" />}
                  {d.value > 0 && (
                    <div
                      className="relative w-full max-w-6 rounded-t-[4px] transition-colors"
                      style={{ height: `${pct}%`, minHeight: 2, background: active ? '#035692' : '#0084c0' }}
                    />
                  )}
                  {active && (
                    <div
                      className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-center whitespace-nowrap shadow-pop"
                      style={{ bottom: `calc(${Math.min(pct, 78)}% + 10px)` }}
                    >
                      <div className="text-[11px] text-slate-500">{d.title ?? d.label}</div>
                      <div className="text-[13px] font-semibold text-slate-800 tabular-nums">{format(d.value)}</div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      {/* X o'qi */}
      <div className="ml-14 flex gap-[2px] px-1 pt-1.5">
        {data.map((d, i) => (
          <div key={d.key} className="flex-1 truncate text-center text-[10.5px] text-slate-400 tabular-nums">
            {i % every === 0 || i === data.length - 1 ? d.label : ''}
          </div>
        ))}
      </div>
    </div>
  )
}
