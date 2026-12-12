import { Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { ICD10, type IcdItem } from '@/data/icd10'
import { norm } from '@/domain/format'
import { diagnosisKindLabel } from '@/domain/labels'
import type { Diagnosis } from '@/domain/types'
import { useTr } from '@/i18n'
import { useIcdName } from './diagnosis'

const KINDS: Diagnosis['kind'][] = ['main', 'complication', 'concomitant']

/**
 * Tashxislar ro'yxatini tahrirlash: MKB-10 dan qidirib qo'shish yoki erkin matn.
 * Birinchi qo'shilgani — "asosiy", keyingilari — "yo'ldosh" (o'zgartirish mumkin).
 */
export function IcdPicker({ value, onChange, readOnly }: { value: Diagnosis[]; onChange: (v: Diagnosis[]) => void; readOnly?: boolean }) {
  const tr = useTr()
  const icdName = useIcdName()
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)

  const results = useMemo(() => {
    const n = norm(q)
    if (!n) return ICD10.slice(0, 0)
    return ICD10.filter((i) => norm(i.code).startsWith(n) || norm(i.uz).includes(n) || norm(i.ru).includes(n)).slice(0, 12)
  }, [q])

  const nextKind = (): Diagnosis['kind'] => (value.some((d) => d.kind === 'main') ? 'concomitant' : 'main')

  const addIcd = (item: IcdItem) => {
    if (!value.some((d) => d.code === item.code)) onChange([...value, { code: item.code, text: icdName(item), kind: nextKind() }])
    setQ('')
  }
  const addFree = () => {
    const text = q.trim()
    if (!text) return
    onChange([...value, { text, kind: nextKind() }])
    setQ('')
  }
  const patch = (i: number, p: Partial<Diagnosis>) => onChange(value.map((d, j) => (j === i ? { ...d, ...p } : d)))

  return (
    <div className="space-y-2">
      {value.length === 0 && readOnly && <div className="text-sm text-slate-400">{tr("Tashxis qo'yilmagan", 'Диагноз не поставлен')}</div>}
      {value.map((d, i) => (
        <div key={`${d.code ?? 'free'}-${i}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
          {readOnly ? (
            <Badge tone={d.kind === 'main' ? 'navy' : d.kind === 'complication' ? 'amber' : 'gray'}>{diagnosisKindLabel(tr, d.kind)}</Badge>
          ) : (
            <select className="input input-sm w-36" value={d.kind} onChange={(e) => patch(i, { kind: e.target.value as Diagnosis['kind'] })}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {diagnosisKindLabel(tr, k)}
                </option>
              ))}
            </select>
          )}
          {d.code ? <Badge tone="blue">{d.code}</Badge> : <Badge tone="gray">{tr('matn', 'текст')}</Badge>}
          {readOnly ? (
            <span className="min-w-0 flex-1 text-sm text-slate-800">{d.text}</span>
          ) : (
            <input className="input input-sm min-w-40 flex-1" value={d.text} onChange={(e) => patch(i, { text: e.target.value })} />
          )}
          {!readOnly && (
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600">
              <Trash2 size={15} />
            </button>
          )}
        </div>
      ))}
      {!readOnly && (
        <div className="relative">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-9"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => setFocus(true)}
                onBlur={() => window.setTimeout(() => setFocus(false), 150)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (results[0]) addIcd(results[0])
                    else addFree()
                  }
                }}
                placeholder={tr('MKB-10: kod yoki tashxis nomi (masalan I10, gastrit)...', 'МКБ-10: код или название (напр. I10, гастрит)...')}
              />
            </div>
            <Button icon={Plus} variant="soft" disabled={!q.trim()} onClick={addFree} title={tr("Erkin matn sifatida qo'shish", 'Добавить как текст')}>
              {tr('Matn', 'Текст')}
            </Button>
          </div>
          {focus && results.length > 0 && (
            <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-pop">
              {results.map((it) => {
                const used = value.some((d) => d.code === it.code)
                return (
                  <button
                    key={it.code}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addIcd(it)}
                    className={cx('flex w-full cursor-pointer items-start gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-brand-50', used && 'opacity-50')}
                  >
                    <span className="mt-0.5 w-14 shrink-0 font-mono text-xs font-bold text-brand-600">{it.code}</span>
                    <span className="text-[13px] text-slate-700">{icdName(it)}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
