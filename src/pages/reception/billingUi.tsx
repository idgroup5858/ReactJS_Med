import { BadgePercent } from 'lucide-react'
import { Fragment } from 'react'
import { cx } from '@/components/ui/cx'
import { useDb } from '@/data/db'
import type { StayBill } from '@/domain/clinic'
import { fmtDate, fmtMoney } from '@/domain/format'
import { categoryLabel, PAY_METHODS, payMethodLabel } from '@/domain/labels'
import type { PaymentMethod, PayMethod } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { balanceSplit, digits, PAY_ICONS, useOrderLabel, type Checkout, type CheckoutState } from './billing'

// ─────────────────────────── to'lov: usul, aralash, chegirma ───────────────────────────

const METHODS: PaymentMethod[] = [...PAY_METHODS, 'mixed']
/** To'lov usuli (naqd / karta / o'tkazma / aralash), aralashda bo'linish, chegirma. */
export function CheckoutForm({ co }: { co: Checkout }) {
  const tr = useTr()
  const { s, setS, net } = co
  const set = (patch: Partial<CheckoutState>) => setS((cur) => ({ ...cur, ...patch }))

  const pickMethod = (m: PaymentMethod) => {
    if (m === 'mixed' && s.method !== 'mixed') {
      // standart: yarmi naqd, yarmi karta (1000 so'mgacha yaxlitlab)
      const cash = Math.round(net / 2 / 1000) * 1000
      set({
        method: m,
        split: balanceSplit({ cash: String(cash), card: '', transfer: '' }, 'cash', net),
      })
    } else set({ method: m })
  }
  // bitta usulga summa yozilsa — qolgani juftiga avtomatik (naqd → karta, karta → naqd, o'tkazma → karta)
  const setPart = (m: PayMethod, v: string) =>
    set({
      split: balanceSplit({ ...s.split, [m]: v.replace(/\D/g, '') }, m, net),
    })
  const left = net - co.splitSum
  // oldindan to'lov hisobni yopgan: ortiqchasi qaytariladi yoki hech narsa olinmaydi
  const covered = co.prepaid > 0 && net <= 0

  const reasons = [
    tr('Doimiy mijoz', 'Постоянный клиент'),
    tr('Nogironlik', 'Инвалидность'),
    tr('Xodim / qarindoshi', 'Сотрудник / родственник'),
    tr('Ijtimoiy yordam', 'Социальная помощь'),
  ]
  const quick = [5, 10, 15, 20, 30, 50].filter((p) => p <= co.limit)

  return (
    <div className="space-y-4">
      {/* usul */}
      <div className={cx(covered && net === 0 && 'hidden')}>
        <div className="label">{covered ? tr('Qaytarish usuli', 'Способ возврата') : tr("To'lov usuli", 'Способ оплаты')}</div>
        <div className={cx('grid gap-2', covered ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4')}>
          {(covered ? PAY_METHODS : METHODS).map((m) => {
            const Icon = PAY_ICONS[m]
            const on = s.method === m
            return (
              <button
                key={m}
                type="button"
                onClick={() => pickMethod(m)}
                className={cx(
                  'flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 px-2 py-2.5 text-[13px] font-semibold transition',
                  on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-600 hover:border-brand-200',
                )}
              >
                <Icon size={20} className={on ? 'text-brand-600' : 'text-slate-400'} />
                {payMethodLabel(tr, m)}
              </button>
            )
          })}
        </div>
      </div>

      {/* aralash: bo'linish */}
      {s.method === 'mixed' && (
        <div className="rounded-xl border border-brand-200 bg-white p-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {PAY_METHODS.map((m) => {
              const Icon = PAY_ICONS[m]
              return (
                <div key={m}>
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Icon size={14} className="text-brand-500" />
                    {payMethodLabel(tr, m)}
                  </div>
                  <input
                    className="input text-right tabular-nums"
                    inputMode="numeric"
                    placeholder="0"
                    value={s.split[m] ? fmtMoney(digits(s.split[m])) : ''}
                    onChange={(e) => setPart(m, e.target.value)}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
            <span className="text-slate-400">
              {tr('Bitta usulga summa yozing — qolgani avtomatik boshqasiga yoziladi', 'Введите сумму в одном способе — остаток запишется автоматически')}
            </span>
            <span className={cx('font-semibold', left === 0 ? 'text-aqua-700' : 'text-amber-700')}>
              {left === 0
                ? tr(`To'liq taqsimlandi · ${fmtMoney(net)}`, `Распределено полностью · ${fmtMoney(net)}`)
                : left > 0
                  ? tr(`Yana ${fmtMoney(left)} taqsimlash kerak`, `Осталось распределить ${fmtMoney(left)}`)
                  : tr(`${fmtMoney(-left)} ortiqcha`, `Лишние ${fmtMoney(-left)}`)}
            </span>
          </div>
        </div>
      )}

      {/* chegirma */}
      <div className={cx('rounded-xl border p-3 transition', s.discountOn ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-white')}>
        <label className="flex cursor-pointer items-center gap-2.5">
          <input type="checkbox" className="size-4 accent-amber-500" checked={s.discountOn} onChange={(e) => set({ discountOn: e.target.checked })} />
          <BadgePercent size={18} className={s.discountOn ? 'text-amber-600' : 'text-slate-400'} />
          <span className="text-sm font-semibold text-slate-700">{tr('Chegirma', 'Скидка')}</span>
          <span className="ml-auto text-[11.5px] text-slate-400">
            {co.limit >= 100 ? tr('cheklovsiz', 'без ограничения') : tr(`eng ko'pi ${co.limit}%`, `не более ${co.limit}%`)}
          </span>
        </label>
        {s.discountOn && (
          <div className="mt-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                {(['percent', 'sum'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set({ mode: m, value: '' })}
                    className={cx('cursor-pointer rounded-md px-3 py-1 text-[13px] font-semibold', s.mode === m ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-100')}
                  >
                    {m === 'percent' ? '%' : tr("so'm", 'сум')}
                  </button>
                ))}
              </div>
              <input
                className="input w-36 text-right tabular-nums"
                inputMode="decimal"
                placeholder={s.mode === 'percent' ? '10' : '50 000'}
                value={s.mode === 'sum' && s.value ? fmtMoney(digits(s.value)) : s.value}
                onChange={(e) =>
                  set({
                    value: s.mode === 'sum' ? e.target.value.replace(/\D/g, '') : e.target.value.replace(/[^\d.,]/g, ''),
                  })
                }
              />
              {s.mode === 'percent' &&
                quick.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => set({ value: String(p) })}
                    className={cx(
                      'cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
                      s.value === String(p) ? 'bg-amber-500 text-white ring-amber-500' : 'bg-white text-amber-700 ring-amber-200 hover:bg-amber-50',
                    )}
                  >
                    {p}%
                  </button>
                ))}
              {co.discount > 0 && <span className="text-sm font-semibold text-amber-700 tabular-nums">−{fmtMoney(co.discount)}</span>}
            </div>
            <div>
              <input className="input" placeholder={tr('Sababi (majburiy)', 'Причина (обязательно)')} value={s.reason} onChange={(e) => set({ reason: e.target.value })} />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {reasons.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => set({ reason: r })}
                    className="cursor-pointer rounded-full bg-white px-2.5 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200 ring-inset hover:bg-slate-50"
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Jami / chegirma / oldindan to'langan / to'lanadi (yoki bemorga qaytariladi). */
export function CheckoutTotals({ co, className }: { co: Checkout; className?: string }) {
  const tr = useTr()
  return (
    <div className={className}>
      {co.discount > 0 && (
        <div className="text-[13px] text-slate-500 tabular-nums">
          <span className="line-through">{fmtMoney(co.subtotal)}</span>
          <span className="ml-2 font-semibold text-amber-700">−{fmtMoney(co.discount)}</span>
        </div>
      )}
      {co.prepaid > 0 && (
        <div className="text-[13px] text-slate-600 tabular-nums">
          {fmtMoney(co.subtotal - co.discount)} − {fmtMoney(co.prepaid)} <span className="text-slate-400">({tr("oldindan to'langan", 'предоплата')})</span>
        </div>
      )}
      <div className={cx('text-xs', co.net < 0 ? 'font-semibold text-rose-600' : 'text-slate-500')}>{co.net < 0 ? tr('Bemorga qaytariladi', 'Вернуть пациенту') : tr("To'lanadi", 'К оплате')}</div>
      <div className={cx('text-3xl font-bold tabular-nums', co.net < 0 ? 'text-rose-700' : 'text-brand-900')}>
        {fmtMoney(Math.abs(co.net))} <span className="text-base font-semibold text-slate-500">{tr("so'm", 'сум')}</span>
      </div>
    </div>
  )
}

/** Statsionar hisobining batafsil jadvali (palata kunlari + statsionar hisobidagi xizmatlar). Ekran va chop etish uchun. */
export function StayBillTable({ bill, print }: { bill: StayBill; print?: boolean }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const orderLabel = useOrderLabel()
  const th = cx('px-2 py-1.5 text-left font-semibold', print ? 'border border-slate-400 bg-slate-100' : 'border-b border-slate-200 text-xs text-slate-500')
  const td = cx('px-2 py-1.5 align-top', print ? 'border border-slate-400' : 'border-b border-slate-100')
  const sub = cx('px-2 py-1.5 font-bold', print ? 'border border-slate-400 bg-slate-50' : 'bg-sky-soft text-brand-900')
  // qator raqamlari: avval palata qatorlari, keyin guruhlar ketma-ket
  const groupStart = bill.groups.map((_, gi) => bill.roomLines.length + bill.groups.slice(0, gi).reduce((s, g) => s + g.orders.length, 0))
  return (
    <table className={cx('w-full border-collapse', print ? 'text-[12px]' : 'text-[13px]')}>
      <thead>
        <tr>
          <th className={cx(th, 'w-8')}>№</th>
          <th className={th}>{tr('Nomi', 'Наименование')}</th>
          <th className={cx(th, 'text-right whitespace-nowrap')}>{tr('Miqdor', 'Кол-во')}</th>
          <th className={cx(th, 'text-right whitespace-nowrap')}>{tr('Narx', 'Цена')}</th>
          <th className={cx(th, 'text-right whitespace-nowrap')}>{tr('Summa', 'Сумма')}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td colSpan={5} className={sub}>
            {tr("Palata (o'rin kunlari)", 'Палата (койко-дни)')}
          </td>
        </tr>
        {bill.roomLines.map((l, li) => {
          const type = db.roomTypes.find((t) => t.id === l.roomTypeId)
          return (
            <tr key={`${l.roomId}-${l.from}`}>
              <td className={td}>{li + 1}</td>
              <td className={td}>
                {tr(`${l.roomNumber}-palata`, `Палата ${l.roomNumber}`)} · {loc(type?.name)}
                <div className="text-[11px] text-slate-500">
                  <span className="whitespace-nowrap">{fmtDate(l.from)}</span> — <span className="whitespace-nowrap">{fmtDate(l.to)}</span>
                </div>
              </td>
              <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>{tr(`${l.days} kun`, `${l.days} дн.`)}</td>
              <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>{fmtMoney(l.rate)}</td>
              <td className={cx(td, 'text-right font-semibold whitespace-nowrap tabular-nums')}>{fmtMoney(l.amount)}</td>
            </tr>
          )
        })}
        {bill.groups.map((g, gi) => (
          <Fragment key={g.category}>
            <tr>
              <td colSpan={5} className={sub}>
                {categoryLabel(tr, g.category)}
              </td>
            </tr>
            {g.orders.map((o, oi) => {
              const qty = o.qty * (o.units ?? 1)
              return (
                <tr key={o.id}>
                  <td className={td}>{groupStart[gi] + oi + 1}</td>
                  <td className={td}>
                    {orderLabel(o)}
                    <div className="text-[11px] text-slate-500">{fmtDate(o.createdAt)}</div>
                  </td>
                  <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>{qty}</td>
                  <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>{fmtMoney(o.unitPrice)}</td>
                  <td className={cx(td, 'text-right font-semibold whitespace-nowrap tabular-nums')}>{fmtMoney(o.total)}</td>
                </tr>
              )
            })}
          </Fragment>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={4} className={cx(td, 'text-right')}>
            {tr('Palata', 'Палата')}
          </td>
          <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>{fmtMoney(bill.roomTotal)}</td>
        </tr>
        <tr>
          <td colSpan={4} className={cx(td, 'text-right')}>
            {tr('Xizmatlar', 'Услуги')}
          </td>
          <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>{fmtMoney(bill.ordersTotal)}</td>
        </tr>
        <tr>
          <td colSpan={4} className={cx(td, 'text-right text-[14px] font-bold')}>
            {tr('JAMI', 'ИТОГО')}
          </td>
          <td className={cx(td, 'text-right text-[14px] font-bold whitespace-nowrap tabular-nums')}>{fmtMoney(bill.total)}</td>
        </tr>
      </tfoot>
    </table>
  )
}
