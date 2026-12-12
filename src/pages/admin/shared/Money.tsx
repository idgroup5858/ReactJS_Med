import { fmtMoney } from '@/domain/format'
import { useLang } from '@/i18n'
import { cx } from '@/components/ui/cx'

/** "1 250 000 so'm" — valyuta kichik va xira (katta raqamlar uchun: StatTile, jami). */
export function Money({ n, className }: { n: number; className?: string }) {
  const lang = useLang()
  return (
    <span className={cx('whitespace-nowrap tabular-nums', className)}>
      {fmtMoney(n)} <span className="text-[0.62em] font-medium text-slate-400">{lang === 'ru' ? 'сум' : lang === 'oz' ? 'сўм' : "so'm"}</span>
    </span>
  )
}
