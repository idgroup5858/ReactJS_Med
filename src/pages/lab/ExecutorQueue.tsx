import type { LucideIcon } from 'lucide-react'
import { BedDouble, CalendarDays, CheckCircle2, Clock, FlaskConical, Hourglass, PenLine, Play, Printer, RotateCcw, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useMe } from '@/app/session'
import { OrderStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, PageHeader, SearchInput, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { startOrder } from '@/data/actions'
import { useDb } from '@/data/db'
import { addDays, ageYears, dateOf, todayISO } from '@/domain/dates'
import { fmtDate, fmtDateLong, fmtTime, norm, patientName, staffName } from '@/domain/format'
import { ageLabel, categoryLabel, sexLabel } from '@/domain/labels'
import type { ID, Order, Patient, ServiceCategory } from '@/domain/types'
import { useLang, useLoc, useTr } from '@/i18n'
import { toCyrillic } from '@/i18n/translit'
import { useBusy } from '@/lib/action'
import { queueSort, stayPlace } from './labUtil'

type View = 'queue' | 'done' | 'unpaid'
type Period = 'all' | 'today'

const CYR_FOLD: Record<string, string> = { қ: 'к', ў: 'у', ғ: 'г', ҳ: 'х', ё: 'е', э: 'е' }
/**
 * Qidiruv uchun kirill ko'rinish: ism lotinda yozilgan, qidiruv kirillda (yoki aksincha) bo'lsa ham topiladi.
 * Rus klaviaturasida yozilganini ham topadi: "Курёзова" → "Quryozova" (қ→к, ў→у, ғ→г, ҳ→х, ё/э→е, ъ/ь tushadi).
 */
const cyrKey = (s: string) =>
  norm(toCyrillic(s))
    .replace(/[ъь]/g, '')
    .replace(/[қўғҳёэ]/g, (c) => CYR_FOLD[c])

interface Group {
  key: string
  patient: Patient | undefined
  orders: Order[]
}

/**
 * Ijrochi navbati (laboratoriya va diagnostika uchun umumiy): bemor bo'yicha guruhlangan yo'llanmalar,
 * "Namuna olindi / Boshlash", natija kiritish va chop etish.
 */
export function ExecutorQueue({
  categories,
  title,
  subtitle,
  icon,
  startLabel,
  resultLabel,
  openPath,
  printPath,
  periodFilter,
}: {
  categories: ServiceCategory[]
  title: string
  subtitle: string
  icon: LucideIcon
  startLabel: string
  resultLabel: string
  openPath: (o: Order) => string
  printPath: (orders: Order[]) => string
  /** "Navbat" va "To'lov kutilmoqda" da "Barcha kunlar / Bugungi" (yo'llanma berilgan kun) — laboratoriyada. */
  periodFilter?: boolean
}) {
  const tr = useTr()
  const loc = useLoc()
  const lang = useLang()
  const db = useDb()
  const me = useMe()
  const navigate = useNavigate()
  const [view, setView] = useState<View>('queue')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<ServiceCategory | 'all'>('all')
  const [period, setPeriod] = useState<Period>('all')
  const [date, setDate] = useState(todayISO())
  const today = todayISO()
  const [busy, run] = useBusy()
  // qaysi qatorda "Boshlash" bosilgan — spinner o'sha tugmada
  const [startingId, setStartingId] = useState<ID>()

  /** "Namuna olindi / Boshlash" — server javobidan keyin yo'llanma "Jarayonda" bo'ladi. */
  const start = (o: Order) =>
    run(async () => {
      setStartingId(o.id)
      await startOrder(o.id, me.id)
    })

  const mine = useMemo(() => db.orders.filter((o) => categories.includes(o.category) && o.status !== 'cancelled'), [db.orders, categories])
  const queue = mine.filter((o) => o.status === 'queued' || o.status === 'in_progress')
  const unpaid = mine.filter((o) => o.status === 'unpaid')
  const doneOn = (d: string) => mine.filter((o) => o.status === 'done' && o.doneAt && dateOf(o.doneAt) === d)
  const doneToday = doneOn(today)

  const base = view === 'queue' ? queue : view === 'unpaid' ? unpaid : doneOn(date)
  const showPeriod = periodFilter && view !== 'done'
  const createdToday = base.filter((o) => dateOf(o.createdAt) === today)
  const source = showPeriod && period === 'today' ? createdToday : base
  const needle = norm(q)
  const needleCyr = needle ? cyrKey(q) : ''
  const filtered = source.filter((o) => {
    if (cat !== 'all' && o.category !== cat) return false
    if (!needle) return true
    const p = db.patients.find((x) => x.id === o.patientId)
    const text = `${p ? patientName(p) : ''} ${p?.cardNo ?? ''} ${o.no} ${o.title.uz} ${o.title.ru}`
    return norm(text).includes(needle) || cyrKey(text).includes(needleCyr)
  })

  const groups: Group[] = []
  const byKey = new Map<string, Group>()
  for (const o of [...filtered].sort(view === 'done' ? (a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '') : queueSort)) {
    const key = view === 'done' ? `${o.patientId}|${o.doneAt ? dateOf(o.doneAt) : ''}` : o.patientId
    let g = byKey.get(key)
    if (!g) {
      g = { key, patient: db.patients.find((p) => p.id === o.patientId), orders: [] }
      byKey.set(key, g)
      groups.push(g)
    }
    g.orders.push(o)
  }

  const counts = (list: Order[]) => (c: ServiceCategory) => list.filter((o) => o.category === c).length
  const catItems = categories.length > 1 ? categories : []

  return (
    <div className="space-y-5">
      <PageHeader icon={icon} title={title} subtitle={subtitle} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={tr('Navbatda', 'В очереди')} value={queue.filter((o) => o.status === 'queued').length} icon={Hourglass} />
        <StatTile label={tr('Jarayonda', 'В работе')} value={queue.filter((o) => o.status === 'in_progress').length} icon={FlaskConical} accent="navy" />
        <StatTile
          label={tr('Bugun tayyor', 'Готово сегодня')}
          value={doneToday.length}
          hint={catItems.length ? catItems.map((c) => `${categoryLabel(tr, c)}: ${counts(doneToday)(c)}`).join(' · ') : undefined}
          icon={CheckCircle2}
          accent="aqua"
        />
        <StatTile
          label={tr('Statsionar bemorlar', 'Стационарные')}
          value={queue.filter((o) => o.stayId).length}
          hint={tr('navbatdagi yo‘llanmalar', 'направлений в очереди')}
          icon={BedDouble}
          accent="amber"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs<View>
          value={view}
          onChange={setView}
          items={[
            { id: 'queue', label: tr('Navbat', 'Очередь'), icon: Hourglass, count: queue.length },
            { id: 'done', label: tr('Tayyor natijalar', 'Готовые'), icon: CheckCircle2 },
            { id: 'unpaid', label: tr("To'lov kutilmoqda", 'Ожидают оплаты'), icon: Wallet, count: unpaid.length },
          ]}
        />
        {catItems.length > 0 && (
          <Tabs<ServiceCategory | 'all'>
            size="sm"
            value={cat}
            onChange={setCat}
            items={[{ id: 'all', label: tr('Hammasi', 'Все') }, ...catItems.map((c) => ({ id: c, label: categoryLabel(tr, c), count: counts(source)(c) }))]}
          />
        )}
        {showPeriod && (
          <Tabs<Period>
            size="sm"
            value={period}
            onChange={setPeriod}
            items={[
              { id: 'all', label: tr('Barcha kunlar', 'Все дни'), count: base.length },
              { id: 'today', label: tr('Bugungi', 'Сегодня'), icon: CalendarDays, count: createdToday.length },
            ]}
          />
        )}
        <div className="flex-1" />
        {view === 'done' && (
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setDate(addDays(date, -1))}>
              ‹
            </Button>
            <label className="relative">
              <CalendarDays size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-brand-500" />
              <input type="date" className="input input-sm w-40 pl-8" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
            </label>
            <Button size="sm" variant="ghost" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
              ›
            </Button>
            {date !== today && (
              <Button size="sm" variant="soft" icon={RotateCcw} onClick={() => setDate(today)}>
                {tr('Bugun', 'Сегодня')}
              </Button>
            )}
          </div>
        )}
        <SearchInput className="w-full sm:w-72" value={q} onChange={setQ} placeholder={tr('Bemor, karta №, tahlil…', 'Пациент, № карты, анализ…')} />
      </div>

      {view === 'done' && <div className="-mt-2 text-sm font-medium text-slate-500">{fmtDateLong(date, lang, true)}</div>}

      {!groups.length ? (
        <Card>
          <EmptyState
            icon={view === 'done' ? CheckCircle2 : view === 'unpaid' ? Wallet : Hourglass}
            title={
              view === 'queue'
                ? tr("Navbat bo'sh", 'Очередь пуста')
                : view === 'done'
                  ? tr("Bu kunda tayyor natija yo'q", 'Нет готовых результатов за этот день')
                  : tr("To'lov kutayotgan yo'llanma yo'q", 'Нет направлений, ожидающих оплаты')
            }
            text={
              view === 'queue'
                ? tr("Kassada to'langan yoki statsionar bemorlarning yo'llanmalari shu yerda paydo bo'ladi", 'Здесь появятся оплаченные направления и направления стационарных пациентов')
                : undefined
            }
          />
        </Card>
      ) : (
        // ustunlar (NYFF kabi): har bir karta o'z ustunidagi oldingisining tagidan boshlanadi — qo'shni karta uzun bo'lsa
        // ham cho'zilmaydi va tagida bo'sh joy qolmaydi; tartib — chap ustun yuqoridan pastga, keyin o'ng ustun
        <div className="gap-3 xl:columns-2">
          {groups.map((g) => {
            const p = g.patient
            const place = stayPlace(db, g.orders[0], tr)
            const ready = g.orders.filter((o) => o.status === 'done')
            return (
              <Card key={g.key} className="mb-3 break-inside-avoid overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-sky-soft/60 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-brand-950">{p ? patientName(p) : '—'}</div>
                    {p && (
                      <div className="mt-0.5 text-xs text-slate-500">
                        №{p.cardNo} · {ageLabel(tr, ageYears(p.birthDate))} · {sexLabel(tr, p.sex)} · {fmtDate(p.birthDate)}
                      </div>
                    )}
                  </div>
                  {place && (
                    <Badge tone="violet" icon={BedDouble}>
                      {place}
                    </Badge>
                  )}
                  {view === 'done' && ready.length > 1 && (
                    <Button size="sm" variant="secondary" icon={Printer} onClick={() => window.open(printPath(ready), '_blank')}>
                      {tr('Hammasini chop etish', 'Печать всех')}
                    </Button>
                  )}
                </div>
                <ul className="divide-y divide-slate-100">
                  {g.orders.map((o) => {
                    const by = db.staff.find((s) => s.id === o.orderedBy)
                    return (
                      <li key={o.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3', o.status === 'in_progress' && 'bg-brand-50/40')}>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-400 tabular-nums">№{o.no}</span>
                            <span className="font-medium text-slate-800">{loc(o.title)}</span>
                            {catItems.length > 0 && <Badge tone="blue">{categoryLabel(tr, o.category)}</Badge>}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock size={12} /> {fmtDate(o.createdAt)} {fmtTime(o.createdAt)}
                            </span>
                            <span>
                              {by?.role === 'doctor' ? tr(`Yo'llagan: ${staffName(by)}`, `Направил: ${staffName(by)}`) : tr('Qabulxonadan', 'Из регистратуры')}
                            </span>
                            {o.status === 'done' && o.doneAt && (
                              <span className="tabular-nums">
                                {tr('Tayyor', 'Готово')}: {fmtTime(o.doneAt)}
                              </span>
                            )}
                            {o.billing === 'stay' && <span className="text-violet-600">{tr('statsionar hisobiga', 'за счёт стационара')}</span>}
                          </div>
                          {o.note && <div className="mt-1 text-xs text-amber-700">{o.note}</div>}
                        </div>
                        <OrderStatusBadge status={o.status} />
                        <div className="flex items-center gap-1.5">
                          {o.status === 'queued' && (
                            <Button size="sm" variant="soft" icon={Play} loading={busy && startingId === o.id} disabled={busy} onClick={() => void start(o)}>
                              {startLabel}
                            </Button>
                          )}
                          {(o.status === 'queued' || o.status === 'in_progress') && (
                            <Button size="sm" variant="primary" icon={PenLine} onClick={() => navigate(openPath(o))}>
                              {resultLabel}
                            </Button>
                          )}
                          {o.status === 'done' && (
                            <>
                              <Button size="sm" variant="ghost" icon={PenLine} onClick={() => navigate(openPath(o))}>
                                {tr('Tahrirlash', 'Изменить')}
                              </Button>
                              <Button size="sm" variant="secondary" icon={Printer} title={tr('Chop etish', 'Печать')} onClick={() => window.open(printPath([o]), '_blank')} />
                            </>
                          )}
                          {o.status === 'unpaid' && <span className="text-xs text-amber-600">{tr("Avval kassada to'lanadi", 'Сначала оплата в кассе')}</span>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
