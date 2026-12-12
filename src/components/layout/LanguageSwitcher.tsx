import { LANGS, setLang, useLang } from '@/i18n'
import { cx } from '@/components/ui/cx'

export function LanguageSwitcher({ className, dark }: { className?: string; dark?: boolean }) {
  const lang = useLang()
  return (
    <div className={cx('inline-flex items-center rounded-xl p-0.5', dark ? 'bg-white/15' : 'border border-slate-200 bg-white', className)}>
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          title={l.label}
          onClick={() => setLang(l.id)}
          className={cx(
            'h-7 cursor-pointer rounded-lg px-2.5 text-xs font-bold transition',
            lang === l.id
              ? dark
                ? 'bg-white text-brand-700'
                : 'bg-brand-100 text-brand-700'
              : dark
                ? 'text-white/80 hover:bg-white/10'
                : 'text-slate-500 hover:bg-brand-50 hover:text-brand-700',
          )}
        >
          {l.short}
        </button>
      ))}
    </div>
  )
}
