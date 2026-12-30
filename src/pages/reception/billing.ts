import type { LucideIcon } from 'lucide-react'
import { Banknote, CreditCard, Landmark, WalletCards } from 'lucide-react'
import { useState } from 'react'
import { useMe } from '@/app/session'
import { useDb } from '@/data/db'
import { orderQtySuffix, stayBill } from '@/domain/clinic'
import { fmtMoney } from '@/domain/format'
import { PAY_METHODS } from '@/domain/labels'
import { checkoutProblem, discountFromPercent, discountLimit, isDeposit, stayPrepaid, type CheckoutInput, type CheckoutProblem } from '@/domain/payments'
import type { Db, Order, Payment, PaymentMethod, PayMethod, Stay } from '@/domain/types'
import { useLoc, useTr, type Tr } from '@/i18n'

export const PAY_ICONS: Record<PaymentMethod, LucideIcon> = {
  cash: Banknote,
  card: CreditCard,
  transfer: Landmark,
  mixed: WalletCards,
}

/** Buyurtma nomi + miqdor: "Massaj — 10 seans × 3 birlik" */
export function useOrderLabel(): (o: Order) => string {
  const tr = useTr()
  const loc = useLoc()
  return (o) => loc(o.title) + tr(orderQtySuffix(o, 'uz'), orderQtySuffix(o, 'ru'))
}

/** Statsionar bemor to'lashi kerak bo'lgan summa: hisob − oldindan to'langani (manfiy — qaytariladi). */
export const stayDue = (db: Db, stay: Stay): number => stayBill(db, stay).total - stayPrepaid(db, stay.id)

/** Statsionar cheki nima ekani (ambulator chekda — yo'q). */
export function stayPaymentLabel(tr: Tr, p: Payment): string | undefined {
  if (!p.stayId) return undefined
  if (!isDeposit(p)) return tr('Statsionar yakuniy hisob', 'Итоговый расчёт стационара')
  return p.amount < 0 ? tr("Oldindan to'lov qaytarildi", 'Возврат предоплаты') : tr("Oldindan to'lov", 'Предоплата')
}

/** Statsionarning yakuniy hisobi — A4 varaqda, qolgan hamma cheklar — termal chek. */
export const printsOnA4 = (p: Payment): boolean => !!p.stayId && !isDeposit(p)
export const paymentPrintPath = (p: Payment): string => (printsOnA4(p) ? `/print/stay-bill/${p.stayId}` : `/print/receipt/${p.id}`)

// ─────────────────────────── to'lov: usul, aralash, chegirma ───────────────────────────

export const digits = (s: string) => Number(s.replace(/\D/g, '')) || 0
const EMPTY_SPLIT: Record<PayMethod, string> = {
  cash: '',
  card: '',
  transfer: '',
}

/** Aralash to'lovda qolgan summa qaysi usulga avtomatik yoziladi: naqd → karta, karta → naqd, o'tkazma → karta. */
const PARTNER: Record<PayMethod, PayMethod> = {
  cash: 'card',
  card: 'cash',
  transfer: 'card',
}

/**
 * `edited` usulga kiritilgan summani saqlab, qolganini juftiga yozadi — bo'linish doim `net` ga teng bo'ladi.
 * Masalan, net 50 000, naqd 30 000 → karta 20 000. Kiritilgan summa `net` dan oshmaydi.
 */
export function balanceSplit(split: Record<PayMethod, string>, edited: PayMethod, net: number): Record<PayMethod, string> {
  const total = Math.max(0, net)
  const partner = PARTNER[edited]
  const third = PAY_METHODS.find((m) => m !== edited && m !== partner) ?? 'transfer'
  const v = Math.min(digits(split[edited]), total)
  const t = Math.min(digits(split[third]), total - v)
  const str = (n: number) => (n ? String(n) : '')
  return {
    ...EMPTY_SPLIT,
    [edited]: str(v),
    [partner]: str(total - v - t),
    [third]: str(t),
  }
}

export interface CheckoutState {
  method: PaymentMethod
  split: Record<PayMethod, string>
  discountOn: boolean
  mode: 'percent' | 'sum'
  value: string
  reason: string
}

/**
 * Kassa formasi holati: `subtotal` — chegirmagacha jami, `prepaid` — oldindan to'langani. `net` — olinadigan summa
 * (manfiy — bemorga qaytariladi). `input` — pay()/settleStay() uchun tayyor.
 */
export function useCheckout(subtotal: number, prepaid = 0) {
  const db = useDb()
  const me = useMe()
  const [s, setS] = useState<CheckoutState>({
    method: 'cash',
    split: EMPTY_SPLIT,
    discountOn: false,
    mode: 'percent',
    value: '',
    reason: '',
  })
  const limit = discountLimit(db.settings, me.role)
  const raw = Number(s.value.replace(',', '.').replace(/[^\d.]/g, '')) || 0
  const discount = !s.discountOn || subtotal <= 0 ? 0 : s.mode === 'percent' ? discountFromPercent(subtotal, raw) : Math.round(raw)
  const net = subtotal - discount - prepaid
  // summa o'zgarsa (chegirma, xizmat belgilash) — aralash bo'linish qayta moslanadi: naqd saqlanadi, qolgani kartaga
  const [seenNet, setSeenNet] = useState(net)
  if (seenNet !== net) {
    setSeenNet(net)
    // qaytariladigan (yoki to'lov qolmagan) hisobda aralash usul bo'lmaydi
    if (s.method === 'mixed') setS((cur) => (prepaid > 0 && net <= 0 ? { ...cur, method: 'cash' } : { ...cur, split: balanceSplit(cur.split, 'cash', net) }))
  }
  const input: CheckoutInput = {
    method: s.method,
    split: s.method === 'mixed' ? PAY_METHODS.map((m) => ({ method: m, amount: digits(s.split[m]) })) : undefined,
    discount: discount
      ? {
          amount: discount,
          percent: s.mode === 'percent' ? raw : undefined,
          reason: s.reason,
        }
      : undefined,
  }
  const problem = subtotal > 0 ? checkoutProblem(subtotal, input, limit, prepaid) : undefined
  const splitSum = PAY_METHODS.reduce((sum, m) => sum + digits(s.split[m]), 0)
  return { s, setS, limit, subtotal, prepaid, discount, net, input, problem, splitSum }
}
export type Checkout = ReturnType<typeof useCheckout>

export function checkoutProblemText(tr: Tr, co: Checkout): string | undefined {
  const map: Record<CheckoutProblem, string> = {
    discount_range: tr('Chegirma jami summadan oshmasligi kerak', 'Скидка не может превышать сумму'),
    discount_limit: tr(`Chegirma ${co.limit}% dan oshmasligi kerak`, `Скидка не более ${co.limit}%`),
    discount_reason: tr('Chegirma sababini yozing', 'Укажите причину скидки'),
    split_parts: tr("Aralash to'lovda kamida 2 ta usulga summa kiriting", 'Для смешанной оплаты укажите суммы минимум для 2 способов'),
    split_sum: tr(
      `Bo'lingan summalar ${fmtMoney(co.net)} ga teng bo'lishi kerak (hozir ${fmtMoney(co.splitSum)})`,
      `Сумма частей должна быть ${fmtMoney(co.net)} (сейчас ${fmtMoney(co.splitSum)})`,
    ),
  }
  return co.problem && map[co.problem]
}
