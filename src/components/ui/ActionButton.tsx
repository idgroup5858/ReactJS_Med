import { Ban, CircleCheck, Pencil, Trash2, type LucideIcon } from 'lucide-react'
import { useTr } from '@/i18n'
import { Button, type ButtonSize } from './Button'

export type ActionKind = 'edit' | 'deactivate' | 'activate' | 'delete'

const KIND: Record<ActionKind, { icon: LucideIcon; cls: string }> = {
  edit: { icon: Pencil, cls: 'text-brand-600 hover:bg-brand-50 hover:text-brand-700' },
  deactivate: { icon: Ban, cls: 'text-amber-600 hover:bg-amber-50 hover:text-amber-700' },
  activate: { icon: CircleCheck, cls: 'text-aqua-600 hover:bg-aqua-50 hover:text-aqua-700' },
  delete: { icon: Trash2, cls: 'text-rose-500 hover:bg-rose-50 hover:text-rose-600' },
}

/** Jadval qatoridagi amal tugmasi: rangli ikonka + sichqoncha olib borganda nomi (tooltip). */
export function ActionButton({
  kind,
  onClick,
  label,
  disabled,
  size = 'sm',
}: {
  kind: ActionKind
  onClick: () => void
  label?: string
  disabled?: boolean
  size?: ButtonSize
}) {
  const tr = useTr()
  const defaults: Record<ActionKind, string> = {
    edit: tr('Tahrirlash', 'Изменить'),
    deactivate: tr('Nofaol qilish', 'Деактивировать'),
    activate: tr('Faollashtirish', 'Активировать'),
    delete: tr("O'chirish", 'Удалить'),
  }
  return (
    <Button size={size} variant="bare" icon={KIND[kind].icon} aria-label={label ?? defaults[kind]} className={KIND[kind].cls} disabled={disabled} onClick={onClick} />
  )
}
