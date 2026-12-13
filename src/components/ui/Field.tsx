import { useId, type ReactNode } from 'react'
import { cx } from './cx'

/**
 * Forma maydoni: yorliq + maydon + izoh/xato. Maydonning o'ziga `className="input"` (global.css).
 *   <Field label="Familiya" required><input className="input" ... /></Field>
 *
 * [group] — ichida bitta maydon emas, bir nechta boshqaruv (tanlov tugmalari, `RadioGroup`): `<label>` o'rniga
 * `role="group"` + `aria-labelledby`. `<label>` ichidagi birinchi tugma yorliq matni bosilganda ham bosilib qolardi
 * (masalan, "Jinsi" ni bosish — "Erkak" ni tanlardi).
 *   <Field label="Jinsi" group><RadioGroup ... /></Field>
 */
export function Field({
  label,
  hint,
  error,
  required,
  group,
  className,
  children,
}: {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  group?: boolean
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const caption = label && (
    <span id={group ? `${id}-label` : undefined} className="label">
      {label}
      {required && (
        <span className="ml-0.5 text-rose-500" aria-hidden>
          *
        </span>
      )}
    </span>
  )
  const note = error ? (
    <span id={group ? `${id}-note` : undefined} className="mt-1 block text-xs text-rose-600">
      {error}
    </span>
  ) : hint ? (
    <span id={group ? `${id}-note` : undefined} className="mt-1 block text-xs text-slate-400">
      {hint}
    </span>
  ) : null
  if (group) {
    return (
      <div
        role="group"
        aria-labelledby={label ? `${id}-label` : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        aria-invalid={error ? true : undefined}
        className={cx('block', className)}
      >
        {caption}
        {children}
        {note}
      </div>
    )
  }
  return (
    <label className={cx('block', className)}>
      {caption}
      {children}
      {note}
    </label>
  )
}
