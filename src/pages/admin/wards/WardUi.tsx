import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Field } from '@/components/ui/Field'
import { useTr } from '@/i18n'

export function NameFields({ uz, ru, onUz, onRu, autoFocus }: { uz: string; ru: string; onUz: (v: string) => void; onRu: (v: string) => void; autoFocus?: boolean }) {
  const tr = useTr()
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={tr("Nomi (o'zbekcha)", 'Название (узб.)')} required hint={tr('Kirillcha avtomatik yoziladi', 'Кириллица — автоматически')}>
        <input className="input" value={uz} onChange={(e) => onUz(e.target.value)} autoFocus={autoFocus} />
      </Field>
      <Field label={tr('Nomi (ruscha)', 'Название (рус.)')}>
        <input className="input" value={ru} onChange={(e) => onRu(e.target.value)} />
      </Field>
    </div>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-sky-soft px-4 py-3 text-[13px] text-brand-800 ring-1 ring-brand-100">
      <Info size={17} className="mt-0.5 shrink-0 text-brand-500" />
      <div>{children}</div>
    </div>
  )
}
