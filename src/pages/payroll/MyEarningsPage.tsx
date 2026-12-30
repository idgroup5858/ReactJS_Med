import type { LucideIcon } from 'lucide-react'
import { Activity, BadgeCheck, BedDouble, ChartColumn, Download, HandCoins, History, ListChecks, Lock, Radio, Send, Stethoscope } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useMe } from '@/app/session'
import { BarChart } from '@/components/charts/BarChart'
import { fmtCompact } from '@/components/charts/format'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState, StatTile } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { categoryOrder } from '@/domain/categories'
import { monthOf, monthRange, payrollMonth, referralPercents, referralRange, sharePercent, shareItems, stayPercent, sumParts } from '@/domain/clinic'
import { addDays, dateOf, diffDays, todayISO } from '@/domain/dates'
import { fmtDate, fmtDateLong, fmtMoney, fmtSum } from '@/domain/format'
import { categoryLabel, monthTitle, shareBasisLabel } from '@/domain/labels'
import type { PayrollRecord, ShareBasis } from '@/domain/types'
import { useLang, useLoc, useTr } from '@/i18n'
import { Money } from '@/pages/admin/shared/Money'
import { basesForRole, exportEarningsCsv } from './earnings'
import { EarningsItemsTable } from './EarningsItemsTable'
import { MonthPicker } from './MonthPicker'

const BASIS_ICON: Record<ShareBasis, LucideIcon> = { consult: Stethoscope, referral: Send, stay: BedDouble, performed: Activity }
const BASIS_ACCENT = { consult: 'brand', referral: 'aqua', stay: 'navy', performed: 'brand' } as const

/** Vrach / diagnostika / laborant: o'z ulushi (oylik) — joriy oy jonli, oldingi oylar yozuvdan. */
export default function MyEarningsPage() {
  const tr = useTr()
  const lang = useLang()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const today = todayISO()
  const current = monthOf(today)
  const [month, setMonth] = useState(current)

  const data = useMemo(() => {
    const { from, to } = monthRange(month)
    const record = db.payrolls.find((r) => r.month === month && r.staffId === me.id)
    const row = payrollMonth(db, month).find((r) => r.staffId === me.id)
    const items = row?.items ?? shareItems(db, from, to, { staffId: me.id })
    const parts = row?.parts ?? sumParts(items)
    const last = to < today ? to : today
    const days = from <= last ? Array.from({ length: diffDays(from, last) + 1 }, (_, i) => addDays(from, i)) : []
    const byDay = new Map<string, number>()
    for (const i of items) byDay.set(dateOf(i.at), (byDay.get(dateOf(i.at)) ?? 0) + i.amount)
    return {
      record,
      items,
      parts,
      percent: row?.percent ?? sharePercent(db, me, month),
      stayPercent: row?.stayPercent ?? stayPercent(db, me),
      referralPercents: row?.referralPercents ?? referralPercents(db, me),
      base: row?.base ?? parts.reduce((s, p) => s + p.base, 0),
      amount: row?.amount ?? parts.reduce((s, p) => s + p.amount, 0),
      daily: days.map((d) => ({ key: d, label: d.slice(8, 10), value: byDay.get(d) ?? 0, title: fmtDateLong(d, lang, true) })),
      history: db.payrolls.filter((r) => r.staffId === me.id).sort((a, b) => b.month.localeCompare(a.month)),
    }
  }, [db, me, month, today, lang])

  const shown = new Set<ShareBasis>(basesForRole(me.role))
  // palata foizi qo'yilmagan vrachga bo'sh karta ko'rinmaydi
  if (!data.stayPercent) shown.delete('stay')
  for (const p of data.parts) if (p.count > 0) shown.add(p.basis)
  const isDefault = me.sharePercent == null
  const isDoctor = me.role === 'doctor'
  const refRange = referralRange(db, data.referralPercents)
  const refCats = categoryOrder(db, true)
  const basisPercent = (b: ShareBasis) => (b === 'referral' ? refRange : `${b === 'stay' ? data.stayPercent : data.percent}%`)
  /** yopilgan oy yozuvidagi yo'llanma foizi (eski yozuvlarda — bitta foiz) */
  const recordRange = (r: PayrollRecord) => (r.referralPercents ? referralRange(db, r.referralPercents) : r.referralPercent != null ? `${r.referralPercent}%` : undefined)

  return (
    <div>
      {/* ─── asosiy ─── */}
      <div className="relative mb-5 overflow-hidden rounded-xl bg-hero px-5 py-5 text-white shadow-pop sm:px-8 sm:py-6">
        <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 size-56 rounded-full bg-aqua-300/20" />
        <div className="relative flex flex-wrap items-end gap-4 sm:gap-5">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex items-center gap-2 text-[13px] font-medium text-white/80">
              <HandCoins size={16} />
              {tr('Mening ulushim', 'Моя доля')} · {monthTitle(tr, month)}
            </div>
            <div className="mt-2 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              {fmtMoney(data.amount)} <span className="text-lg font-semibold text-white/70">{lang === 'ru' ? 'сум' : lang === 'oz' ? 'сўм' : "so'm"}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85">
              <span>
                {isDoctor ? tr('Xizmat', 'Услуги') : tr('Foiz', 'Процент')}: <b className="text-white">{data.percent}%</b>
                {!data.record && isDefault && <span className="text-white/60"> ({tr('standart', 'стандарт')})</span>}
              </span>
              {isDoctor && (
                <span>
                  {tr("Yo'llanma", 'Направление')}: <b className="text-white">{refRange}</b>
                  {!data.record && !me.referralPercents && <span className="text-white/60"> ({tr('standart', 'стандарт')})</span>}
                </span>
              )}
              {shown.has('stay') && (
                <span>
                  {tr('Palata', 'Палата')}: <b className="text-white">{data.stayPercent}%</b>
                  {!data.record && me.stayPercent == null && <span className="text-white/60"> ({tr('standart', 'стандарт')})</span>}
                </span>
              )}
              <span>
                {tr('Tushumdan', 'С выручки')}: <b className="text-white">{fmtSum(data.base, lang)}</b>
              </span>
              <span>
                {data.items.length} {tr("ta to'lov qatori", 'строк оплат')}
              </span>
            </div>
            {isDoctor && (
              <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label={tr("Yo'llanma ulushi toifalar bo'yicha", 'Доля за направление по категориям')}>
                {refCats.map((c) => (
                  <span key={c} className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11.5px] text-white/90 ring-1 ring-white/20 ring-inset">
                    {categoryLabel(tr, c)} <b className="text-white tabular-nums">{data.referralPercents[c] ?? 0}%</b>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <MonthPicker value={month} onChange={setMonth} max={current} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25 ring-inset">
              {data.record?.paidAt ? (
                <>
                  <BadgeCheck size={14} /> {tr("To'langan", 'Выплачено')} · {fmtDate(data.record.paidAt)}
                </>
              ) : data.record ? (
                <>
                  <Lock size={14} /> {tr("Oy yopilgan — to'lov kutilmoqda", 'Месяц закрыт — ожидает выплаты')}
                </>
              ) : (
                <>
                  <Radio size={14} /> {tr('Jonli hisob — oy davomida o\'zgaradi', 'Живой расчёт — меняется в течение месяца')}
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* ─── asoslar bo'yicha ─── */}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.parts
          .filter((p) => shown.has(p.basis))
          .map((p) => (
            <StatTile
              key={p.basis}
              label={shareBasisLabel(tr, p.basis)}
              value={<Money n={p.amount} />}
              hint={`${basisPercent(p.basis)} · ${p.count} ${tr('ta', 'шт.')} · ${tr('tushum', 'выручка')} ${fmtMoney(p.base)}`}
              icon={BASIS_ICON[p.basis]}
              accent={BASIS_ACCENT[p.basis]}
            />
          ))}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader icon={ChartColumn} title={tr("Kunlik ulush", 'Доля по дням')} subtitle={monthTitle(tr, month)} />
          <CardBody>
            {data.daily.length === 0 ? (
              <EmptyState title={tr("Bu oy hali boshlanmagan", 'Месяц ещё не начался')} />
            ) : (
              <BarChart
                data={data.daily}
                height={200}
                format={(v) => fmtSum(v, lang)}
                axisFormat={(v) => fmtCompact(v, tr)}
                ariaLabel={tr('Kunlik ulush grafigi', 'График доли по дням')}
                emptyText={tr("Bu oyda ulush yo'q", 'В этом месяце доли нет')}
              />
            )}
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader icon={History} title={tr('Oldingi oylar', 'Прошлые месяцы')} subtitle={tr('Yopilgan oyliklar', 'Закрытые ведомости')} />
          {data.history.length === 0 ? (
            <EmptyState title={tr("Hali yopilgan oy yo'q", 'Закрытых месяцев пока нет')} />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Oy', 'Месяц')}</th>
                  <th className="text-right">{tr('Oylik', 'Зарплата')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((r) => (
                  <tr key={r.id} className="cursor-pointer" onClick={() => setMonth(r.month)}>
                    <td>
                      <div className="font-medium text-slate-800">{monthTitle(tr, r.month)}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {r.percent}%{isDoctor && recordRange(r) ? ` / ${recordRange(r)}` : ''} · {fmtMoney(r.base)}
                      </div>
                    </td>
                    <td className="text-right font-semibold text-slate-800 tabular-nums">{fmtMoney(r.amount)}</td>
                    <td>
                      {r.paidAt ? (
                        <Badge tone="aqua" icon={BadgeCheck}>
                          {fmtDate(r.paidAt)}
                        </Badge>
                      ) : (
                        <Badge tone="blue" icon={Lock}>
                          {tr('Kutilmoqda', 'Ожидает')}
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          icon={ListChecks}
          title={tr('Ulush manbalari', 'Источники доли')}
          subtitle={tr("Har bir to'lov qatori va undan olingan ulush", 'Каждая строка оплаты и доля с неё')}
          actions={
            <Button size="sm" icon={Download} disabled={data.items.length === 0} onClick={() => exportEarningsCsv(`ulushim-${month}`, data.items, db, tr, loc)}>
              CSV
            </Button>
          }
        />
        <EarningsItemsTable items={data.items} perPage={15} linkPatients={me.role === 'doctor'} />
      </Card>
    </div>
  )
}
