import { AlertTriangle, Ban, CheckCircle2, ClipboardList, Clock, ListChecks, SearchX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNow } from '@/app/useNow'
import { useMe } from '@/app/session'
import { Badge } from '@/components/ui/Badge'
import { cx } from '@/components/ui/cx'
import { EmptyState, PageHeader, SearchInput, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { openShift, taskStats, tasksForDate, type NurseTask } from '@/domain/clinic'
import { addDays, clinicParts, toISODate } from '@/domain/dates'
import { fmtDate, fmtDateLong, norm, patientName } from '@/domain/format'
import { useLang, useLoc, useTr } from '@/i18n'
import { ShiftCard } from './ShiftCard'
import { TaskCard } from './TaskCard'

type Day = 'yesterday' | 'today' | 'tomorrow'
type Filter = 'all' | 'pending' | 'overdue' | 'done'

const pad = (n: number) => String(n).padStart(2, '0')
const toMin = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** Hamshira: smena + barcha qavatlardagi shu kungi vazifalar (vaqt bo'yicha guruhlangan). */
export default function NurseTasksPage() {
  const tr = useTr()
  const loc = useLoc()
  const lang = useLang()
  const db = useDb()
  const me = useMe()
  const now = useNow(30_000)
  const today = toISODate(now)

  const [day, setDay] = useState<Day>('today')
  const [filter, setFilter] = useState<Filter>('all')
  const [floorId, setFloorId] = useState('')
  const [q, setQ] = useState('')

  const date = day === 'today' ? today : addDays(today, day === 'yesterday' ? -1 : 1)
  const shift = openShift(db, me.id)
  const canMark = date === today && !!shift
  const lockReason =
    date < today
      ? tr("O'tgan kun — faqat ko'rish", 'Прошедший день — только просмотр')
      : date > today
        ? tr('Ertangi vazifa — hali belgilab bo‘lmaydi', 'Завтрашняя задача — пока нельзя отметить')
        : tr('Belgilash uchun smenani oching', 'Откройте смену, чтобы отмечать')

  const todayTasks = useMemo(() => tasksForDate(db, today, now), [db, today, now])
  const todayStats = useMemo(() => taskStats(todayTasks), [todayTasks])
  const tasks = useMemo(() => (date === today ? todayTasks : tasksForDate(db, date, now)), [db, date, today, todayTasks, now])
  const stats = date === today ? todayStats : taskStats(tasks)

  const floors = useMemo(() => [...db.floors].sort((a, b) => a.number - b.number), [db.floors])

  // qavat + qidiruv (tab sonlari shundan keyin hisoblanadi)
  const scoped = useMemo(() => {
    const nq = norm(q)
    return tasks.filter((t) => {
      if (floorId && t.room?.floorId !== floorId) return false
      if (!nq) return true
      return norm(`${patientName(t.patient)} ${t.rx.drug} ${t.room?.number ?? ''}`).includes(nq)
    })
  }, [tasks, floorId, q])

  const counts = {
    all: scoped.length,
    pending: scoped.filter((t) => !t.mark).length,
    overdue: scoped.filter((t) => t.overdue).length,
    done: scoped.filter((t) => t.mark?.status === 'done').length,
  }
  const visible = scoped.filter((t) =>
    filter === 'pending' ? !t.mark : filter === 'overdue' ? t.overdue : filter === 'done' ? t.mark?.status === 'done' : true,
  )

  // vaqt bo'yicha guruhlar
  const groups = useMemo(() => {
    const map = new Map<string, NurseTask[]>()
    for (const t of visible) {
      const list = map.get(t.time)
      if (list) list.push(t)
      else map.set(t.time, [t])
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [visible])

  // "hozir" / "keyingi" — faqat bugun uchun (barcha vazifalar vaqtlari bo'yicha, filtrdan qat'i nazar)
  const clock = clinicParts(now)
  const nowM = clock.hh * 60 + clock.mm
  const slots = [...new Set(tasks.map((t) => t.time))].sort()
  const currentSlot = date === today ? [...slots].reverse().find((s) => toMin(s) <= nowM && nowM - toMin(s) < 60) : undefined
  const nextSlot = date === today ? slots.find((s) => toMin(s) > nowM) : undefined

  const dayTabs = [
    { id: 'yesterday' as const, label: `${tr('Kecha', 'Вчера')} · ${fmtDate(addDays(today, -1)).slice(0, 5)}` },
    { id: 'today' as const, label: `${tr('Bugun', 'Сегодня')} · ${fmtDate(today).slice(0, 5)}` },
    { id: 'tomorrow' as const, label: `${tr('Ertaga', 'Завтра')} · ${fmtDate(addDays(today, 1)).slice(0, 5)}` },
  ]

  return (
    <div>
      <PageHeader
        icon={ClipboardList}
        title={tr('Hamshira vazifalari', 'Задачи медсестры')}
        subtitle={`${fmtDateLong(date, lang, true)} · ${tr('barcha qavatlar', 'все этажи')} · ${pad(clock.hh)}:${pad(clock.mm)}`}
        actions={<Tabs items={dayTabs} value={day} onChange={setDay} />}
      />

      <ShiftCard db={db} me={me} shift={shift} now={now} todayTasks={todayTasks} todayStats={todayStats} />

      <div className="mb-5 hidden gap-3 sm:grid sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label={tr('Jami vazifa', 'Всего задач')} value={stats.total} icon={ListChecks} accent="brand" />
        <StatTile
          label={tr('Bajarildi', 'Выполнено')}
          value={stats.done}
          hint={stats.total ? `${Math.round((stats.done / stats.total) * 100)}%` : undefined}
          icon={CheckCircle2}
          accent="aqua"
        />
        <StatTile label={tr('Kutilmoqda', 'Ожидают')} value={stats.pending} icon={Clock} accent="navy" />
        <StatTile label={tr('Kechikkan', 'Просрочено')} value={stats.overdue} icon={AlertTriangle} accent="red" />
        <StatTile
          label={tr('Rad etildi', 'Отказ')}
          value={stats.refused}
          hint={stats.skipped ? tr(`+${stats.skipped} o‘tkazildi`, `+${stats.skipped} пропущено`) : undefined}
          icon={Ban}
          accent="amber"
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {/* filtrlar (telefonda statistika o'rniga — sonlar tablarda bor) */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Tabs
          items={[
            { id: 'all', label: tr('Hammasi', 'Все'), count: counts.all },
            { id: 'pending', label: tr('Kutilmoqda', 'Ожидают'), count: counts.pending },
            { id: 'overdue', label: tr('Kechikkan', 'Просрочено'), count: counts.overdue },
            { id: 'done', label: tr('Bajarildi', 'Выполнено'), count: counts.done },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <select className="input sm:w-48" value={floorId} onChange={(e) => setFloorId(e.target.value)}>
            <option value="">{tr('Barcha qavatlar', 'Все этажи')}</option>
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {loc(f.name) || tr(`${f.number}-qavat`, `${f.number} этаж`)}
              </option>
            ))}
          </select>
          <SearchInput value={q} onChange={setQ} placeholder={tr('Bemor, dori yoki palata…', 'Пациент, препарат или палата…')} className="flex-1" />
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title={tr('Bu kunga vazifalar yo‘q', 'На этот день задач нет')}
            text={tr('Statsionar bemorlarga vrach tayinlov yozganda vazifalar shu yerda paydo bo‘ladi.', 'Задачи появятся здесь, когда врач назначит лечение стационарным пациентам.')}
          />
        </div>
      ) : groups.length === 0 ? (
        <div className="card">
          <EmptyState icon={SearchX} title={tr('Filtr bo‘yicha topilmadi', 'По фильтру ничего не найдено')} />
        </div>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          {groups.map(([time, list]) => {
            const isNow = time === currentSlot
            const isNext = time === nextSlot
            const marked = list.filter((t) => t.mark).length
            const late = list.filter((t) => t.overdue).length
            return (
              <section key={time}>
                <div
                  className={cx(
                    'sticky top-[3.625rem] z-[5] -mx-1 mb-2 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 backdrop-blur',
                    isNow ? 'bg-brand-100/95 text-brand-800 ring-2 ring-brand-300' : 'bg-white/85 text-brand-950 ring-1 ring-slate-200/70',
                  )}
                >
                  <Clock size={17} className={isNow ? 'text-brand-600' : 'text-brand-500'} />
                  <span className="text-[15px] font-bold tabular-nums">{time}</span>
                  <span className={cx('text-[13px]', isNow ? 'text-brand-700/80' : 'text-slate-500')}>· {tr(`${list.length} ta`, `${list.length} шт.`)}</span>
                  {isNow && <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold text-brand-700">{tr('hozir', 'сейчас')}</span>}
                  {isNext && (
                    <Badge tone="blue" icon={Clock}>
                      {tr('keyingi', 'следующее')}
                    </Badge>
                  )}
                  {late > 0 && !isNow && (
                    <Badge tone="red" icon={AlertTriangle}>
                      {tr(`${late} kechikkan`, `${late} просрочено`)}
                    </Badge>
                  )}
                  <span className={cx('ml-auto text-[12.5px] font-semibold tabular-nums', isNow ? 'text-white' : 'text-slate-500')}>
                    {marked}/{list.length} {tr('belgilangan', 'отмечено')}
                  </span>
                </div>
                <div className="grid gap-3 2xl:grid-cols-2">
                  {list.map((t) => (
                    <TaskCard key={t.key} task={t} me={me} staff={db.staff} canMark={canMark} lockReason={lockReason} now={now} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
