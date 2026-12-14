import type { LucideIcon } from 'lucide-react'
import { cx } from './cx'

export interface TabItem<T extends string> {
  id: T
  label: string
  icon?: LucideIcon
  count?: number
  /** kichik nuqta: `amber` — saqlanmagan o'zgarish, `rose` — xato bor */
  dot?: 'amber' | 'rose'
}

/** Segmentli tab (pill). */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
  size = 'md',
}: {
  items: TabItem<T>[]
  value: T
  onChange: (id: T) => void
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cx('inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-white/80 p-1 shadow-xs', className)}>
      {items.map((it) => {
        const active = it.id === value
        const Icon = it.icon
        return (
          <button
            key={it.id}
            type="button"
            onClick={() => onChange(it.id)}
            className={cx(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
              // faol — gradientsiz och havorang fon, ko'k matn
              active ? 'bg-brand-100 text-brand-700' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700',
            )}
          >
            {Icon && <Icon size={size === 'sm' ? 13 : 15} />}
            {it.label}
            {it.count !== undefined && (
              <span className={cx('min-w-5 rounded-full px-1.5 text-[11px] leading-[18px]', active ? 'bg-white text-brand-700' : 'bg-slate-100 text-slate-500')}>
                {it.count}
              </span>
            )}
            {it.dot && <span className={cx('size-1.5 shrink-0 rounded-full', it.dot === 'rose' ? 'bg-rose-500' : 'bg-amber-500')} />}
          </button>
        )
      })}
    </div>
  )
}
