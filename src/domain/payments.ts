import type { ClinicSettings, Db, ID, Payment, PaymentDiscount, PaymentLine, PaymentMethod, PaymentTender, Role } from './types'

/**
 * Kassa qoidalari:
 *  - aralash to'lov: chek bitta, summa vositalarga bo'linadi (masalan, naqd + karta), yig'indisi = to'lanadigan summa;
 *  - chegirma: so'mda yoki foizda, sababi majburiy; kassir (qabulxona) uchun chegara sozlamalarda (standart 20%),
 *    admin — cheklovsiz. Chegirma chek qatorlariga narxiga mutanosib taqsimlanadi, shuning uchun tushum hisobotlari
 *    va vrach ulushi haqiqatda to'langan summadan hisoblanadi;
 *  - statsionar oldindan to'lovi: alohida chek (qabul qilingan kuni tushumga kiradi). Yakuniy hisobda ishlar to'liq
 *    yoziladi, oldindan to'langani manfiy qator bo'lib ayiriladi — pul ikki marta hisoblanmaydi. Ortiqchasi bemorga
 *    qaytariladi (chek summasi manfiy).
 */

export const DEFAULT_MAX_DISCOUNT = 20

export interface CheckoutInput {
  method: PaymentMethod
  /** faqat method = 'mixed' */
  split?: PaymentTender[]
  discount?: PaymentDiscount
}

/** Chekdagi to'lov vositalari: aralash bo'lsa — bo'linishi, aks holda bitta vosita. */
export function paymentTenders(p: Pick<Payment, 'method' | 'split' | 'amount'>): PaymentTender[] {
  if (p.method === 'mixed') return p.split?.length ? p.split : [{ method: 'cash', amount: p.amount }]
  return [{ method: p.method, amount: p.amount }]
}

/** Rol bo'yicha chegirma chegarasi, %. */
export function discountLimit(settings: ClinicSettings, role: Role): number {
  return role === 'admin' ? 100 : (settings.maxDiscountPercent ?? DEFAULT_MAX_DISCOUNT)
}

/** Foizdan so'mga (butun so'm). */
export function discountFromPercent(subtotal: number, percent: number): number {
  return Math.round((subtotal * percent) / 100)
}

/** Chegirmani qatorlarga narxiga mutanosib taqsimlash; yaxlitlash qoldig'i eng katta qatorga. */
export function distributeDiscount(lines: PaymentLine[], discount: number): PaymentLine[] {
  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  if (discount <= 0 || subtotal <= 0) return lines
  let left = discount
  const out = lines.map((l) => {
    const cut = Math.floor((discount * l.amount) / subtotal)
    left -= cut
    return { ...l, gross: l.amount, amount: l.amount - cut }
  })
  if (left > 0) {
    let big = 0
    for (let i = 1; i < out.length; i++) if (out[i].amount > out[big].amount) big = i
    out[big].amount -= left
  }
  return out
}

// ─────────────────────────── statsionar oldindan to'lovi ───────────────────────────

/** Qabulxona oynasida oldindan yozib qo'yiladigan summa (o'zgartirsa bo'ladi). */
export const DEFAULT_DEPOSIT = 1_000_000

/** Oldindan to'lov (yoki uni bekor qilish) cheki — yakuniy hisob-kitob emas. */
export function isDeposit(p: Pick<Payment, 'stayId' | 'lines'>): boolean {
  return !!p.stayId && p.lines.every((l) => l.kind === 'deposit')
}

/** Statsionarning amaldagi oldindan to'lovlari (bekor qilinganlarisiz). */
export function stayDeposits(db: Pick<Db, 'payments'>, stayId: ID): Payment[] {
  const list = db.payments.filter((p) => p.stayId === stayId && isDeposit(p))
  const undone = new Set(list.filter((p) => p.amount < 0).map((p) => p.lines[0].refId))
  return list.filter((p) => p.amount > 0 && !undone.has(p.id)).sort((a, b) => a.no - b.no)
}

/** Oldindan to'langan jami summa. */
export function stayPrepaid(db: Pick<Db, 'payments'>, stayId: ID): number {
  return stayDeposits(db, stayId).reduce((s, p) => s + p.amount, 0)
}

export type CheckoutProblem = 'discount_range' | 'discount_limit' | 'discount_reason' | 'split_parts' | 'split_sum'

/** To'lovni tekshirish ([prepaid] — oldindan to'langani). Muammo bo'lmasa — undefined. */
export function checkoutProblem(subtotal: number, input: CheckoutInput, limitPercent: number, prepaid = 0): CheckoutProblem | undefined {
  const d = input.discount
  const discount = d?.amount ?? 0
  if (d) {
    if (!Number.isFinite(discount) || discount < 0 || discount > subtotal) return 'discount_range'
    if (subtotal > 0 && (discount / subtotal) * 100 > limitPercent + 1e-9) return 'discount_limit'
    if (discount > 0 && !d.reason.trim()) return 'discount_reason'
  }
  const net = subtotal - discount - prepaid
  if (input.method === 'mixed' && net > 0) {
    const parts = (input.split ?? []).filter((p) => p.amount > 0)
    if (parts.length < 2 || new Set(parts.map((p) => p.method)).size !== parts.length) return 'split_parts'
    if (parts.reduce((s, p) => s + p.amount, 0) !== net) return 'split_sum'
  }
  return undefined
}

/** Chek maydonlarini yig'ish (pay / settleStay ichida). [deposit] — oldindan to'langanini ayiradigan (manfiy) qator. */
export function buildCheckout(
  lines: PaymentLine[],
  input: CheckoutInput,
  limitPercent: number,
  deposit?: PaymentLine,
): Pick<Payment, 'amount' | 'method' | 'split' | 'subtotal' | 'discount' | 'lines'> {
  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  const prepaid = deposit ? -deposit.amount : 0
  const problem = checkoutProblem(subtotal, input, limitPercent, prepaid)
  if (problem) throw new Error(`To'lov ma'lumotlari noto'g'ri: ${problem}`)
  const discount = input.discount && input.discount.amount > 0 ? { ...input.discount, reason: input.discount.reason.trim() } : undefined
  const net = subtotal - (discount?.amount ?? 0) - prepaid
  const mixed = input.method === 'mixed' && net > 0
  return {
    amount: net,
    method: mixed ? 'mixed' : input.method === 'mixed' ? 'cash' : input.method,
    split: mixed ? input.split!.filter((p) => p.amount > 0) : undefined,
    subtotal: discount ? subtotal : undefined,
    discount,
    lines: [...(discount ? distributeDiscount(lines, discount.amount) : lines), ...(deposit ? [deposit] : [])],
  }
}
