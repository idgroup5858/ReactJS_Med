import { Accessibility, AlertTriangle, BedDouble, BedSingle, Building2, LogIn, LogOut, Siren, Sun, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useMe } from '@/app/session'
import { useNow } from '@/app/useNow'
import { cx } from '@/components/ui/cx'
import { EmptyState, PageHeader, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { occupancyStats, roomBeds, tasksForDate } from '@/domain/clinic'
import { dateOf, toISODate } from '@/domain/dates'
import { useLoc, useTr } from '@/i18n'
import { RoomCard, type StayTaskSummary } from './RoomCard'

/** Palatalar xaritasi: qavatlar bo'yicha palatalar, o'rinlar va ulardagi bemorlar. */
export default function WardMapPage() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const now = useNow(60_000)
  const today = toISODate(now)

  const [floorTab, setFloorTab] = useState('all')
  const [onlyFree, setOnlyFree] = useState(false)
  const [typeId, setTypeId] = useState('')

  const occ = occupancyStats(db)
  const admittedToday = db.stays.filter((s) => dateOf(s.admittedAt) === today).length
  const dischargedToday = db.stays.filter((s) => s.dischargedAt && dateOf(s.dischargedAt) === today).length

  // bugungi vazifalar — bemor (stay) bo'yicha
  const taskByStay = useMemo(() => {
    const map = new Map<string, StayTaskSummary>()
    for (const t of tasksForDate(db, today, now)) {
      const s = map.get(t.stay.id) ?? { total: 0, marked: 0, overdue: 0 }
      s.total++
      if (t.mark) s.marked++
      if (t.overdue) s.overdue++
      map.set(t.stay.id, s)
    }
    return map
  }, [db, today, now])

  const floors = useMemo(() => [...db.floors].sort((a, b) => a.number - b.number), [db.floors])
  const typeById = useMemo(() => new Map(db.roomTypes.map((t) => [t.id, t])), [db.roomTypes])

  const sections = floors
    .filter((f) => floorTab === 'all' || f.id === floorTab)
    .map((floor) => {
      const all = db.rooms
        .filter((r) => r.active && r.floorId === floor.id)
        .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
        .map((room) => ({ room, beds: roomBeds(db, room) }))
      const cap = all.reduce((s, x) => s + x.room.capacity, 0)
      const busy = all.reduce((s, x) => s + x.beds.filter((b) => b.stay).length, 0)
      const rooms = all.filter((x) => (!typeId || x.room.roomTypeId === typeId) && (!onlyFree || x.beds.some((b) => !b.stay)))
      return { floor, rooms, cap, busy }
    })

  const floorTabs = [
    { id: 'all', label: tr('Barcha qavatlar', 'Все этажи') },
    ...floors.map((f) => {
      const free = db.rooms
        .filter((r) => r.active && r.floorId === f.id)
        .reduce((s, r) => s + roomBeds(db, r).filter((b) => !b.stay).length, 0)
      return { id: f.id, label: loc(f.name) || tr(`${f.number}-qavat`, `${f.number} этаж`), count: free }
    }),
  ]
  const shown = sections.reduce((s, x) => s + x.rooms.length, 0)

  return (
    <div>
      <PageHeader
        icon={Building2}
        title={tr('Palatalar xaritasi', 'Карта палат')}
        subtitle={tr("Qaysi bemor qaysi palatada — real vaqtda", 'Кто в какой палате — в реальном времени')}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label={tr("Jami o'rin", 'Всего коек')} value={occ.total} icon={BedDouble} accent="brand" />
        <StatTile
          label={tr('Band', 'Занято')}
          value={occ.occupied}
          hint={occ.total ? `${Math.round((occ.occupied / occ.total) * 100)}%` : undefined}
          icon={Users}
          accent="navy"
        />
        <StatTile label={tr("Bo'sh", 'Свободно')} value={occ.free} icon={BedSingle} accent="aqua" />
        <StatTile label={tr('Bugun yotqizildi', 'Поступили сегодня')} value={admittedToday} icon={LogIn} accent="brand" />
        <StatTile
          label={tr('Bugun chiqarildi', 'Выписаны сегодня')}
          value={dischargedToday}
          icon={LogOut}
          accent="amber"
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Tabs items={floorTabs} value={floorTab} onChange={setFloorTab} />
        <div className="flex flex-1 flex-wrap items-center gap-3 lg:justify-end">
          <select className="input w-auto min-w-52" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            <option value="">{tr('Barcha palata turlari', 'Все типы палат')}</option>
            {db.roomTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {loc(t.name)}
              </option>
            ))}
          </select>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-600 select-none">
            <input type="checkbox" className="size-4 accent-brand-600" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
            {tr("Faqat bo'sh o'rinli", 'Только со свободными')}
          </label>
        </div>
      </div>

      {/* legenda */}
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded bg-white ring-1 ring-slate-300" /> {tr("Band o'rin", 'Занятая койка')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded border-2 border-dashed border-slate-300" /> {tr("Bo'sh o'rin", 'Свободная койка')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded bg-white ring-2 ring-brand-400" /> {tr('Mening bemorim', 'Мой пациент')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sun size={13} className="text-aqua-600" /> {tr('Kunduzgi statsionar', 'Дневной стационар')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Siren size={13} className="text-rose-500" /> {tr('Shoshilinch', 'Экстренно')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Users size={13} className="text-brand-500" /> {tr('Qarovchi bilan', 'С сопровождающим')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Accessibility size={13} className="text-amber-600" /> {tr('Aravacha / zambil', 'Кресло / носилки')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-6 rounded-full bg-sky-ramp" /> {tr('Bugungi muolajalar', 'Процедуры за сегодня')}
          <AlertTriangle size={12} className="ml-1 text-rose-600" /> {tr('kechikkan', 'просрочено')}
        </span>
      </div>

      {shown === 0 ? (
        <div className="card">
          <EmptyState icon={BedDouble} title={tr('Mos palata topilmadi', 'Подходящих палат нет')} />
        </div>
      ) : (
        <div className="space-y-8">
          {sections
            .filter((s) => s.rooms.length > 0)
            .map(({ floor, rooms, cap, busy }) => (
              <section key={floor.id}>
                <div className="mb-3 flex items-center gap-3">
                  <div className="grid size-9 place-items-center rounded-xl bg-brand-100 text-[15px] font-bold text-brand-700">{floor.number}</div>
                  <div className="text-[16px] font-bold text-brand-950">{loc(floor.name) || tr(`${floor.number}-qavat`, `${floor.number} этаж`)}</div>
                  <div className="text-[13px] text-slate-500 tabular-nums">
                    {tr(`${busy}/${cap} band · ${cap - busy} bo'sh`, `${busy}/${cap} занято · ${cap - busy} свободно`)}
                  </div>
                  <div className="h-px flex-1 bg-gradient-to-r from-brand-200 to-transparent" />
                </div>
                <div className={cx('grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4')}>
                  {rooms.map(({ room, beds }) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      type={typeById.get(room.roomTypeId)}
                      beds={beds}
                      staff={db.staff}
                      taskByStay={taskByStay}
                      meId={me.id}
                    />
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}
    </div>
  )
}
