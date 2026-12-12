import { cx } from '@/components/ui/cx'
import { useDb } from '@/data/db'
import { categoryOrder, findCategory, isBuiltinCategory } from '@/domain/categories'
import { categoryLabel } from '@/domain/labels'
import type { ServiceCategory } from '@/domain/types'
import { useTr } from '@/i18n'
import type { PercentDraft } from './percentDraft'

/**
 * Toifalar bo'yicha foiz kiritish (yo'llanma ulushi). Bo'sh katak — standart: kulrang raqam (`standardOf`).
 * Faol toifalar va qiymati qo'yilganlari ko'rsatiladi.
 */
export function ReferralPercentsGrid({
  value,
  onChange,
  standardOf,
  bad = [],
}: {
  value: PercentDraft
  onChange: (next: PercentDraft) => void
  standardOf: (category: ServiceCategory) => number
  bad?: string[]
}) {
  const tr = useTr()
  const db = useDb()
  const cats = categoryOrder(db).filter((c) => isBuiltinCategory(c) || findCategory(db, c)?.active || (value[c] ?? '') !== '')
  return (
    <div className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
      {cats.map((c) => {
        const set = (value[c] ?? '') !== ''
        return (
          <label key={c} className="flex items-center gap-2 rounded-lg px-1 py-0.5 hover:bg-slate-50">
            <span className={cx('min-w-0 flex-1 truncate text-[13px]', set ? 'font-medium text-slate-800' : 'text-slate-600')}>{categoryLabel(tr, c)}</span>
            <div className="relative w-20 shrink-0">
              <input
                className={cx('input input-sm pr-6 text-right tabular-nums', set && 'font-semibold', bad.includes(c) && 'border-rose-400 ring-1 ring-rose-200')}
                inputMode="decimal"
                value={value[c] ?? ''}
                placeholder={String(standardOf(c))}
                onChange={(e) => onChange({ ...value, [c]: e.target.value.replace(/[^\d.,]/g, '') })}
                aria-label={`${categoryLabel(tr, c)}, %`}
              />
              <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-slate-400">%</span>
            </div>
          </label>
        )
      })}
    </div>
  )
}
