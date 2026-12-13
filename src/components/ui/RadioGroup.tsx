import { useId, type ReactNode } from 'react'
import { cx } from './cx'

export interface RadioOption<T extends string> {
  value: T
  label: ReactNode
}

/**
 * Bittasini tanlash: haqiqiy `<input type="radio">` lar (ko'rinmas) + tugma ko'rinishi. Klaviatura brauzerniki:
 * Tab — guruhga (tanlangan variantga) kirish, strelkalar — tanlash; ekran o'quvchi "radio, 2 dan 1" deb aytadi.
 * `Field group` ichida ishlatiladi (yorliq guruhga bog'lanadi).
 *   variant="segmented" — bir qatorda teng bo'laklar (jinsi);  "chips" — alohida tugmalar, satrga sig'masa o'tadi.
 */
export function RadioGroup<T extends string>({
  value,
  options,
  onChange,
  variant = 'segmented',
  name,
  className,
}: {
  /** tanlanmagan — '' yoki undefined */
  value: T | '' | undefined
  options: readonly RadioOption<T>[]
  onChange: (value: T) => void
  variant?: 'segmented' | 'chips'
  name?: string
  className?: string
}) {
  const auto = useId()
  const group = name ?? `radio-${auto}`
  const segmented = variant === 'segmented'
  return (
    <div
      className={cx(
        segmented ? 'grid h-[38px] gap-1 rounded-xl border border-slate-200 bg-white p-1' : 'flex flex-wrap gap-2',
        className,
      )}
      style={segmented ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((o) => (
        <label key={o.value} className="relative flex min-w-0 cursor-pointer">
          <input
            type="radio"
            name={group}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span
            className={cx(
              'flex w-full items-center justify-center text-center font-medium transition select-none',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 peer-focus-visible:ring-offset-1',
              segmented
                ? 'truncate rounded-lg px-2 text-[13px] font-semibold text-slate-600 peer-checked:bg-brand-100 peer-checked:text-brand-700 hover:bg-brand-50 peer-checked:hover:bg-brand-100'
                : 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-600 peer-checked:border-brand-200 peer-checked:bg-brand-100 peer-checked:text-brand-700 hover:border-brand-300',
            )}
          >
            {o.label}
          </span>
        </label>
      ))}
    </div>
  )
}
