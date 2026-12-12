import { cx } from '@/components/ui/cx'

/** Yoqish/o'chirish tugmachasi (faol / nofaol). Holat yonida matn bilan ham yoziladi — `label`. */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
  title,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  label?: string
  title?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      title={title}
      onClick={() => onChange(!checked)}
      className="group inline-flex cursor-pointer items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className={cx('relative h-5 w-9 shrink-0 rounded-full transition', checked ? 'bg-brand-500' : 'bg-slate-300')}>
        <span className={cx('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
      </span>
      {label && <span className={cx('text-xs font-medium', checked ? 'text-slate-700' : 'text-slate-400')}>{label}</span>}
    </button>
  )
}
