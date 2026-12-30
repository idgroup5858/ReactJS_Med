import {
  BadgeCheck,
  Download,
  Eye,
  HandCoins,
  Info,
  Lock,
  LockOpen,
  Radio,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Undo2,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useMe } from '@/app/session'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { Avatar, EmptyState, PageHeader, StatTile } from '@/components/ui/misc'
import { closePayroll, reopenPayroll, setPayrollPaid, setReferralPercents, setSharePercent, setStayPercent } from '@/data/actions'
import { useDb } from '@/data/db'
import {
  categoryReferralPercent,
  monthOf,
  monthRange,
  payrollMonth,
  referralRange,
  SHARE_BASES,
  SHARE_ROLES,
  standardReferralPercents,
  type PayrollRow,
} from '@/domain/clinic'
import { todayISO } from '@/domain/dates'
import { fmtDate, fmtMoney, shortName } from '@/domain/format'
import { monthTitle, roleLabel, shareBasisLabel } from '@/domain/labels'
import type { Staff } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'
import { EarningsItemsTable } from '@/pages/payroll/EarningsItemsTable'
import { exportEarningsCsv } from '@/pages/payroll/earnings'
import { MonthPicker } from '@/pages/payroll/MonthPicker'
import { downloadCsv } from './reports/csv'
import { revenueTotal } from './reports/stats'
import { Money } from './shared/Money'
import { parsePercentDraft, toPercentDraft, type PercentDraft } from './shared/percentDraft'
import { ReferralPercentsGrid } from './shared/ReferralPercentsGrid'

/** Xizmat yoki palata ulushi foizi — ochiq oyda tahrirlanadi (blur / Enter). `fallback` — standartga qaytganda. */
function PercentCell({ kind, staff, percent, frozen, fallback }: { kind: 'share' | 'stay'; staff: Staff | undefined; percent: number; frozen: boolean; fallback: number }) {
  const tr = useTr()
  const [draft, setDraft] = useState(String(percent))
  const [busy, run] = useBusy()
  const label = kind === 'stay' ? tr('palata', 'палата') : tr('xizmat', 'услуги')
  if (frozen || !staff)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums" title={tr('Oy yopilgan — foiz muzlatilgan', 'Месяц закрыт — процент зафиксирован')}>
        <Lock size={12} className="text-slate-400" />
        {percent}% <span className="text-[11px] font-normal text-slate-400">{label}</span>
      </span>
    )
  const isDefault = (kind === 'stay' ? staff.stayPercent : staff.sharePercent) == null
  /** Serverga yuborish (undefined — standartga qaytarish). Xato bo'lsa — oyna, maydonda saqlangan foiz qoladi. */
  const send = (value: number | undefined, onDone: () => void) =>
    void run(async () => {
      await (kind === 'stay' ? setStayPercent : setSharePercent)(staff.id, value)
      onDone()
    }).then((ok) => {
      if (!ok) setDraft(String(percent))
    })
  const commit = () => {
    const raw = draft.trim().replace(',', '.')
    if (raw === '') {
      if (isDefault) setDraft(String(fallback))
      else send(undefined, () => setDraft(String(fallback)))
      return
    }
    const v = Number(raw)
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      alertError(tr("Foiz 0 dan 100 gacha bo'lsin", 'Процент от 0 до 100'))
      setDraft(String(percent))
      return
    }
    if (v === percent) return
    send(v, () => toast(`${shortName(staff.fullName)}: ${label} ${v}%`))
  }
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-[3.75rem] text-[11px] text-slate-500">{label}</span>
      <div className="relative w-[4.5rem]">
        <input
          className="input input-sm pr-6 text-right tabular-nums"
          inputMode="decimal"
          value={draft}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
            if (e.key === 'Escape') setDraft(String(percent))
          }}
          aria-label={`${tr('Ulush foizi', 'Процент доли')}: ${label}`}
        />
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-slate-400">%</span>
      </div>
      {isDefault ? (
        <span className="text-[11px] text-slate-400">{tr('standart', 'стандарт')}</span>
      ) : (
        <button
          type="button"
          className="grid size-6 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          title={tr(`Standartga qaytarish (${fallback}%)`, `Вернуть стандарт (${fallback}%)`)}
          disabled={busy}
          onClick={() => send(undefined, () => setDraft(String(fallback)))}
        >
          <RotateCcw size={13} />
        </button>
      )}
    </div>
  )
}

/** Yo'llanma ulushi — toifalar bo'yicha oralig'i ("5–20%"); ochiq oyda bosilsa — tahrirlash oynasi. */
function ReferralCell({ staff, percents, frozen, onEdit }: { staff: Staff | undefined; percents: Record<string, number>; frozen: boolean; onEdit: () => void }) {
  const tr = useTr()
  const db = useDb()
  const label = tr("yo'llanma", 'направл.')
  const range = referralRange(db, percents)
  if (frozen || !staff)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums" title={tr('Oy yopilgan — foiz muzlatilgan', 'Месяц закрыт — процент зафиксирован')}>
        <Lock size={12} className="text-slate-400" />
        {range} <span className="text-[11px] font-normal text-slate-400">{label}</span>
      </span>
    )
  const isDefault = !staff.referralPercents || Object.keys(staff.referralPercents).length === 0
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-[3.75rem] text-[11px] text-slate-500">{label}</span>
      <button
        type="button"
        onClick={onEdit}
        title={tr("Toifalar bo'yicha foizni o'zgartirish", 'Изменить проценты по категориям')}
        className="inline-flex h-7 w-[4.5rem] cursor-pointer items-center justify-between gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[13px] font-semibold text-slate-800 tabular-nums hover:border-brand-300 hover:text-brand-700"
      >
        <span className="truncate">{range}</span>
        <SlidersHorizontal size={12} className="shrink-0 text-slate-400" />
      </button>
      <span className="text-[11px] text-slate-400">{isDefault ? tr('standart', 'стандарт') : tr('alohida', 'свои')}</span>
    </div>
  )
}

/** Vrachning yo'llanma ulushi — toifalar bo'yicha (bo'sh — standart). */
function ReferralModal({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const tr = useTr()
  const db = useDb()
  const [draft, setDraft] = useState<PercentDraft>(() => toPercentDraft(staff.referralPercents))
  const [busy, run] = useBusy()
  const parsed = parsePercentDraft(draft)
  const save = () => {
    if (parsed.bad.length) {
      alertError(tr("Foiz 0 dan 100 gacha bo'lsin", 'Процент от 0 до 100'))
      return
    }
    void run(async () => {
      await setReferralPercents(staff.id, parsed.percents)
      toast(`${shortName(staff.fullName)}: ${tr("yo'llanma foizlari saqlandi", 'проценты за направление сохранены')}`)
      onClose()
    })
  }
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      icon={SlidersHorizontal}
      title={tr("Yo'llanma ulushi — toifalar bo'yicha", 'Доля за направление — по категориям')}
      subtitle={`${staff.fullName} · ${tr("bo'sh — standart (kulrang raqam, Sozlamalardan)", 'пусто — стандарт (серое число, из Настроек)')}`}
      footer={
        <>
          <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft({})} disabled={Object.values(draft).every((v) => v.trim() === '')}>
            {tr('Hammasi standart', 'Всё по стандарту')}
          </Button>
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Save} loading={busy} onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <ReferralPercentsGrid value={draft} onChange={setDraft} standardOf={(c) => categoryReferralPercent(db, c)} bad={parsed.bad} />
      <p className="mt-3 text-xs text-slate-400">{tr("O'zgarish faqat yopilmagan oylarga ta'sir qiladi.", 'Изменение влияет только на незакрытые месяцы.')}</p>
    </Modal>
  )
}

export default function PayrollPage() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const current = monthOf(todayISO())
  const [month, setMonth] = useState(current)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [referralFor, setReferralFor] = useState<Staff | null>(null)
  // oyni yopish (sarlavhadagi tugma) va qatordagi amallar (to'landi / qayta ochish) — alohida holat
  const [closing, runClose] = useBusy()
  const [rowBusy, runRow] = useBusy()

  const rows = useMemo(() => payrollMonth(db, month), [db, month])
  const revenue = useMemo(() => revenueTotal(db, monthRange(month)), [db, month])
  const detail = rows.find((r) => r.staffId === detailId) ?? null
  const setDetail = (r: PayrollRow | null) => setDetailId(r?.staffId ?? null)
  const staffOf = (id: string) => db.staff.find((s) => s.id === id)

  const closed = rows.filter((r) => r.record)
  const allClosed = rows.length > 0 && closed.length === rows.length
  const allPaid = allClosed && rows.every((r) => r.record?.paidAt)
  const totalBase = rows.reduce((s, r) => s + r.base, 0)
  const totalAmount = rows.reduce((s, r) => s + r.amount, 0)
  const paidAmount = rows.reduce((s, r) => s + (r.record?.paidAt ? r.amount : 0), 0)
  const partTotals = SHARE_BASES.map((b) => rows.reduce((s, r) => s + (r.parts.find((p) => p.basis === b)?.amount ?? 0), 0))
  const isFuture = month > current

  const closeMonth = async () => {
    const midMonth = month === current
    const ok = await confirmDialog(
      tr(`${monthTitle(tr, month)} oyini yopasizmi?`, `Закрыть ${monthTitle(tr, month)}?`),
      tr(
        `Har bir xodimning foizi va summasi muzlatiladi — keyin foizni o'zgartirsangiz, bu oyga ta'sir qilmaydi.${midMonth ? ' Diqqat: oy hali tugamagan, keyingi to\'lovlar bu oylikka kirmaydi.' : ''}`,
        `Процент и сумма каждого сотрудника будут зафиксированы — последующие изменения процента не повлияют на этот месяц.${midMonth ? ' Внимание: месяц ещё не закончился, дальнейшие оплаты не войдут.' : ''}`,
      ),
      tr('Oyni yopish', 'Закрыть месяц'),
      midMonth,
    )
    if (!ok) return
    await runClose(async () => {
      const n = await closePayroll({ month, by: me.id })
      toast(tr(`${n} ta oylik yopildi`, `Закрыто ведомостей: ${n}`))
    })
  }

  const markPaid = (r: PayrollRow, paid: boolean) => {
    if (!r.record) return
    const id = r.record.id
    void runRow(async () => {
      await setPayrollPaid(id, me.id, paid)
      toast(paid ? tr("To'landi deb belgilandi", 'Отмечено как выплачено') : tr("To'lov belgisi olib tashlandi", 'Отметка о выплате снята'), paid ? 'success' : 'info')
    })
  }

  const reopen = async (r: PayrollRow) => {
    if (!r.record) return
    const ok = await confirmDialog(
      tr('Oylikni qayta ochasizmi?', 'Открыть ведомость заново?'),
      tr('Yana jonli hisob bo\'ladi — joriy foiz bo\'yicha qayta hisoblanadi.', 'Снова станет «живым» расчётом по текущему проценту.'),
      tr('Qayta ochish', 'Открыть'),
    )
    if (!ok) return
    // to'langan bo'lsa server rad etadi (payroll_paid) — oyna chiqadi
    const id = r.record.id
    await runRow(() => reopenPayroll(id))
  }

  const exportCsv = () => {
    downloadCsv(
      `ulush-${month}`,
      [
        tr('Xodim', 'Сотрудник'),
        tr('Lavozim', 'Должность'),
        tr('Xizmat %', 'Услуги %'),
        tr("Yo'llanma %", 'Направл. %'),
        tr('Palata %', 'Палата %'),
        ...SHARE_BASES.map((b) => shareBasisLabel(tr, b)),
        tr('Tushum (asos)', 'Выручка (база)'),
        tr('Oylik', 'Зарплата'),
        tr('Holat', 'Статус'),
      ],
      rows.map((r) => {
        const s = staffOf(r.staffId)
        return [
          s?.fullName ?? '',
          s ? roleLabel(tr, s.role) : '',
          r.percent,
          s?.role === 'doctor' ? referralRange(db, r.referralPercents) : '',
          s?.role === 'doctor' ? r.stayPercent : '',
          ...SHARE_BASES.map((b) => r.parts.find((p) => p.basis === b)?.amount ?? 0),
          r.base,
          r.amount,
          r.record?.paidAt ? tr("To'landi", 'Выплачено') : r.record ? tr('Yopildi', 'Закрыто') : tr('Hisoblanmoqda', 'Начисляется'),
        ]
      }),
    )
  }

  const banner = allPaid
    ? { icon: BadgeCheck, cls: 'border-aqua-200 bg-aqua-50 text-aqua-800', text: tr("Oy yopilgan va oyliklar to'langan", 'Месяц закрыт, зарплата выплачена') }
    : allClosed
      ? {
          icon: Lock,
          cls: 'border-brand-200 bg-brand-50 text-brand-800',
          text: `${tr('Oy yopilgan', 'Месяц закрыт')} — ${fmtDate(closed[0]?.record?.closedAt)}. ${tr("Foiz va summalar muzlatilgan; to'lovni belgilang.", 'Проценты и суммы зафиксированы; отметьте выплату.')}`,
        }
      : closed.length > 0
        ? { icon: Lock, cls: 'border-amber-200 bg-amber-50 text-amber-800', text: tr('Qisman yopilgan: ayrim xodimlar hali jonli hisobda', 'Частично закрыт: часть сотрудников ещё в «живом» расчёте') }
        : { icon: Radio, cls: 'border-brand-200 bg-sky-soft text-brand-800', text: tr("Jonli hisob — joriy foizlar bo'yicha. Oy yopilganda muzlatiladi.", 'Живой расчёт — по текущим процентам. При закрытии месяца фиксируется.') }

  return (
    <div>
      <PageHeader
        icon={HandCoins}
        title={tr('Vrachlar ulushi va oylik', 'Доля врачей и зарплата')}
        subtitle={tr("Kassaga tushgan to'lovlardan foiz — oylik shu ulushdan iborat", 'Процент от поступивших оплат — зарплата состоит из этой доли')}
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} max={current} />
            <Button icon={Download} onClick={exportCsv} disabled={rows.length === 0}>
              CSV
            </Button>
            {!allClosed && !isFuture && rows.length > 0 && (
              <Button variant="primary" icon={Lock} loading={closing} onClick={closeMonth}>
                {tr('Oyni yopish', 'Закрыть месяц')}
              </Button>
            )}
          </>
        }
      />

      <div className={`mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-[13px] font-medium ${banner.cls}`}>
        <banner.icon size={16} className="shrink-0" />
        {banner.text}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={tr('Shu oy tushumi', 'Выручка за месяц')} value={<Money n={revenue} />} hint={tr("Kassaga tushgan barcha to'lovlar", 'Все поступившие оплаты')} icon={Wallet} />
        <StatTile
          label={tr('Ulush hisoblangan tushum', 'Выручка с начислением доли')}
          value={<Money n={totalBase} />}
          hint={tr("UZI/EKG ikki marta: yo'llagan va bajargan vrachga", 'УЗИ/ЭКГ дважды: направившему и выполнившему')}
          icon={HandCoins}
          accent="aqua"
        />
        <StatTile label={tr('Jami oylik', 'Итого зарплата')} value={<Money n={totalAmount} />} hint={`${rows.length} ${tr('xodim', 'сотрудник(ов)')}`} icon={BadgeCheck} accent="navy" />
        <StatTile
          label={tr("To'langan / to'lanmagan", 'Выплачено / к выплате')}
          value={<Money n={paidAmount} />}
          hint={`${tr("to'lanmagan", 'к выплате')}: ${fmtMoney(totalAmount - paidAmount)}`}
          icon={Wallet}
          accent={totalAmount - paidAmount > 0 && allClosed ? 'amber' : 'brand'}
        />
      </div>

      <Card className="mb-5 overflow-hidden">
        <CardHeader icon={HandCoins} title={`${tr('Oylik jadvali', 'Ведомость')} — ${monthTitle(tr, month)}`} subtitle={tr("Har ustunda: ulush summasi · soni va tushum", 'В каждой колонке: доля · кол-во и выручка')} />
        {rows.length === 0 ? (
          <EmptyState icon={HandCoins} title={tr("Ulush oladigan xodim yo'q", 'Нет сотрудников с долей')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Xodim', 'Сотрудник')}</th>
                  <th>{tr('Foiz', 'Процент')}</th>
                  {SHARE_BASES.map((b) => (
                    <th key={b} className="text-right">
                      {b === 'stay' ? tr('Palata', 'Палата') : b === 'performed' ? tr('Bajargan', 'Выполнено') : shareBasisLabel(tr, b)}
                    </th>
                  ))}
                  <th className="text-right">{tr('Tushum', 'Выручка')}</th>
                  <th className="text-right">{tr('Oylik', 'Зарплата')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                  <th className="text-right">{tr('Amallar', 'Действия')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const s = staffOf(r.staffId)
                  return (
                    <tr key={r.staffId}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={s?.fullName ?? '?'} size={32} />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800">{s?.fullName ?? '—'}</div>
                            <div className="truncate text-xs text-slate-500">{s?.specialty ? loc(s.specialty) : s ? roleLabel(tr, s.role) : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="space-y-1">
                          <PercentCell
                            kind="share"
                            key={`${r.staffId}.share.${r.percent}.${month}`}
                            staff={s}
                            percent={r.percent}
                            frozen={!!r.record}
                            fallback={s && SHARE_ROLES.includes(s.role) ? db.settings.defaultSharePercent : 0}
                          />
                          {s?.role === 'doctor' && <ReferralCell staff={s} percents={r.referralPercents} frozen={!!r.record} onEdit={() => setReferralFor(s)} />}
                          {s?.role === 'doctor' && (
                            <PercentCell
                              kind="stay"
                              key={`${r.staffId}.stay.${r.stayPercent}.${month}`}
                              staff={s}
                              percent={r.stayPercent}
                              frozen={!!r.record}
                              fallback={db.settings.defaultStayPercent ?? 0}
                            />
                          )}
                        </div>
                      </td>
                      {SHARE_BASES.map((b) => {
                        const p = r.parts.find((x) => x.basis === b)
                        return (
                          <td key={b} className="text-right whitespace-nowrap">
                            {p && p.count > 0 ? (
                              <>
                                <div className="font-medium text-slate-800 tabular-nums">{fmtMoney(p.amount)}</div>
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  {p.count} {tr('ta', 'шт.')} · {fmtMoney(p.base)}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="text-right whitespace-nowrap text-slate-600 tabular-nums">{fmtMoney(r.base)}</td>
                      <td className="text-right text-[15px] whitespace-nowrap font-bold text-brand-950 tabular-nums">{fmtMoney(r.amount)}</td>
                      <td className="whitespace-nowrap">
                        {r.record?.paidAt ? (
                          <Badge tone="aqua" icon={BadgeCheck}>
                            {tr("To'landi", 'Выплачено')} {fmtDate(r.record.paidAt)}
                          </Badge>
                        ) : r.record ? (
                          <Badge tone="blue" icon={Lock}>
                            {tr('Yopildi', 'Закрыто')}
                          </Badge>
                        ) : (
                          <Badge tone="amber" dot>
                            {tr('Hisoblanmoqda', 'Начисляется')}
                          </Badge>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="xs" variant="soft" icon={Eye} onClick={() => setDetail(r)}>
                            {tr('Batafsil', 'Подробно')}
                          </Button>
                          {r.record && !r.record.paidAt && (
                            <>
                              <Button size="xs" variant="primary" icon={BadgeCheck} disabled={rowBusy} onClick={() => markPaid(r, true)}>
                                {tr("To'landi", 'Выплачено')}
                              </Button>
                              <Button size="xs" variant="ghost" icon={LockOpen} title={tr('Qayta ochish', 'Открыть заново')} disabled={rowBusy} onClick={() => reopen(r)} />
                            </>
                          )}
                          {r.record?.paidAt && (
                            <Button size="xs" variant="ghost" icon={Undo2} title={tr("To'lov belgisini bekor qilish", 'Снять отметку о выплате')} disabled={rowBusy} onClick={() => markPaid(r, false)} />
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/80 font-semibold text-slate-800">
                  <td className="px-3 py-3" colSpan={2}>
                    {tr('Jami', 'Итого')}
                  </td>
                  {partTotals.map((v, i) => (
                    <td key={SHARE_BASES[i]} className="px-3 py-3 text-right tabular-nums">
                      {fmtMoney(v)}
                    </td>
                  ))}
                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{fmtMoney(totalBase)}</td>
                  <td className="px-3 py-3 text-right text-[15px] whitespace-nowrap font-bold text-brand-950 tabular-nums">{fmtMoney(totalAmount)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <details className="card group overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 select-none">
          <div className="grid size-9 place-items-center rounded-xl bg-sky-soft text-brand-600">
            <Info size={18} />
          </div>
          <div className="flex-1 text-[15px] font-semibold text-brand-950">{tr('Ulush qanday hisoblanadi?', 'Как считается доля?')}</div>
          <span className="text-xs text-slate-400 group-open:hidden">{tr('Ochish', 'Открыть')}</span>
        </summary>
        <div className="grid gap-x-8 gap-y-2 border-t border-slate-100 px-5 py-4 text-[13px] leading-relaxed text-slate-600 md:grid-cols-2">
          <p>
            <b className="text-slate-800">{tr('Qachon:', 'Когда:')}</b>{' '}
            {tr("pul kassaga tushgan kuni (to'lov sanasi) hisoblanadi. Bepul qayta ko'rik ulush bermaydi.", 'в день поступления оплаты в кассу. Бесплатный повторный приём доли не даёт.')}
          </p>
          <p>
            <b className="text-slate-800">{shareBasisLabel(tr, 'consult')}:</b> {tr("qabul to'lovidan — qabul qilgan vrachga.", 'с оплаты приёма — принявшему врачу.')}
          </p>
          <p>
            <b className="text-slate-800">{shareBasisLabel(tr, 'referral')}:</b>{' '}
            {tr(
              "lab, IFA, UZI, EKG, fizio, massaj va boshqa toifalar — yo'llagan vrachga, shu toifa foizi bilan. Statsionar bemorni registratura yo'llasa — davolovchi vrachga, ambulator bemorni — hech kimga.",
              'лаб., ИФА, УЗИ, ЭКГ, физио, массаж и др. категории — направившему врачу, по проценту этой категории. Стационарного пациента направила регистратура — лечащему врачу, амбулаторного — никому.',
            )}
          </p>
          <p>
            <b className="text-slate-800">{shareBasisLabel(tr, 'stay')}:</b> {tr(
              "palata narxi × yotgan kunlar — bemorni yotqizgan vrachga, uning palata foizi bilan. Bemor chiqib, hisobi kassada yopilgan kuni yoziladi.",
              'цена палаты × дни — врачу, который положил пациента, по его проценту за палату. Начисляется в день, когда счёт после выписки закрыт в кассе.',
            )}
          </p>
          <p>
            <b className="text-slate-800">{shareBasisLabel(tr, 'performed')}:</b>{' '}
            {tr("UZI/EKG ni bajargan vrachga; boshqa xodimlarga — faqat Xodimlar bo'limida foiz qo'yilsa.", 'врачу, выполнившему УЗИ/ЭКГ; другим сотрудникам — только если в разделе «Сотрудники» задан процент.')}
          </p>
          <p>
            <b className="text-slate-800">{tr('Foiz:', 'Процент:')}</b>{' '}
            {tr(
              `xizmat (qabul, bajargan) — standart ${db.settings.defaultSharePercent}%, palata — standart ${db.settings.defaultStayPercent ?? 0}%, yo'llanma — har bir toifaga o'z foizi (standart ${referralRange(db, standardReferralPercents(db))}, Sozlamalar); har bir vrachga alohida o'zgartirish mumkin. Oy yopilganda foizlar va summa muzlatiladi.`,
              `услуги (приём, выполнение) — стандарт ${db.settings.defaultSharePercent}%, палата — стандарт ${db.settings.defaultStayPercent ?? 0}%, направление — свой процент у каждой категории (стандарт ${referralRange(db, standardReferralPercents(db))}, Настройки); для каждого врача можно задать свои. При закрытии месяца проценты и сумма фиксируются.`,
            )}
          </p>
        </div>
      </details>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        size="xl"
        icon={HandCoins}
        title={detail ? `${staffOf(detail.staffId)?.fullName ?? ''} — ${monthTitle(tr, month)}` : ''}
        subtitle={detail ? `${detail.percent}%${staffOf(detail.staffId)?.role === 'doctor' ? ` · ${tr("yo'llanma", 'направл.')} ${referralRange(db, detail.referralPercents)} · ${tr('palata', 'палата')} ${detail.stayPercent}%` : ''} · ${tr('tushum', 'выручка')} ${fmtMoney(detail.base)} · ${tr('ulush', 'доля')} ${fmtMoney(detail.amount)}` : undefined}
        footer={
          detail && (
            <>
              <Button
                icon={Download}
                onClick={() => exportEarningsCsv(`ulush-${month}-${staffOf(detail.staffId)?.login ?? detail.staffId}`, detail.items, db, tr, loc)}
                disabled={detail.items.length === 0}
              >
                CSV
              </Button>
              <Button variant="soft" onClick={() => setDetail(null)}>
                {tr('Yopish', 'Закрыть')}
              </Button>
            </>
          )
        }
      >
        {detail && (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {detail.parts.map((p) => (
                <div key={p.basis} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <div className="text-xs text-slate-500">{shareBasisLabel(tr, p.basis)}</div>
                  <div className="text-[15px] font-semibold text-slate-800 tabular-nums">{fmtMoney(p.amount)}</div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {p.count} {tr('ta', 'шт.')} · {fmtMoney(p.base)}
                  </div>
                </div>
              ))}
            </div>
            <EarningsItemsTable items={detail.items} perPage={10} />
          </>
        )}
      </Modal>

      {referralFor && <ReferralModal key={referralFor.id} staff={referralFor} onClose={() => setReferralFor(null)} />}
    </div>
  )
}
