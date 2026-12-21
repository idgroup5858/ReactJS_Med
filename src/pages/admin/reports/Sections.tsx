import {
  Activity,
  BadgePercent,
  BedDouble,
  CalendarRange,
  ChartColumn,
  ChevronRight,
  CircleCheck,
  CircleSlash,
  CreditCard,
  Download,
  FlaskConical,
  Layers,
  Megaphone,
  Receipt,
  SkipForward,
  Stethoscope,
  Syringe,
  Timer,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { BarChart } from '@/components/charts/BarChart'
import { fmtCompact } from '@/components/charts/format'
import { HBarList } from '@/components/charts/HBarList'
import { ViewToggle, type ChartView } from '@/components/charts/ViewToggle'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { Avatar, EmptyState, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { categoryOrder, isBuiltinCategory } from '@/domain/categories'
import { clinicParts } from '@/domain/dates'
import { fmtDateLong, fmtMoney, fmtSum } from '@/domain/format'
import { categoryLabel, outcomeLabel, patientSourceLabel, payMethodLabel } from '@/domain/labels'
import type { ServiceCategory } from '@/domain/types'
import { useLang, useLoc, useTr } from '@/i18n'
import { labGroupName } from '@/pages/lab/labNames'
import { Money } from '../shared/Money'
import { downloadCsv } from './csv'
import { fmtHours, pct } from './period'
import {
  discountStats,
  doctorStats,
  execStats,
  inpatientStats,
  nurseStats,
  paymentsIn,
  previousPeriod,
  revenueByCategory,
  revenueByDay,
  revenueByMethod,
  revenueKeyLabel,
  revenueTotal,
  serviceStats,
  sourceStats,
  type Period,
  type SourceKey,
} from './stats'

const fileSuffix = (p: Period) => (p.from === p.to ? p.from : `${p.from}_${p.to}`)

function CsvButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const tr = useTr()
  return (
    <Button size="sm" icon={Download} onClick={onClick} disabled={disabled} title={tr('CSV (Excel) yuklab olish', 'Скачать CSV (Excel)')}>
      CSV
    </Button>
  )
}

const TotalRow = ({ children }: { children: ReactNode }) => <tr className="bg-slate-50/80 font-semibold text-slate-800 [&>td]:px-3 [&>td]:py-2.5">{children}</tr>

// ─────────────────────────── tushum ───────────────────────────

export function RevenueSection({ period }: { period: Period }) {
  const tr = useTr()
  const lang = useLang()
  const db = useDb()
  const [view, setView] = useState<ChartView>('chart')
  const [catView, setCatView] = useState<ChartView>('chart')

  const d = useMemo(() => {
    const pays = paymentsIn(db, period)
    const total = pays.reduce((s, x) => s + x.amount, 0)
    const prev = revenueTotal(db, previousPeriod(period))
    const days = revenueByDay(db, period)
    let bars = days.map((x) => ({ key: x.date, label: `${x.date.slice(8, 10)}.${x.date.slice(5, 7)}`, value: x.amount, title: fmtDateLong(x.date, lang, true), count: x.count }))
    if (days.length === 1) {
      // bir kun — soatlar bo'yicha
      const hours = Array.from({ length: 14 }, (_, i) => i + 7)
      bars = hours.map((h) => {
        const list = pays.filter((x) => clinicParts(x.createdAt).hh === h)
        return { key: String(h), label: `${h}:00`, value: list.reduce((s, x) => s + x.amount, 0), title: `${h}:00–${h + 1}:00`, count: list.length }
      })
    }
    return {
      total,
      prev,
      count: pays.length,
      stayTotal: pays.filter((x) => x.stayId).reduce((s, x) => s + x.amount, 0),
      bars,
      byCat: revenueByCategory(db, period),
      byMethod: revenueByMethod(db, period),
      discounts: discountStats(db, period),
    }
  }, [db, period, lang])

  const delta = d.prev > 0 ? Math.round(((d.total - d.prev) / d.prev) * 100) : undefined
  const sfx = fileSuffix(period)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label={tr('Jami tushum', 'Итого выручка')}
          value={<Money n={d.total} />}
          hint={
            delta === undefined
              ? tr("Oldingi davrda to'lov yo'q", 'В пред. периоде оплат нет')
              : `${delta > 0 ? '+' : ''}${delta}% ${tr('oldingi davrga nisbatan', 'к пред. периоду')} (${fmtCompact(d.prev, tr)})`
          }
          icon={TrendingUp}
        />
        <StatTile label={tr("To'lovlar soni", 'Количество оплат')} value={d.count} hint={tr('cheklar', 'чеков')} icon={Receipt} accent="aqua" />
        <StatTile label={tr("O'rtacha chek", 'Средний чек')} value={<Money n={d.count ? Math.round(d.total / d.count) : 0} />} icon={Wallet} accent="navy" />
        <StatTile
          label={tr('Statsionar hisob-kitoblari', 'Расчёты за стационар')}
          value={<Money n={d.stayTotal} />}
          hint={`${pct(d.stayTotal, d.total)} ${tr('umumiy tushumdan', 'от общей выручки')}`}
          icon={BedDouble}
        />
      </div>

      <Card>
        <CardHeader
          icon={ChartColumn}
          title={period.from === period.to ?tr("Tushum — soatlar bo'yicha", 'Выручка по часам') : tr("Tushum — kunlar bo'yicha", 'Выручка по дням')}
          subtitle={`${tr('Jami', 'Итого')}: ${fmtSum(d.total, lang)}`}
          actions={
            <>
              <ViewToggle value={view} onChange={setView} />
              <CsvButton
                onClick={() =>
                  downloadCsv(
                    `tushum-kunlik-${sfx}`,
                    [tr('Sana', 'Дата'), tr("To'lovlar", 'Оплат'), tr('Summa', 'Сумма')],
                    d.bars.map((b) => [b.title, b.count, b.value]),
                  )
                }
              />
            </>
          }
        />
        <CardBody>
          {view === 'chart' ? (
            <BarChart
              data={d.bars}
              format={(v) => fmtSum(v, lang)}
              axisFormat={(v) => fmtCompact(v, tr)}
              ariaLabel={tr('Tushum grafigi', 'График выручки')}
              emptyText={tr("Bu davrda to'lov yo'q", 'Нет оплат за период')}
            />
          ) : (
            <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-100">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Davr', 'Период')}</th>
                    <th className="text-right">{tr("To'lovlar", 'Оплат')}</th>
                    <th className="text-right">{tr('Summa', 'Сумма')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.bars.map((b) => (
                    <tr key={b.key}>
                      <td>{b.title}</td>
                      <td className="text-right tabular-nums">{b.count}</td>
                      <td className="text-right font-semibold tabular-nums">{fmtMoney(b.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            icon={Layers}
            title={tr("Bo'limlar bo'yicha", 'По разделам')}
            subtitle={tr("Chek qatorlari: ko'rik, xizmat toifasi, palata", 'Строки чеков: приём, категория услуги, палата')}
            actions={
              <>
                <ViewToggle value={catView} onChange={setCatView} />
                <CsvButton
                  onClick={() =>
                    downloadCsv(
                      `tushum-bolimlar-${sfx}`,
                      [tr("Bo'lim", 'Раздел'), tr('Qatorlar', 'Строк'), tr('Summa', 'Сумма'), tr('Ulush', 'Доля')],
                      d.byCat.map((c) => [revenueKeyLabel(tr, c.key), c.lines, c.amount, pct(c.amount, d.total)]),
                    )
                  }
                />
              </>
            }
          />
          <CardBody>
            {catView === 'chart' ? (
              <HBarList
                items={d.byCat.map((c) => ({ key: c.key, label: revenueKeyLabel(tr, c.key), value: c.amount }))}
                format={(v) => fmtMoney(v)}
                emptyText={tr("Bu davrda to'lov yo'q", 'Нет оплат за период')}
              />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr("Bo'lim", 'Раздел')}</th>
                    <th className="text-right">{tr('Qatorlar', 'Строк')}</th>
                    <th className="text-right">{tr('Summa', 'Сумма')}</th>
                    <th className="text-right">{tr('Ulush', 'Доля')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.byCat.map((c) => (
                    <tr key={c.key}>
                      <td>{revenueKeyLabel(tr, c.key)}</td>
                      <td className="text-right tabular-nums">{c.lines}</td>
                      <td className="text-right font-semibold tabular-nums">{fmtMoney(c.amount)}</td>
                      <td className="text-right text-slate-500 tabular-nums">{pct(c.amount, d.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader icon={CreditCard} title={tr("To'lov usuli", 'Способ оплаты')} />
          <table className="table">
            <thead>
              <tr>
                <th>{tr('Usul', 'Способ')}</th>
                <th className="text-right">{tr('Soni', 'Кол-во')}</th>
                <th className="text-right">{tr('Summa', 'Сумма')}</th>
              </tr>
            </thead>
            <tbody>
              {d.byMethod.map((m) => (
                <tr key={m.method}>
                  <td>
                    {payMethodLabel(tr, m.method)}
                    <div className="text-[11px] text-slate-400">{pct(m.amount, d.total)}</div>
                  </td>
                  <td className="text-right tabular-nums">{m.count}</td>
                  <td className="text-right font-semibold tabular-nums">{fmtMoney(m.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <TotalRow>
                <td>{tr('Jami', 'Итого')}</td>
                <td className="text-right tabular-nums">{d.count}</td>
                <td className="text-right tabular-nums">{fmtMoney(d.total)}</td>
              </TotalRow>
            </tfoot>
          </table>
          <div className="border-t border-slate-100 px-4 py-3 text-[12.5px]">
            <div className="flex items-center gap-2 font-semibold text-slate-700">
              <BadgePercent size={16} className="text-amber-600" />
              {tr('Chegirmalar', 'Скидки')}
              <span className="ml-auto text-amber-700 tabular-nums">−{fmtMoney(d.discounts.amount)}</span>
            </div>
            <div className="mt-0.5 text-slate-500">
              {d.discounts.count
                ? tr(
                    `${d.discounts.count} ta chekda · shu cheklar summasining ${pct(d.discounts.amount, d.discounts.gross)}`,
                    `в ${d.discounts.count} чеках · ${pct(d.discounts.amount, d.discounts.gross)} от их суммы`,
                  )
                : tr('Bu davrda chegirma berilmagan', 'За период скидок не было')}
            </div>
            <div className="mt-1 text-[11.5px] text-slate-400">{tr("Aralash to'lovlar usullar bo'yicha bo'lib hisoblangan", 'Смешанные оплаты разнесены по способам')}</div>
          </div>
        </Card>
      </div>
    </div>
  )
}

// ─────────────────────────── vrachlar ───────────────────────────

export function DoctorsSection({ period }: { period: Period }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const rows = useMemo(
    () =>
      doctorStats(db, period)
        .filter((r) => r.doctor.active || r.visits > 0)
        .sort((a, b) => b.revenue - a.revenue || b.visits - a.visits),
    [db, period],
  )
  const t = rows.reduce(
    (s, r) => ({ visits: s.visits + r.visits, done: s.done + r.done, free: s.free + r.free, orders: s.orders + r.orders, admissions: s.admissions + r.admissions, revenue: s.revenue + r.revenue }),
    { visits: 0, done: 0, free: 0, orders: 0, admissions: 0, revenue: 0 },
  )
  const max = Math.max(1, ...rows.map((r) => r.revenue))

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={Stethoscope}
        title={tr("Vrachlar bo'yicha", 'По врачам')}
        subtitle={tr("Qabullar, yo'llanmalar, yotqizish va ko'rik tushumi", 'Приёмы, направления, госпитализации и выручка за приём')}
        actions={
          <CsvButton
            onClick={() =>
              downloadCsv(
                `vrachlar-${fileSuffix(period)}`,
                [tr('Vrach', 'Врач'), tr('Mutaxassislik', 'Специальность'), tr('Qabullar', 'Приёмы'), tr('Yakunlangan', 'Завершено'), tr('Bepul qayta', 'Бесплатные повторные'), tr("Yo'llanmalar", 'Направления'), tr('Yotqizilgan', 'Госпитализировано'), tr("Ko'rik tushumi", 'Выручка за приём')],
                rows.map((r) => [r.doctor.fullName, loc(r.doctor.specialty), r.visits, r.done, r.free, r.orders, r.admissions, r.revenue]),
              )
            }
          />
        }
      />
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>{tr('Vrach', 'Врач')}</th>
              <th className="text-right">{tr('Qabullar', 'Приёмы')}</th>
              <th className="text-right">{tr('Yakunlangan', 'Завершено')}</th>
              <th className="text-right">{tr('Bepul qayta', 'Беспл. повт.')}</th>
              <th className="text-right">{tr("Yo'llanmalar", 'Направления')}</th>
              <th className="text-right">{tr('Yotqizilgan', 'Госпитализ.')}</th>
              <th className="w-56 text-right">{tr("Ko'rik tushumi", 'Выручка за приём')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.doctor.id}>
                <td>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={r.doctor.fullName} size={30} />
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-800">{r.doctor.fullName}</div>
                      <div className="truncate text-xs text-slate-500">{loc(r.doctor.specialty)}</div>
                    </div>
                  </div>
                </td>
                <td className="text-right font-semibold tabular-nums">{r.visits}</td>
                <td className="text-right tabular-nums">{r.done}</td>
                <td className="text-right text-slate-500 tabular-nums">{r.free}</td>
                <td className="text-right tabular-nums">{r.orders}</td>
                <td className="text-right tabular-nums">{r.admissions}</td>
                <td>
                  <div className="flex items-center justify-end gap-2.5">
                    <div className="h-2 w-20 rounded-r-[4px]">
                      {r.revenue > 0 && <div className="h-full rounded-r-[4px] bg-brand-500" style={{ width: `${(r.revenue / max) * 100}%` }} />}
                    </div>
                    <span className="w-24 text-right font-semibold text-slate-800 tabular-nums">{fmtMoney(r.revenue)}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <TotalRow>
              <td>{tr('Jami', 'Итого')}</td>
              <td className="text-right tabular-nums">{t.visits}</td>
              <td className="text-right tabular-nums">{t.done}</td>
              <td className="text-right tabular-nums">{t.free}</td>
              <td className="text-right tabular-nums">{t.orders}</td>
              <td className="text-right tabular-nums">{t.admissions}</td>
              <td className="text-right tabular-nums">{fmtMoney(t.revenue)}</td>
            </TotalRow>
          </tfoot>
        </table>
      </div>
    </Card>
  )
}

// ─────────────────────────── xizmatlar ───────────────────────────

export function ServicesSection({ period }: { period: Period }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [cat, setCat] = useState<'all' | ServiceCategory>('all')
  const all = useMemo(() => serviceStats(db, period), [db, period])
  const list = all.filter((r) => cat === 'all' || r.category === cat)
  const top = list.slice(0, 15)
  const max = Math.max(1, ...top.map((r) => r.amount))
  const total = list.reduce((s, r) => s + r.amount, 0)

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={FlaskConical}
        title={tr('Xizmatlar — top 15', 'Услуги — топ 15')}
        subtitle={tr("Yozilgan yo'llanmalar (bekor qilinganlarsiz), summa bo'yicha", 'Назначения (без отменённых), по сумме')}
        actions={
          <CsvButton
            disabled={list.length === 0}
            onClick={() =>
              downloadCsv(
                `xizmatlar-${fileSuffix(period)}`,
                [tr('Xizmat', 'Услуга'), tr('Toifa', 'Категория'), tr("Yo'llanmalar", 'Назначений'), tr('Seans/soni', 'Сеансов/кол-во'), tr('Summa', 'Сумма')],
                list.map((r) => [loc(r.title), categoryLabel(tr, r.category), r.count, r.qty, r.amount]),
              )
            }
          />
        }
      />
      <div className="border-b border-slate-100 px-5 py-3">
        <Tabs
          size="sm"
          value={cat}
          onChange={setCat}
          items={[
            { id: 'all' as const, label: tr('Hammasi', 'Все'), count: all.length },
            ...categoryOrder(db)
              .filter((c) => isBuiltinCategory(c) || all.some((r) => r.category === c))
              .map((c) => ({ id: c, label: categoryLabel(tr, c), count: all.filter((r) => r.category === c).length })),
          ]}
        />
      </div>
      {top.length === 0 ? (
        <EmptyState icon={FlaskConical} title={tr("Bu davrda yo'llanma yo'q", 'За период назначений нет')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-10">#</th>
                <th>{tr('Xizmat', 'Услуга')}</th>
                <th>{tr('Toifa', 'Категория')}</th>
                <th className="text-right">{tr('Soni', 'Кол-во')}</th>
                <th className="w-64 text-right">{tr('Summa', 'Сумма')}</th>
              </tr>
            </thead>
            <tbody>
              {top.map((r, i) => (
                <tr key={r.serviceId}>
                  <td className="text-slate-400 tabular-nums">{i + 1}</td>
                  <td className="font-medium text-slate-800">{loc(r.title)}</td>
                  <td className="text-slate-500">{categoryLabel(tr, r.category)}</td>
                  <td className="text-right tabular-nums">
                    {r.count}
                    {r.qty !== r.count && <span className="text-xs text-slate-400"> · {r.qty} {tr('seans', 'сеанс.')}</span>}
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-2.5">
                      <div className="h-2 w-24 rounded-r-[4px]">
                        <div className="h-full rounded-r-[4px] bg-brand-500" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%` }} />
                      </div>
                      <span className="w-24 text-right font-semibold text-slate-800 tabular-nums">{fmtMoney(r.amount)}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <TotalRow>
                <td />
                <td colSpan={2}>
                  {tr('Jami (barcha xizmatlar)', 'Итого (все услуги)')}: {list.length}
                </td>
                <td className="text-right tabular-nums">{list.reduce((s, r) => s + r.count, 0)}</td>
                <td className="text-right tabular-nums">{fmtMoney(total)}</td>
              </TotalRow>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  )
}

// ─────────────────────────── statsionar ───────────────────────────

export function InpatientSection({ period }: { period: Period }) {
  const tr = useTr()
  const lang = useLang()
  const loc = useLoc()
  const db = useDb()
  const s = useMemo(() => inpatientStats(db, period), [db, period])
  const discharged = s.byOutcome.reduce((a, o) => a + o.count, 0)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label={tr('Yotqizildi', 'Госпитализировано')} value={s.admissions} hint={`${tr('shoshilinch', 'экстренно')}: ${s.emergency} · ${tr('kunduzgi', 'дневной')}: ${s.dayCare}`} icon={BedDouble} />
        <StatTile label={tr('Chiqarildi', 'Выписано')} value={s.discharges} hint={`${tr('hozir yotibdi', 'сейчас лежат')}: ${s.activeNow}`} icon={CircleCheck} accent="aqua" />
        <StatTile label={tr("O'rin-kunlar", 'Койко-дни')} value={s.bedDays} hint={`${s.capacity} ${tr("o'rin", 'мест')}`} icon={CalendarRange} accent="navy" />
        <StatTile label={tr("O'rtacha yotish", 'Средний срок')} value={s.avgStay ? `${s.avgStay.toFixed(1).replace('.', ',')} ${tr('kun', 'дн.')}` : '—'} hint={tr('chiqarilganlar bo\'yicha', 'по выписанным')} icon={Timer} />
        <StatTile label={tr('Bandlik', 'Загрузка')} value={`${Math.round(s.occupancy * 100)}%`} hint={`${tr('palata tushumi', 'выручка за палаты')}: ${fmtCompact(s.roomRevenue, tr)}`} icon={Activity} accent="aqua" />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader
            icon={BedDouble}
            title={tr("Palata turlari bo'yicha", 'По типам палат')}
            subtitle={tr("O'rin-kun va bandlik shu davr uchun", 'Койко-дни и загрузка за период')}
            actions={
              <CsvButton
                onClick={() =>
                  downloadCsv(
                    `statsionar-${fileSuffix(period)}`,
                    [tr('Palata turi', 'Тип палаты'), tr('Palatalar', 'Палат'), tr("O'rinlar", 'Мест'), tr('Yotqizildi', 'Госпитализ.'), tr("O'rin-kun", 'Койко-дни'), tr('Bandlik', 'Загрузка'), tr('Kunlik narx', 'Цена в сутки')],
                    s.byRoomType.map((r) => [loc(r.type.name), r.rooms, r.beds, r.admissions, r.bedDays, `${Math.round(r.occupancy * 100)}%`, r.type.pricePerDay]),
                  )
                }
              />
            }
          />
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Palata turi', 'Тип палаты')}</th>
                  <th className="text-right">{tr("O'rinlar", 'Мест')}</th>
                  <th className="text-right">{tr('Yotqizildi', 'Госпит.')}</th>
                  <th className="text-right">{tr("O'rin-kun", 'Койко-дни')}</th>
                  <th className="w-44">{tr('Bandlik', 'Загрузка')}</th>
                </tr>
              </thead>
              <tbody>
                {s.byRoomType
                  .filter((r) => r.beds > 0)
                  .map((r) => (
                    <tr key={r.type.id}>
                      <td>
                        <div className="font-medium text-slate-800">{loc(r.type.name)}</div>
                        <div className="text-xs text-slate-400">
                          {r.rooms} {tr('palata', 'палат')} · {fmtSum(r.type.pricePerDay, lang)}/{tr('kun', 'сут.')}
                        </div>
                      </td>
                      <td className="text-right tabular-nums">{r.beds}</td>
                      <td className="text-right tabular-nums">{r.admissions}</td>
                      <td className="text-right font-semibold tabular-nums">{r.bedDays}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-100">
                            <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, r.occupancy * 100)}%` }} />
                          </div>
                          <span className="w-10 text-right text-[13px] font-medium text-slate-700 tabular-nums">{Math.round(r.occupancy * 100)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader icon={CircleCheck} title={tr('Chiqish natijasi', 'Исход лечения')} subtitle={`${discharged} ${tr('bemor chiqarildi', 'выписано')}`} />
          <CardBody>
            <HBarList items={s.byOutcome.map((o) => ({ key: o.outcome, label: outcomeLabel(tr, o.outcome), value: o.count }))} format={(v) => v} emptyText={tr("Bu davrda chiqarilgan yo'q", 'За период выписок нет')} />
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

// ─────────────────────────── hamshiralar ───────────────────────────

export function NursesSection({ period }: { period: Period }) {
  const tr = useTr()
  const db = useDb()
  const { plan, rows } = useMemo(() => nurseStats(db, period), [db, period])
  const t = rows.reduce((s, r) => ({ shifts: s.shifts + r.shifts, hours: s.hours + r.hours, done: s.done + r.done, refused: s.refused + r.refused, skipped: s.skipped + r.skipped }), {
    shifts: 0,
    hours: 0,
    done: 0,
    refused: 0,
    skipped: 0,
  })
  const missed = plan.pending

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label={tr('Rejadagi vazifalar', 'Запланировано')} value={plan.total} hint={tr('tayinlovlardan', 'из назначений')} icon={Syringe} />
        <StatTile label={tr('Bajarildi', 'Выполнено')} value={plan.done} hint={pct(plan.done, plan.total)} icon={CircleCheck} accent="aqua" />
        <StatTile label={tr('Bemor rad etdi', 'Отказ пациента')} value={plan.refused} hint={pct(plan.refused, plan.total)} icon={CircleSlash} accent="navy" />
        <StatTile label={tr("O'tkazildi", 'Пропущено')} value={plan.skipped} hint={pct(plan.skipped, plan.total)} icon={SkipForward} />
        <StatTile
          label={tr('Belgilanmagan', 'Не отмечено')}
          value={missed}
          hint={plan.overdue ? `${tr('shundan kechikkan', 'из них просрочено')}: ${plan.overdue}` : tr('kechikkan yo\'q', 'просроченных нет')}
          icon={Timer}
          accent={plan.overdue ? 'red' : 'amber'}
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          icon={Users}
          title={tr("Hamshiralar bo'yicha", 'По медсёстрам')}
          subtitle={tr('Smenalar va belgilangan vazifalar', 'Смены и отмеченные задачи')}
          actions={
            <CsvButton
              onClick={() =>
                downloadCsv(
                  `hamshiralar-${fileSuffix(period)}`,
                  [tr('Hamshira', 'Медсестра'), tr('Smenalar', 'Смен'), tr('Soat', 'Часов'), tr('Bajarildi', 'Выполнено'), tr('Rad etdi', 'Отказ'), tr("O'tkazildi", 'Пропущено')],
                  rows.map((r) => [r.nurse.fullName, r.shifts, Math.round(r.hours), r.done, r.refused, r.skipped]),
                )
              }
            />
          }
        />
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>{tr('Hamshira', 'Медсестра')}</th>
                <th className="text-right">{tr('Smenalar', 'Смен')}</th>
                <th className="text-right">{tr('Soat', 'Часов')}</th>
                <th className="text-right">{tr('Bajarildi', 'Выполнено')}</th>
                <th className="text-right">{tr('Rad etdi', 'Отказ')}</th>
                <th className="text-right">{tr("O'tkazildi", 'Пропущено')}</th>
                <th className="text-right">{tr('Ulushi', 'Доля')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.nurse.id} className={r.nurse.active ? undefined : 'opacity-60'}>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.nurse.fullName} size={30} />
                      <span className="font-medium text-slate-800">{r.nurse.fullName}</span>
                    </div>
                  </td>
                  <td className="text-right tabular-nums">{r.shifts}</td>
                  <td className="text-right tabular-nums">{Math.round(r.hours)}</td>
                  <td className="text-right font-semibold tabular-nums">{r.done}</td>
                  <td className="text-right tabular-nums">{r.refused}</td>
                  <td className="text-right tabular-nums">{r.skipped}</td>
                  <td className="text-right text-slate-500 tabular-nums">{pct(r.done + r.refused + r.skipped, t.done + t.refused + t.skipped)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <TotalRow>
                <td>{tr('Jami', 'Итого')}</td>
                <td className="text-right tabular-nums">{t.shifts}</td>
                <td className="text-right tabular-nums">{Math.round(t.hours)}</td>
                <td className="text-right tabular-nums">{t.done}</td>
                <td className="text-right tabular-nums">{t.refused}</td>
                <td className="text-right tabular-nums">{t.skipped}</td>
                <td />
              </TotalRow>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  )
}

// ─────────────────────────── laboratoriya / diagnostika ───────────────────────────

export function ExecSection({ period }: { period: Period }) {
  const tr = useTr()
  const lang = useLang()
  const db = useDb()
  const { rows, labGroups } = useMemo(() => execStats(db, period), [db, period])

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <Card className="overflow-hidden xl:col-span-2">
        <CardHeader
          icon={Activity}
          title={tr('Laboratoriya, diagnostika, muolajalar', 'Лаборатория, диагностика, процедуры')}
          subtitle={tr("Yo'llanmalar holati va natijagacha o'rtacha vaqt", 'Статус направлений и среднее время до результата')}
          actions={
            <CsvButton
              onClick={() =>
                downloadCsv(
                  `diagnostika-${fileSuffix(period)}`,
                  [tr('Toifa', 'Категория'), tr('Yozildi', 'Назначено'), tr('Bajarildi', 'Выполнено'), tr('Navbatda / jarayonda', 'В очереди / в работе'), tr("To'lanmagan", 'Не оплачено'), tr("O'rtacha vaqt", 'Среднее время'), tr('Seanslar', 'Сеансы')],
                  rows.map((r) => [categoryLabel(tr, r.category), r.ordered, r.done, r.open, r.unpaid, fmtHours(tr, r.avgHours), r.sessions ?? '']),
                )
              }
            />
          }
        />
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>{tr('Toifa', 'Категория')}</th>
                <th className="text-right">{tr('Yozildi', 'Назначено')}</th>
                <th className="text-right">{tr('Bajarildi', 'Выполнено')}</th>
                <th className="text-right">{tr('Navbatda', 'В очереди')}</th>
                <th className="text-right">{tr("To'lanmagan", 'Не оплачено')}</th>
                <th className="text-right">{tr('Natijagacha', 'До результата')}</th>
                <th className="text-right">{tr('Seanslar', 'Сеансы')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.category}>
                  <td className="font-medium text-slate-800">{categoryLabel(tr, r.category)}</td>
                  <td className="text-right font-semibold tabular-nums">{r.ordered}</td>
                  <td className="text-right tabular-nums">
                    {r.done} <span className="text-xs text-slate-400">{pct(r.done, r.ordered)}</span>
                  </td>
                  <td className="text-right tabular-nums">{r.open}</td>
                  <td className="text-right text-slate-500 tabular-nums">{r.unpaid}</td>
                  <td className="text-right tabular-nums">{fmtHours(tr, r.avgHours)}</td>
                  <td className="text-right tabular-nums">{r.sessions ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader icon={FlaskConical} title={tr("Tahlillar guruhlar bo'yicha", 'Анализы по группам')} subtitle={tr('Laboratoriya va IFA', 'Лаборатория и ИФА')} />
        <CardBody>
          <HBarList items={labGroups.map((g) => ({ key: g.group, label: labGroupName(g.group, lang), value: g.count }))} format={(v) => v} emptyText={tr("Bu davrda tahlil yo'q", 'За период анализов нет')} />
        </CardBody>
      </Card>
    </div>
  )
}

// ─────────────────────────── manbalar ───────────────────────────

function ShareBar({ part, max, soft }: { part: number; max: number; soft?: boolean }) {
  return (
    <div className="h-2 w-24 rounded-r-[4px]">
      {part > 0 && <div className={cx('h-full rounded-r-[4px]', soft ? 'bg-brand-300' : 'bg-brand-500')} style={{ width: `${Math.max(2, (part / max) * 100)}%` }} />}
    </div>
  )
}

export function SourcesSection({ period }: { period: Period }) {
  const tr = useTr()
  const db = useDb()
  const rows = useMemo(() => sourceStats(db, period), [db, period])
  const [open, setOpen] = useState<SourceKey | null>(null)
  const total = rows.reduce((s, r) => s + r.patients, 0)
  const revenue = rows.reduce((s, r) => s + r.revenue, 0)
  const max = Math.max(1, ...rows.map((r) => r.patients))
  const top = rows.find((r) => r.source !== 'unknown' && r.patients > 0)
  const label = (s: SourceKey) => (s === 'unknown' ? tr("Noma'lum (manbasi yozilmagan)", 'Неизвестно (источник не указан)') : patientSourceLabel(tr, s))
  const noteText = (n: string) => n || tr('(tafsilotsiz)', '(без уточнения)')

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label={tr('Yangi bemorlar', 'Новые пациенты')} value={total} hint={tr("shu davrda ro'yxatga olingan", 'зарегистрировано за период')} icon={Users} />
        <StatTile
          label={tr("Eng ko'p olib kelgan", 'Больше всего привёл')}
          value={top ? label(top.source) : '—'}
          hint={top ? `${top.patients} ${tr('bemor', 'пац.')} · ${pct(top.patients, total)}` : undefined}
          icon={Megaphone}
          accent="aqua"
        />
        <StatTile
          label={tr('Yangi bemorlar tushumi', 'Выручка от новых пациентов')}
          value={<Money n={revenue} />}
          hint={tr("ularning shu davrdagi to'lovlari", 'их оплаты за период')}
          icon={Wallet}
          accent="navy"
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          icon={Megaphone}
          title={tr('Bemorlar qayerdan bilib keldi', 'Откуда пациенты узнали о клинике')}
          subtitle={tr(
            "Shu davrda ro'yxatga olingan bemorlar va ularning shu davrdagi to'lovlari. Qatorni bosing — kanal, banner, klinika bo'yicha",
            'Пациенты, зарегистрированные за период, и их оплаты за период. Нажмите на строку — по каналам, баннерам, клиникам',
          )}
          actions={
            <CsvButton
              disabled={total === 0}
              onClick={() =>
                downloadCsv(
                  `manbalar-${fileSuffix(period)}`,
                  [tr('Manba', 'Источник'), tr('Tafsilot', 'Уточнение'), tr('Bemorlar', 'Пациенты'), tr('Ulush', 'Доля'), tr('Tushum', 'Выручка')],
                  rows.flatMap((r) => [
                    [label(r.source), '', r.patients, pct(r.patients, total), r.revenue],
                    ...r.notes.map((n) => [label(r.source), noteText(n.note), n.patients, pct(n.patients, total), n.revenue]),
                  ]),
                )
              }
            />
          }
        />
        {total === 0 ? (
          <EmptyState icon={Users} title={tr("Bu davrda yangi bemor yo'q", 'За период новых пациентов нет')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Manba', 'Источник')}</th>
                  <th className="text-right">{tr('Bemorlar', 'Пациенты')}</th>
                  <th className="w-48 text-right">{tr('Ulush', 'Доля')}</th>
                  <th className="text-right">{tr('Tushum', 'Выручка')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const expandable = r.notes.some((n) => n.note)
                  const isOpen = expandable && open === r.source
                  return (
                    <Fragment key={r.source}>
                      <tr className={cx(r.patients === 0 && 'text-slate-400')}>
                        <td>
                          {expandable ? (
                            <button
                              type="button"
                              className="flex items-center gap-1.5 text-left font-medium text-slate-800 hover:text-brand-600"
                              aria-expanded={isOpen}
                              onClick={() => setOpen(isOpen ? null : r.source)}
                            >
                              <ChevronRight size={15} className={cx('shrink-0 text-slate-400 transition-transform', isOpen && 'rotate-90')} />
                              {label(r.source)}
                              <span className="text-xs font-normal text-slate-400">· {r.notes.length}</span>
                            </button>
                          ) : (
                            <span className={cx('pl-[21px]', r.patients > 0 && 'font-medium text-slate-800')}>{label(r.source)}</span>
                          )}
                        </td>
                        <td className="text-right font-semibold tabular-nums">{r.patients}</td>
                        <td>
                          <div className="flex items-center justify-end gap-2.5">
                            <ShareBar part={r.patients} max={max} />
                            <span className="w-10 text-right tabular-nums">{pct(r.patients, total)}</span>
                          </div>
                        </td>
                        <td className="text-right font-semibold tabular-nums">{fmtMoney(r.revenue)}</td>
                      </tr>
                      {isOpen &&
                        r.notes.map((n) => (
                          <tr key={`${r.source}:${n.note}`} className="bg-slate-50/70 text-[13px]">
                            <td className={cx('pl-12', n.note ? 'text-slate-700' : 'text-slate-400 italic')}>{noteText(n.note)}</td>
                            <td className="text-right tabular-nums">{n.patients}</td>
                            <td>
                              <div className="flex items-center justify-end gap-2.5">
                                <ShareBar part={n.patients} max={max} soft />
                                <span className="w-10 text-right text-slate-500 tabular-nums">{pct(n.patients, total)}</span>
                              </div>
                            </td>
                            <td className="text-right tabular-nums">{fmtMoney(n.revenue)}</td>
                          </tr>
                        ))}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <TotalRow>
                  <td>{tr('Jami', 'Итого')}</td>
                  <td className="text-right tabular-nums">{total}</td>
                  <td />
                  <td className="text-right tabular-nums">{fmtMoney(revenue)}</td>
                </TotalRow>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
