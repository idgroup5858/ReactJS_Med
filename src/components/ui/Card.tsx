import type { LucideIcon } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('card', className)} {...rest}>
      {children}
    </div>
  )
}

/**
 * Kartochka sarlavhasi. `band` — tepada ko'k→havorang gradient chiziq (muhim bloklar uchun).
 */
export function CardHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
  className,
  band,
}: {
  title: ReactNode
  subtitle?: ReactNode
  icon?: LucideIcon
  actions?: ReactNode
  className?: string
  band?: boolean
}) {
  return (
    <div className={cx('relative flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5', className)}>
      {band && <div className="absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-brand-gradient" />}
      {Icon && (
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-soft text-brand-600">
          <Icon size={18} strokeWidth={2.1} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        {/* telefonda sarlavha qisqartirilmaydi — ikki qatorga o'tadi */}
        <div className="text-[15px] leading-snug font-semibold text-brand-950 sm:truncate">{title}</div>
        {subtitle && <div className="truncate text-xs text-slate-500">{subtitle}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('p-5', className)}>{children}</div>
}
