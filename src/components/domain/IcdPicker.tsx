import { Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { http } from '@/api/http'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { findIcd, ICD10, type IcdItem } from '@/data/icd10'
import { norm } from '@/domain/format'
import { diagnosisKindLabel } from '@/domain/labels'
import type { Diagnosis } from '@/domain/types'
import { useTr } from '@/i18n'
import { useIcdName } from './diagnosis'

const KINDS: Diagnosis['kind'][] = ['main', 'complication', 'concomitant']

/** Ro'yxatdagi tanlov: ko'p uchraydiganlardan (`local` — o'zbekcha nomi bor) yoki to'liq MKB-10 dan (`name` — rus tilida). */
interface Hit {
  code: string
  name: string
  local?: IcdItem
}

interface ServerItem {
  code: string
  name: string
}

/** To'liq ro'yxatdan (`GET /icd10`) qidirish: kamida 2 belgi, yozib bo'lgach 250 ms o'tib. */
const SERVER_MIN = 2
const DEBOUNCE_MS = 250
const LOCAL_MAX = 12
/** Shu sessiyada so'ralgan javoblar (oxirgi 50 tasi). */
const cache = new Map<string, ServerItem[]>()

/** Mahalliy ro'yxatdagi o'rni: aynan kod → kod boshi → so'z boshi → matn ichida. */
function localTier(item: IcdItem, n: string): number | undefined {
  const code = norm(item.code)
  if (code === n) return 0
  if (code.startsWith(n)) return 1
  const names = [norm(item.uz), norm(item.ru)]
  if (names.some((s) => s.startsWith(n) || s.includes(` ${n}`))) return 2
  if (names.some((s) => s.includes(n))) return 3
  return undefined
}

/** To'liq MKB-10 dan natija: so'rovdan keyin [DEBOUNCE_MS] o'tib; eskirgan javob e'tiborsiz. */
function useServerIcd(query: string): { items: ServerItem[]; pending: boolean; failed: boolean } {
  const [state, setState] = useState<{ query: string; items: ServerItem[]; failed: boolean }>({ query: '', items: [], failed: false })
  const active = query.length >= SERVER_MIN
  useEffect(() => {
    if (!active || cache.has(query)) return
    let live = true
    const timer = window.setTimeout(() => {
      http
        .get<{ items: ServerItem[] }>(`/icd10?q=${encodeURIComponent(query)}&limit=20`)
        .then(({ items }) => {
          cache.set(query, items)
          if (cache.size > 50) cache.delete(cache.keys().next().value!)
          if (live) setState({ query, items, failed: false })
        })
        .catch(() => live && setState({ query, items: [], failed: true }))
    }, DEBOUNCE_MS)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [query, active])
  if (!active) return { items: [], pending: false, failed: false }
  const cached = cache.get(query)
  if (cached) return { items: cached, pending: false, failed: false }
  return state.query === query ? { items: state.items, pending: false, failed: state.failed } : { items: [], pending: true, failed: false }
}

/**
 * Tashxislar ro'yxatini tahrirlash: MKB-10 dan qidirib qo'shish yoki erkin matn. Qidiruv: avval ko'p uchraydigan
 * ~170 ta (o'zbekcha nomi bilan), keyin to'liq ro'yxat (serverda, rus tilida; kod rus klaviaturasida ham: Ш10 → I10).
 * Birinchi qo'shilgani — "asosiy", keyingilari — "yo'ldosh" (o'zgartirish mumkin).
 */
export function IcdPicker({ value, onChange, readOnly }: { value: Diagnosis[]; onChange: (v: Diagnosis[]) => void; readOnly?: boolean }) {
  const tr = useTr()
  const icdName = useIcdName()
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)

  const query = q.trim().slice(0, 100)
  const server = useServerIcd(query)

  // avval ko'p uchraydiganlar (o'zbekcha nomi bilan), keyin to'liq ro'yxatdagi qolganlari
  const results = useMemo((): Hit[] => {
    const n = norm(query)
    if (!n) return []
    const local = ICD10.map((item) => ({ item, tier: localTier(item, n) }))
      .filter((x): x is { item: IcdItem; tier: number } => x.tier !== undefined)
      .sort((a, b) => a.tier - b.tier)
      .slice(0, LOCAL_MAX)
      .map(({ item }): Hit => ({ code: item.code, name: item.ru, local: item }))
    const seen = new Set(local.map((h) => h.code))
    const full = server.items.filter((x) => !seen.has(x.code)).map((x): Hit => ({ code: x.code, name: x.name, local: findIcd(x.code) }))
    return [...local, ...full]
  }, [query, server.items])
  const hitName = (h: Hit) => (h.local ? icdName(h.local) : h.name)

  const nextKind = (): Diagnosis['kind'] => (value.some((d) => d.kind === 'main') ? 'concomitant' : 'main')

  const addIcd = (hit: Hit) => {
    if (!value.some((d) => d.code === hit.code)) onChange([...value, { code: hit.code, text: hitName(hit), kind: nextKind() }])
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
          {focus && (results.length > 0 || server.pending || server.failed) && (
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
                    <span className="text-[13px] text-slate-700">{hitName(it)}</span>
                  </button>
                )
              })}
              {server.pending && (
                <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-400">
                  <Loader2 size={13} className="animate-spin" />
                  {tr("To'liq MKB-10 ro'yxatidan qidirilmoqda…", 'Поиск по полному списку МКБ-10…')}
                </div>
              )}
              {server.failed && (
                <div className="px-3 py-2 text-xs text-amber-600">{tr("To'liq ro'yxat ochilmadi — faqat ko'p uchraydigan tashxislar", 'Полный список недоступен — только частые диагнозы')}</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
