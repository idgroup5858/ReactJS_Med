import { X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from './cx'

const SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' } as const

/** ochiq oynalar tartibi (oxirgisi — eng ustida) */
const OPEN_STACK: symbol[] = []

/**
 * Modal oyna. `open` false bo'lsa hech narsa chizilmaydi. Esc va fon bosilganda `onClose`.
 *   <Modal open={open} onClose={...} title="..." footer={<Button .../>}>...</Modal>
 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  size = 'md',
  footer,
  children,
  closeOnBackdrop = true,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  subtitle?: ReactNode
  icon?: LucideIcon
  size?: keyof typeof SIZES
  footer?: ReactNode
  children: ReactNode
  closeOnBackdrop?: boolean
}) {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    if (!open) return
    const id = Symbol('modal')
    OPEN_STACK.push(id)
    // ichma-ich oynalar: Esc faqat eng ustidagisini yopadi
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && OPEN_STACK[OPEN_STACK.length - 1] === id) closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      const i = OPEN_STACK.indexOf(id)
      if (i >= 0) OPEN_STACK.splice(i, 1)
      // oxirgi oyna yopilgandagina sahifa scrolli qaytadi
      if (OPEN_STACK.length === 0) document.body.style.overflow = ''
    }
  }, [open])

  if (!open) return null
  // telefonda — pastdan chiquvchi panel (bottom sheet), katta ekranda — markazda
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-start sm:overflow-y-auto sm:p-8">
      <div className="fixed inset-0 bg-brand-950/40 backdrop-blur-[2px]" onClick={closeOnBackdrop ? onClose : undefined} />
      <div
        className={cx('relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-pop sm:my-auto sm:block sm:max-h-none sm:rounded-2xl', SIZES[size])}
        role="dialog"
        aria-modal
      >
        <div className="h-1 shrink-0 bg-brand-gradient" />
        <div className="flex shrink-0 items-start gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
          {Icon && (
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-soft text-brand-600">
              <Icon size={20} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-base font-semibold text-brand-950">{title}</div>
            {subtitle && <div className="mt-0.5 text-[13px] text-slate-500">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:size-8">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:max-h-[calc(100vh-14rem)] sm:px-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:*:grow sm:px-5 sm:pb-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
