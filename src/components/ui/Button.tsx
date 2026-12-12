import type { LucideIcon } from 'lucide-react'
import { Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

/**
 * primary — tekis ochiq yashil (asosiy amal: Saqlash, To'lash, Ukol qilindi). Yashil rang FAQAT tugmalarda.
 * secondary — oq, ko'k chiziqli; soft — och ko'k; ghost — fonsiz; danger — qizil.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'bare'
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg'

const VARIANTS: Record<ButtonVariant, string> = {
  // tekis ochiq yashil (logodagi yashil, gradientsiz)
  primary: 'bg-leaf-500 text-white hover:bg-leaf-600 active:bg-leaf-600',
  secondary: 'border border-brand-200 bg-white text-brand-700 hover:border-brand-300 hover:bg-brand-50 active:bg-brand-100',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100 active:bg-brand-200/70',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-brand-700',
  danger: 'bg-rose-600 text-white shadow-[0_6px_16px_-8px_rgb(225_29_72/0.6)] hover:bg-rose-700',
  /** rangsiz — ranglar className orqali beriladi (masalan ActionButton) */
  bare: '',
}

const SIZES: Record<ButtonSize, string> = {
  xs: 'h-7 gap-1 rounded-lg text-xs',
  sm: 'h-8 gap-1.5 rounded-lg text-[13px]',
  md: 'h-10 gap-2 rounded-xl text-sm',
  lg: 'h-12 gap-2 rounded-xl text-[15px]',
}
/** matnli tugma — yon padding; faqat ikonkali — kvadrat (padding YO'Q, aks holda ikonka siqilib qoladi) */
const PAD: Record<ButtonSize, string> = { xs: 'px-2', sm: 'px-3', md: 'px-4', lg: 'px-5' }
const SQUARE: Record<ButtonSize, string> = { xs: 'w-7', sm: 'w-8', md: 'w-10', lg: 'w-12' }

const ICON: Record<ButtonSize, number> = { xs: 14, sm: 15, md: 17, lg: 19 }
/** faqat ikonkali tugmada ikonka biroz kattaroq — yonida matn yo'q */
const ICON_ONLY: Record<ButtonSize, number> = { xs: 15, sm: 17, md: 18, lg: 20 }

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: LucideIcon
  iconRight?: LucideIcon
  loading?: boolean
  block?: boolean
  children?: ReactNode
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading,
  block,
  className,
  children,
  disabled,
  type = 'button',
  title,
  ...rest
}: ButtonProps) {
  const iconOnly = children == null || children === false
  // faqat ikonkali tugmada sichqoncha olib borganda nomi ko'rinsin
  const tip = title ?? (iconOnly ? rest['aria-label'] : undefined)
  const iconSize = (iconOnly ? ICON_ONLY : ICON)[size]
  return (
    <button
      type={type}
      disabled={disabled || loading}
      title={tip}
      className={cx(
        'inline-flex shrink-0 cursor-pointer items-center justify-center font-semibold whitespace-nowrap transition select-none disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        iconOnly ? SQUARE[size] : PAD[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 size={iconSize} className="shrink-0 animate-spin" />
      ) : Icon ? (
        <Icon size={iconSize} strokeWidth={2.2} className="shrink-0" />
      ) : null}
      {children}
      {IconRight && <IconRight size={iconSize} strokeWidth={2.2} className="shrink-0" />}
    </button>
  )
}
