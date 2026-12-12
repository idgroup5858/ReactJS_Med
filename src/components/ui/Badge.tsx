import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from './cx'

/**
 * Holat belgilari. Yashil ishlatilmaydi (faqat tugmalarda): "bajarildi / tayyor" — aqua (havorang),
 * jarayonda — blue, kutish — amber, xato/kechikkan — red, bekor — gray.
 */
export type BadgeTone = 'blue' | 'aqua' | 'navy' | 'amber' | 'red' | 'gray' | 'violet'

const TONES: Record<BadgeTone, string> = {
  blue: 'bg-brand-50 text-brand-700 ring-brand-200/70',
  aqua: 'bg-aqua-50 text-aqua-700 ring-aqua-200/80',
  navy: 'bg-brand-700 text-white ring-brand-700',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200/80',
  red: 'bg-rose-50 text-rose-700 ring-rose-200/80',
  gray: 'bg-slate-100 text-slate-600 ring-slate-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200/80',
}

export function Badge({
  tone = 'gray',
  icon: Icon,
  children,
  className,
  dot,
}: {
  tone?: BadgeTone
  icon?: LucideIcon
  children: ReactNode
  className?: string
  dot?: boolean
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] leading-5 font-semibold whitespace-nowrap ring-1 ring-inset',
        TONES[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {Icon && <Icon size={12} strokeWidth={2.4} />}
      {children}
    </span>
  )
}
