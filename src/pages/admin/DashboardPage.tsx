import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  ArrowRight,
  BedDouble,
  Building2,
  ChartColumn,
  ClipboardCheck,
  ClipboardPlus,
  FlaskConical,
  HandCoins,
  HandHeart,
  Layers,
  ListChecks,
  LogIn,
  LogOut,
  Stethoscope,
  Syringe,
  Timer,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useMe } from '@/app/session'
import { useNow } from '@/app/useNow'
import { BarChart } from '@/components/charts/BarChart'
import { fmtCompact } from '@/components/charts/format'
import { HBarList } from '@/components/charts/HBarList'
import { Meter } from '@/components/charts/Meter'
import { ViewToggle, type ChartView } from '@/components/charts/ViewToggle'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Avatar, EmptyState, StatTile } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { categoryOrder, isBuiltinCategory } from '@/domain/categories'
import { monthOf, monthRange, occupancyStats, payrollMonth, tasksForDate, taskStats, unpaidItems } from '@/domain/clinic'
import { addDays, dateOf, toISODate } from '@/domain/dates'
import { fmtDateLong, fmtDateTime, fmtMoney, fmtSum, fmtTime, patientShort, staffName } from '@/domain/format'
import { categoryLabel, monthTitle, payMethodLabel } from '@/domain/labels'
import type { BuiltinCategory, ServiceCategory } from '@/domain/types'
import { useLang, useLoc, useTr } from '@/i18n'
import { Money } from './shared/Money'
import { doctorStats, floorOccupancy, recentFeed, revenueByCategory, revenueByDay, revenueKeyLabel, revenueTotal } from './reports/stats'

const CATEGORY_ICON: Record<BuiltinCategory, LucideIcon> = {
  lab: FlaskConical,
  ifa: FlaskConical,
  uzi: Activity,
  ekg: Activity,
  physio: HandHeart,
  massage: HandHeart,
}

/** Qo'shilgan toifalar — umumiy belgi. */
const categoryIcon = (c: ServiceCategory): LucideIcon => (isBuiltinCategory(c) ? CATEGORY_ICON[c] : ClipboardCheck)

export default function DashboardPage() {
  const tr = useTr()
  const lang = useLang()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const now = useNow(60_000)
  const today = toISODate(now)
  const [view, setView] = useState<ChartView>('chart')

  const d = useMemo(() => {
    const todayP = { from: today, to: today }
    const yesterday = addDays(today, -1)
    const visits = db.visits.filter((v) => v.date === today && v.status !== 'cancelled')
    const unpaid = unpaidItems(db)
    const month = monthOf(today)
    const days14 = revenueByDay(db, { from: addDays(today, -13), to: today })
    return {
      revToday: revenueTotal(db, todayP),
      payCountToday: db.payments.filter((p) => dateOf(p.createdAt) === today).length,
      revYesterday: revenueTotal(db, { from: yesterday, to: yesterday }),
      visitsTotal: visits.length,
      visitsDone: visits.filter((v) => v.status === 'done').length,
      visitsWaiting: visits.filter((v) => v.status === 'waiting' && v.payment !== 'unpaid').length,
      occ: occupancyStats(db),
      unpaidSum: unpaid.reduce((s, i) => s + i.amount, 0),
      unpaidPatients: new Set(unpaid.map((i) => i.patientId)).size,
      tasks: taskStats(tasksForDate(db, today, now)),
      days14,
      total14: days14.reduce((s, x) => s + x.amount, 0),
      month,
      byCat: revenueByCategory(db, { from: monthRange(month).from, to: today }),
      doctors: doctorStats(db, todayP)
        .filter((r) => r.doctor.active)
        .sort((a, b) => b.visits - a.visits || b.revenue - a.revenue),
      floors: floorOccupancy(db),
      feed: recentFeed(db, 9),
      queues: categoryOrder(db, true).map((c) => ({
        category: c,
        queued: db.orders.filter((o) => o.category === c && o.status === 'queued').length,
        inProgress: db.orders.filter((o) => o.category === c && o.status === 'in_progress').length,
      })),
      unsettled: db.stays.filter((s) => s.status === 'discharged' && !s.settled).length,
      openShifts: db.shifts.filter((s) => !s.closedAt),
      payrollTotal: payrollMonth(db, month).reduce((s, r) => s + r.amount, 0),
    }
  }, [db, today, now])

  const firstName = me.fullName.split(/\s+/)[1] ?? me.fullName
  const monthTotal = d.byCat.reduce((s, x) => s + x.amount, 0)
  const docTotals = d.doctors.reduce(
    (s, r) => ({ waiting: s.waiting + r.waiting + r.inProgress, done: s.done + r.done, visits: s.visits + r.visits, revenue: s.revenue + r.revenue }),
    { waiting: 0, done: 0, visits: 0, revenue: 0 },
  )

  const quick: { to: string; label: string; icon: LucideIcon }[] = [
    { to: '/reception', label: tr('Qabulxona', 'Регистратура'), icon: ClipboardPlus },
    { to: '/cashier', label: tr('Kassa', 'Касса'), icon: Wallet },
    { to: '/inpatients', label: tr('Statsionar', 'Стационар'), icon: BedDouble },
    { to: '/wards', label: tr('Palatalar', 'Палаты'), icon: Building2 },
    { to: '/admin/reports', label: tr('Hisobotlar', 'Отчёты'), icon: ChartColumn },
  ]

  return (
    <div>
      {/* ─── salom ─── */}
      <div className="relative mb-5 overflow-hidden rounded-xl bg-hero px-6 py-6 text-white shadow-pop sm:px-8">
        <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -right-4 -bottom-28 size-56 rounded-full bg-aqua-300/20" />
        <div className="relative flex flex-wrap items-end gap-5">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-white/75">
              {fmtDateLong(today, lang, true)} · {fmtTime(now.toISOString())}
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-[27px]">
              {tr('Xush kelibsiz', 'Добро пожаловать')}, {firstName}!
            </h1>
            <div className="mt-1 text-sm text-white/80">
              {db.settings.name} — {tr('klinika bugun qanday ishlayapti', 'как работает клиника сегодня')}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {quick.map((q) => (
              <Link
                key={q.to}
                to={q.to}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[13px] font-semibold text-white ring-1 ring-white/25 transition ring-inset hover:bg-white/25"
              >
                <q.icon size={15} />
                {q.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* ─── asosiy ko'rsatkichlar ─── */}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          label={tr('Bugungi tushum', 'Выручка сегодня')}
          value={<Money n={d.revToday} />}
          hint={`${d.payCountToday} ${tr("ta to'lov", 'оплат')} · ${tr('kecha', 'вчера')}: ${fmtCompact(d.revYesterday, tr)}`}
          icon={Wallet}
        />
        <StatTile
          label={tr('Bugungi qabullar', 'Приёмы сегодня')}
          value={`${d.visitsDone} / ${d.visitsTotal}`}
          hint={`${tr('qabul qilindi', 'принято')} · ${tr('navbatda', 'в очереди')}: ${d.visitsWaiting}`}
          icon={Stethoscope}
          accent="aqua"
        />
        <StatTile
          label={tr('Statsionarda', 'В стационаре')}
          value={`${d.occ.occupied} / ${d.occ.total}`}
          hint={`${tr("bo'sh o'rin", 'свободно мест')}: ${d.occ.free} · ${d.occ.total ? Math.round((d.occ.occupied / d.occ.total) * 100) : 0}%`}
          icon={BedDouble}
          accent="navy"
        />
        <StatTile
          label={tr('Kassada kutilmoqda', 'Ожидает оплаты')}
          value={<Money n={d.unpaidSum} />}
          hint={`${d.unpaidPatients} ${tr('bemor', 'пациент(ов)')}`}
          icon={Timer}
          accent={d.unpaidSum > 0 ? 'amber' : 'brand'}
        />
        <StatTile
          label={tr('Hamshira vazifalari bugun', 'Задачи медсестёр сегодня')}
          value={`${d.tasks.done} / ${d.tasks.total}`}
          hint={d.tasks.overdue > 0 ? `${tr('kechikkan', 'просрочено')}: ${d.tasks.overdue}` : tr("kechikkan yo'q", 'просроченных нет')}
          icon={Syringe}
          accent={d.tasks.overdue > 0 ? 'red' : 'aqua'}
        />
        <Link to="/admin/payroll" className="block rounded-2xl transition hover:-translate-y-0.5" title={tr('Ulush va oylik', 'Доля и зарплата')}>
          <StatTile
            className="h-full"
            label={`${tr('Vrachlar ulushi', 'Доля врачей')} · ${monthTitle(tr, d.month)}`}
            value={<Money n={d.payrollTotal} />}
            hint={
              <span className="inline-flex items-center gap-1">
                {tr('oylik hisobi', 'расчёт зарплаты')} <ArrowRight size={12} />
              </span>
            }
            icon={HandCoins}
            accent="navy"
          />
        </Link>
      </div>

      {/* ─── tushum ─── */}
      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            icon={ChartColumn}
            title={tr('Tushum — oxirgi 14 kun', 'Выручка — последние 14 дней')}
            subtitle={`${tr('Jami', 'Итого')}: ${fmtSum(d.total14, lang)}`}
            actions={<ViewToggle value={view} onChange={setView} />}
          />
          <CardBody>
            {view === 'chart' ? (
              <BarChart
                data={d.days14.map((x) => ({ key: x.date, label: `${x.date.slice(8, 10)}.${x.date.slice(5, 7)}`, value: x.amount, title: fmtDateLong(x.date, lang, true) }))}
                format={(v) => fmtSum(v, lang)}
                axisFormat={(v) => fmtCompact(v, tr)}
                ariaLabel={tr('Kunlik tushum grafigi', 'График дневной выручки')}
                emptyText={tr("Bu davrda to'lov yo'q", 'Нет оплат за период')}
              />
            ) : (
              <div className="max-h-[258px] overflow-y-auto rounded-xl border border-slate-100">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tr('Sana', 'Дата')}</th>
                      <th className="text-right">{tr("To'lovlar", 'Оплат')}</th>
                      <th className="text-right">{tr('Summa', 'Сумма')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...d.days14].reverse().map((x) => (
                      <tr key={x.date}>
                        <td>{fmtDateLong(x.date, lang, true)}</td>
                        <td className="text-right tabular-nums">{x.count}</td>
                        <td className="text-right font-semibold tabular-nums">{fmtMoney(x.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon={Layers}
            title={tr("Bo'limlar bo'yicha tushum", 'Выручка по разделам')}
            subtitle={`${monthTitle(tr, d.month)} · ${fmtSum(monthTotal, lang)}`}
          />
          <CardBody>
            <HBarList
              items={d.byCat.map((x) => ({ key: x.key, label: revenueKeyLabel(tr, x.key), value: x.amount }))}
              format={(v) => fmtCompact(v, tr)}
              emptyText={tr("Bu oy to'lov yo'q", 'В этом месяце оплат нет')}
            />
          </CardBody>
        </Card>
      </div>

      {/* ─── vrachlar va qavatlar ─── */}
      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader icon={Stethoscope} title={tr('Vrachlar — bugun', 'Врачи — сегодня')} subtitle={tr("Navbat, qabul va ko'rik tushumi", 'Очередь, приёмы и выручка за приём')} />
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Vrach', 'Врач')}</th>
                  <th className="text-right">{tr('Navbatda', 'В очереди')}</th>
                  <th className="text-right">{tr('Qabul qilindi', 'Принято')}</th>
                  <th className="text-right">{tr('Jami', 'Всего')}</th>
                  <th className="text-right">{tr('Tushum', 'Выручка')}</th>
                </tr>
              </thead>
              <tbody>
                {d.doctors.map((r) => (
                  <tr key={r.doctor.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={r.doctor.fullName} size={30} />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800">{staffName(r.doctor)}</div>
                          <div className="truncate text-xs text-slate-500">
                            {loc(r.doctor.specialty)}
                            {r.doctor.cabinet ? ` · ${r.doctor.cabinet}-${tr('xona', 'каб.')}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="text-right tabular-nums">{r.waiting + r.inProgress > 0 ? <Badge tone="amber">{r.waiting + r.inProgress}</Badge> : <span className="text-slate-400">0</span>}</td>
                    <td className="text-right font-semibold text-slate-800 tabular-nums">{r.done}</td>
                    <td className="text-right text-slate-600 tabular-nums">{r.visits}</td>
                    <td className="text-right font-semibold text-slate-800 tabular-nums">{fmtMoney(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/80 font-semibold text-slate-800">
                  <td className="px-3 py-2.5">{tr('Jami', 'Итого')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{docTotals.waiting}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{docTotals.done}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{docTotals.visits}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmtMoney(docTotals.revenue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={Building2}
            title={tr('Qavatlar bandligi', 'Загрузка этажей')}
            subtitle={tr("Band o'rinlar / jami o'rinlar", 'Занято / всего мест')}
            actions={
              <Link to="/wards" className="text-xs font-semibold text-brand-600 hover:text-brand-800">
                {tr('Xarita', 'Карта')} →
              </Link>
            }
          />
          <CardBody className="space-y-5">
            {d.floors.map((f) => (
              <Meter
                key={f.floor.id}
                label={`${loc(f.floor.name)} · ${f.rooms} ${tr('palata', 'палат')}`}
                value={f.occupied}
                max={f.capacity}
                stateText={f.occupied >= f.capacity ? tr("bo'sh joy yo'q", 'мест нет') : `${tr("bo'sh", 'свободно')}: ${f.capacity - f.occupied}`}
              />
            ))}
            <div className="rounded-xl bg-sky-soft px-4 py-3 text-[13px] text-slate-600">
              {tr('Jami', 'Всего')}: <b className="text-slate-800">{d.occ.occupied}</b> {tr('bemor yotibdi', 'пациентов в стационаре')},{' '}
              <b className="text-slate-800">{d.occ.free}</b> {tr("o'rin bo'sh", 'мест свободно')}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ─── harakatlar va navbatlar ─── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader icon={ListChecks} title={tr("So'nggi harakatlar", 'Последние события')} subtitle={tr("To'lovlar, yotqizish va chiqarish", 'Оплаты, госпитализации и выписки')} />
          {d.feed.length === 0 ? (
            <EmptyState title={tr("Hozircha harakat yo'q", 'Пока событий нет')} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.feed.map((f) => {
                const patient = db.patients.find((p) => p.id === f.patientId)
                const staff = db.staff.find((s) => s.id === f.staffId)
                const meta =
                  f.kind === 'payment'
                    ? {
                        icon: Wallet,
                        chip: 'bg-brand-50 text-brand-600',
                        text: `${f.stay === 'deposit' ? tr("Statsionar oldindan to'lovi", 'Предоплата за стационар') : f.stay ? tr('Statsionar hisob-kitobi', 'Расчёт за стационар') : tr("To'lov", 'Оплата')} · ${payMethodLabel(tr, f.method!)}`,
                      }
                    : f.kind === 'admit'
                      ? { icon: LogIn, chip: 'bg-aqua-50 text-aqua-700', text: `${tr('Statsionarga yotqizildi', 'Госпитализирован(а)')} · ${staffName(staff)}` }
                      : { icon: LogOut, chip: 'bg-slate-100 text-slate-600', text: `${tr('Statsionardan chiqarildi', 'Выписан(а)')} · ${staffName(staff)}` }
                return (
                  <li key={f.id} className="flex items-center gap-3 px-5 py-2.5">
                    <div className={`grid size-8 shrink-0 place-items-center rounded-lg ${meta.chip}`}>
                      <meta.icon size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link to={`/patients/${f.patientId}`} className="truncate text-sm font-medium text-slate-800 hover:text-brand-700">
                        {patientShort(patient)}
                      </Link>
                      <div className="truncate text-xs text-slate-500">{meta.text}</div>
                    </div>
                    {f.amount !== undefined && <div className="text-sm font-semibold text-slate-800 tabular-nums">{fmtMoney(f.amount)}</div>}
                    <div className="w-24 shrink-0 text-right text-xs text-slate-400 tabular-nums">{dateOf(f.at) === today ? fmtTime(f.at) : fmtDateTime(f.at)}</div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon={Activity} title={tr('Hozirgi navbatlar', 'Текущие очереди')} subtitle={tr("Navbatda / bajarilmoqda", 'В очереди / выполняется')} />
          <CardBody className="space-y-1">
            {d.queues.map((q) => {
              const Icon = categoryIcon(q.category)
              return (
                <div key={q.category} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                  <Icon size={16} className="shrink-0 text-brand-500" />
                  <div className="flex-1 text-[13px] text-slate-700">{categoryLabel(tr, q.category)}</div>
                  <span className="text-[13px] text-slate-500 tabular-nums">
                    <b className="text-slate-800">{q.queued}</b> / {q.inProgress}
                  </span>
                </div>
              )
            })}
            <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">{tr('Chiqarilgan, hisob-kitob kutilmoqda', 'Выписаны, ждут расчёта')}</span>
                {d.unsettled > 0 ? <Badge tone="amber">{d.unsettled}</Badge> : <Badge tone="gray">0</Badge>}
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-600">{tr('Smenadagi hamshiralar', 'Медсёстры на смене')}</span>
                <span className="text-right font-medium text-slate-800">
                  {d.openShifts.length ? d.openShifts.map((s) => staffName(db.staff.find((x) => x.id === s.nurseId))).join(', ') : '—'}
                </span>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
