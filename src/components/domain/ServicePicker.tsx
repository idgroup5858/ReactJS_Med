import { Check, Minus, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AreaNote } from '@/components/domain/AreaNote'
import { SearchInput } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { cx } from '@/components/ui/cx'
import type { OrderItemInput } from '@/data/actions'
import { useDb } from '@/data/db'
import { categoryOrder, isCourseCategory } from '@/domain/categories'
import { fmtMoney, fmtSum, norm } from '@/domain/format'
import { categoryLabel } from '@/domain/labels'
import type { Service, ServiceCategory } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'

/** Tanlangan xizmatlar summasi. */
export function itemsTotal(services: Service[], items: OrderItemInput[]): number {
  return items.reduce((sum, it) => {
    const s = services.find((x) => x.id === it.serviceId)
    if (!s) return sum
    return sum + s.price * (s.perUnit ? (it.units ?? 1) : 1) * (it.qty ?? 1)
  }, 0)
}

export function Stepper({ value, onChange, min = 1, max = 30, suffix }: { value: number; onChange: (v: number) => void; min?: number; max?: number; suffix: string }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
      <button type="button" className="grid size-7 cursor-pointer place-items-center text-slate-500 hover:text-brand-600" onClick={() => onChange(Math.max(min, value - 1))}>
        <Minus size={13} />
      </button>
      <span className="min-w-14 text-center text-xs font-semibold text-slate-700 tabular-nums">
        {value} {suffix}
      </span>
      <button type="button" className="grid size-7 cursor-pointer place-items-center text-slate-500 hover:text-brand-600" onClick={() => onChange(Math.min(max, value + 1))}>
        <Plus size={13} />
      </button>
    </div>
  )
}

/**
 * Xizmat tanlash (qabulxona va vrach yo'llanmasi uchun): toifa → qidiruv → bosib tanlash.
 * Kurslar (fizio, massaj, kurs deb belgilangan qo'shilgan toifa) uchun seanslar soni, massajda — seansdagi birliklar,
 * fizio / massajda — muolaja sohasi (izoh). Qolganlariga izoh — "+ Izoh" bilan.
 * `categories` berilmasa — barcha faol toifalar (admin qo'shganlari ham).
 */
export function ServicePicker({
  value,
  onChange,
  categories: only,
  className,
}: {
  value: OrderItemInput[]
  onChange: (items: OrderItemInput[]) => void
  categories?: ServiceCategory[]
  className?: string
}) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [cat, setCat] = useState<ServiceCategory | 'all'>('all')
  const [q, setQ] = useState('')
  // tez tanlash tugmalari ochiq izoh (bittasi) — yangi qo'shilgan fizio/massaj yoki "+ Izoh" bosilgan xizmat
  const [noteFor, setNoteFor] = useState<string>()

  const categories = useMemo(() => only ?? categoryOrder(db, true), [only, db])
  const isCourse = (s: Service) => isCourseCategory(db, s.category)
  const hasArea = (s: Service) => s.category === 'physio' || s.category === 'massage'
  const services = useMemo(() => db.services.filter((s) => s.active && categories.includes(s.category)).sort((a, b) => a.sort - b.sort), [db.services, categories])
  const shown = services.filter((s) => {
    if (cat !== 'all' && s.category !== cat) return false
    if (!q) return true
    const n = norm(q)
    return norm(s.name.uz).includes(n) || norm(s.name.ru).includes(n)
  })
  const selected = new Map(value.map((v) => [v.serviceId, v]))

  const toggle = (s: Service) => {
    if (selected.has(s.id)) onChange(value.filter((v) => v.serviceId !== s.id))
    else {
      onChange([...value, { serviceId: s.id, qty: isCourse(s) ? 10 : 1, units: s.perUnit ? 3 : undefined }])
      if (hasArea(s)) setNoteFor(s.id)
    }
  }
  const patch = (id: string, p: Partial<OrderItemInput>) => onChange(value.map((v) => (v.serviceId === id ? { ...v, ...p } : v)))

  const tabs = [
    { id: 'all' as const, label: tr('Hammasi', 'Все') },
    // xizmati yo'q toifa (masalan, yangi qo'shilgan) — ko'rsatilmaydi
    ...categories
      .filter((c) => services.some((s) => s.category === c))
      .map((c) => ({ id: c, label: categoryLabel(tr, c), count: value.filter((v) => services.find((s) => s.id === v.serviceId)?.category === c).length || undefined })),
  ]

  return (
    <div className={cx('grid gap-4 md:grid-cols-[1.4fr_1fr]', className)}>
      <div className="min-w-0">
        <Tabs items={tabs} value={cat} onChange={setCat} size="sm" className="mb-2" />
        <SearchInput value={q} onChange={setQ} placeholder={tr('Xizmat nomi...', 'Название услуги...')} className="mb-2" />
        <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {shown.length === 0 && <div className="p-6 text-center text-sm text-slate-400">{tr('Topilmadi', 'Не найдено')}</div>}
          {shown.map((s, i) => {
            const on = selected.has(s.id)
            const prevGroup = shown[i - 1]?.group
            const showGroup = s.group && (!prevGroup || loc(prevGroup) !== loc(s.group))
            return (
              <div key={s.id}>
                {showGroup && <div className="sticky top-0 z-[1] bg-slate-50 px-3 py-1 text-[11px] font-bold tracking-wide text-slate-500 uppercase">{loc(s.group)}</div>}
                <button
                  type="button"
                  onClick={() => toggle(s)}
                  className={cx('flex w-full cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 text-left transition last:border-0', on ? 'bg-brand-50' : 'hover:bg-slate-50')}
                >
                  <span className={cx('grid size-5 shrink-0 place-items-center rounded-md border', on ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-300 bg-white')}>
                    {on && <Check size={13} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] text-slate-700">
                    {loc(s.name)}
                    {cat === 'all' && <span className="ml-1.5 text-[11px] text-slate-400">· {categoryLabel(tr, s.category)}</span>}
                  </span>
                  <span className="shrink-0 text-[13px] font-semibold text-brand-800 tabular-nums">
                    {fmtMoney(s.price)}
                    {s.perUnit && <span className="text-[11px] font-normal text-slate-400"> /{tr('birlik', 'ед.')}</span>}
                    {!s.perUnit && isCourse(s) && <span className="text-[11px] font-normal text-slate-400"> /{tr('seans', 'сеанс')}</span>}
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex min-w-0 flex-col rounded-xl border border-brand-100 bg-sky-soft/60 p-3">
        <div className="mb-2 text-xs font-bold tracking-wide text-brand-800 uppercase">
          {tr('Tanlangan', 'Выбрано')} ({value.length})
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto">
          {value.length === 0 && <div className="py-6 text-center text-[13px] text-slate-400">{tr("Ro'yxatdan xizmat tanlang", 'Выберите услуги из списка')}</div>}
          {value.map((it) => {
            const s = services.find((x) => x.id === it.serviceId) ?? db.services.find((x) => x.id === it.serviceId)
            if (!s) return null
            const total = s.price * (s.perUnit ? (it.units ?? 1) : 1) * (it.qty ?? 1)
            return (
              <div key={it.serviceId} className="rounded-lg bg-white p-2.5 shadow-xs">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 text-[13px] leading-snug font-medium text-slate-800">{loc(s.name)}</div>
                  <button type="button" onClick={() => toggle(s)} className="cursor-pointer text-slate-400 hover:text-rose-600">
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {isCourse(s) && <Stepper value={it.qty ?? 1} onChange={(v) => patch(s.id, { qty: v })} suffix={tr('seans', 'сеанс.')} />}
                  {s.perUnit && <Stepper value={it.units ?? 1} max={10} onChange={(v) => patch(s.id, { units: v })} suffix={tr('birlik', 'ед.')} />}
                  {!hasArea(s) && it.note === undefined && noteFor !== s.id && (
                    <button type="button" onClick={() => setNoteFor(s.id)} className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-medium text-slate-500 hover:text-brand-600">
                      <Plus size={12} /> {tr('Izoh', 'Примечание')}
                    </button>
                  )}
                  <span className="ml-auto text-[13px] font-semibold text-brand-800 tabular-nums">{fmtMoney(total)}</span>
                </div>
                {(hasArea(s) || it.note !== undefined || noteFor === s.id) && (
                  <AreaNote
                    value={it.note ?? ''}
                    onChange={(v) => patch(s.id, { note: v })}
                    areas={hasArea(s)}
                    open={noteFor === s.id}
                    onOpen={() => setNoteFor(s.id)}
                    autoFocus={!hasArea(s) && it.note === undefined}
                  />
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-brand-200/60 pt-2">
          <span className="text-[13px] text-slate-600">{tr('Jami', 'Итого')}</span>
          <span className="text-lg font-bold text-brand-900 tabular-nums">{fmtSum(itemsTotal(db.services, value))}</span>
        </div>
      </div>
    </div>
  )
}
