import { useRef, useState } from 'react'
import { cx } from '@/components/ui/cx'
import { fmtMoney } from '@/domain/format'
import { useTr } from '@/i18n'
import { alertError } from '@/lib/swal'

/**
 * Jadval ichida narxni tahrirlash: "150 000" ko'rinishida, blur yoki Enter — saqlash, Esc — bekor.
 * `allowEmpty` — bo'sh qoldirsa `onCommit(undefined)` (standart narxga qaytish).
 * `onCommit` Promise qaytarsa (serverga saqlash) — tugaguncha kiritilgan narx ko'rinib turadi, maydon bloklanadi;
 * saqlanmasa — eski narx qaytadi.
 */
export function PriceInput({
  value,
  onCommit,
  allowEmpty,
  placeholder,
  className,
}: {
  value: number | undefined
  onCommit: (v: number | undefined) => void | Promise<unknown>
  allowEmpty?: boolean
  placeholder?: string
  className?: string
}) {
  const tr = useTr()
  const shown = value === undefined ? '' : fmtMoney(value)
  const [draft, setDraft] = useState(shown)
  const [focused, setFocused] = useState(false)
  const [saving, setSaving] = useState(false)

  const cancel = useRef(false)

  const save = (v: number | undefined) => {
    const pending = onCommit(v)
    if (!(pending instanceof Promise)) return
    // javob kelguncha — kiritilgan narx (saqlansa jadval yangi narx bilan qayta chiziladi)
    setDraft(v === undefined ? '' : fmtMoney(v))
    setSaving(true)
    const done = () => setSaving(false)
    void pending.then(done, done)
  }

  const commit = () => {
    setFocused(false)
    if (cancel.current) {
      cancel.current = false
      setDraft(shown)
      return
    }
    const digits = draft.replace(/\D/g, '')
    if (digits === '') {
      if (allowEmpty) {
        if (value !== undefined) save(undefined)
        return
      }
      setDraft(shown)
      alertError(tr('Narx kiritilmadi', 'Цена не указана'))
      return
    }
    const n = Number(digits)
    if (n === value) {
      setDraft(shown)
      return
    }
    save(n)
  }

  return (
    <div className={cx('relative w-32', className)}>
      <input
        className={cx('input input-sm pr-10 text-right font-semibold tabular-nums', !focused && 'border-transparent bg-transparent shadow-none hover:border-slate-200 hover:bg-white')}
        inputMode="numeric"
        value={focused || saving ? draft : shown}
        placeholder={placeholder}
        disabled={saving}
        onFocus={(e) => {
          setDraft(shown)
          setFocused(true)
          requestAnimationFrame(() => e.target.select())
        }}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d\s]/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') {
            cancel.current = true
            ;(e.target as HTMLInputElement).blur()
          }
        }}
      />
      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-400">{tr("so'm", 'сум')}</span>
    </div>
  )
}
