import type { LucideIcon } from 'lucide-react'
import { Search, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { initials } from '@/domain/format'
import { cx } from './cx'

/** Sahifa sarlavhasi: nom, izoh, o'ng tomonda amallar. */
export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
  className,
}: {
  title: ReactNode
  subtitle?: ReactNode
  icon?: LucideIcon
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('mb-4 flex flex-wrap items-center gap-3 sm:mb-5', className)}>
      {Icon && (
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-soft text-brand-600 sm:size-11">
          <Icon size={21} />
        </div>
      )}
      {/* tor ekranda amallar sarlavha ostiga tushadi (basis) — sarlavha siqilib qolmaydi */}
      <div className="min-w-0 flex-1 basis-52">
        <h1 className="truncate text-lg font-bold tracking-tight text-brand-950 sm:text-xl">{title}</h1>
        {subtitle && <div className="mt-0.5 truncate text-[13px] text-slate-500">{subtitle}</div>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text, action, className }: { icon?: LucideIcon; title: string; text?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {Icon && (
        <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-sky-soft text-brand-500">
          <Icon size={26} />
        </div>
      )}
      <div className="font-semibold text-brand-950">{title}</div>
      {text && <div className="mt-1 max-w-sm text-sm text-slate-500">{text}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
}) {
  return (
    <div className={cx('relative', className)}>
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
      <input className="input pr-8 pl-9" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} />
      {value && (
        <button type="button" onClick={() => onChange('')} className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-slate-100">
          <X size={14} />
        </button>
      )}
    </div>
  )
}

const AVATAR_TONES = ['from-brand-500 to-aqua-500', 'from-brand-700 to-brand-500', 'from-aqua-600 to-aqua-400', 'from-brand-600 to-aqua-600']

export function Avatar({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  const tone = AVATAR_TONES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_TONES.length]
  return (
    <div
      className={cx('grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-semibold text-white', tone, className)}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36) }}
    >
      {initials(name)}
    </div>
  )
}

/** Ko'rsatkich plitkasi (dataviz: label · qiymat · ixtiyoriy izoh; matn rangli emas, ikonka — belgi). */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'brand',
  className,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  accent?: 'brand' | 'aqua' | 'navy' | 'amber' | 'red'
  className?: string
}) {
  // och fon + rangli belgi (gradientsiz); rang ma'nosi saqlanadi: sariq — kutilmoqda, qizil — muammo
  const chip = {
    brand: 'bg-brand-100/70 text-brand-600',
    aqua: 'bg-aqua-100/70 text-aqua-700',
    navy: 'bg-brand-200/50 text-brand-800',
    amber: 'bg-amber-100/80 text-amber-600',
    red: 'bg-rose-100/80 text-rose-600',
  }[accent]
  // matnli izoh qiymat yonida (bir qator tejaladi); element (masalan Progress) — pastda
  const inlineHint = typeof hint === 'string' || typeof hint === 'number'
  return (
    <div className={cx('card relative flex items-center overflow-hidden px-3 py-2.5 sm:px-3.5 sm:py-3', className)}>
      <div className="flex w-full items-center gap-2.5 sm:gap-3">
        {Icon && (
          <div className={cx('grid size-8 shrink-0 place-items-center rounded-lg sm:size-10 sm:rounded-xl', chip)}>
            <Icon className="size-4 sm:size-[19px]" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div title={label} className="line-clamp-2 text-[12px] leading-tight font-medium text-slate-500 sm:text-[12.5px]">
            {label}
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
            <div className="text-lg leading-tight font-semibold tracking-tight text-brand-950 tabular-nums sm:text-xl">{value}</div>
            {hint != null && inlineHint && <div className="text-xs text-slate-500">{hint}</div>}
          </div>
          {hint != null && !inlineHint && <div className="text-xs text-slate-500">{hint}</div>}
        </div>
      </div>
    </div>
  )
}

/** Kalit — qiymat qatori (ma'lumot kartochkalari uchun). */
export function InfoRow({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-3 py-1.5 text-sm', className)}>
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 text-right font-medium text-slate-800">{children}</span>
    </div>
  )
}

/** Bo'lim sarlavhasi (forma ichida). */
export function SectionTitle({ children, className, action }: { children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <div className={cx('mb-2 flex items-center gap-2', className)}>
      <div className="h-4 w-1 rounded-full bg-brand-gradient" />
      <div className="flex-1 text-[13px] font-bold tracking-wide text-brand-800 uppercase">{children}</div>
      {action}
    </div>
  )
}

/** Progress chiziq (ko'k ramp). */
export function Progress({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-brand-100', className)}>
      <div className="h-full rounded-full bg-sky-ramp transition-all" style={{ width: `${pct}%` }} />
    </div>
  )
}
