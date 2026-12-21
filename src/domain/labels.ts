import type { Tr } from '@/i18n'
import { registeredCategory } from './categories'
import { fmtMoney } from './format'
import type {
  BloodGroup,
  Diagnosis,
  EquipmentStatus,
  ExpenseCategory,
  OrderStatus,
  PatientSource,
  Payment,
  PaymentMethod,
  PayMethod,
  Role,
  RxRoute,
  ServiceCategory,
  ShareBasis,
  Sex,
  StockMoveKind,
  Stay,
  StayOutcome,
  TaskStatus,
  VisitStatus,
  Vitals,
} from './types'

/** Yorliqlar — har doim `tr` bilan (komponent ichida chaqiriladi). */

export function roleLabel(tr: Tr, role: Role): string {
  switch (role) {
    case 'admin':
      return tr('Rahbar', 'Руководитель')
    case 'reception':
      return tr('Qabulxona', 'Регистратура')
    case 'doctor':
      return tr('Vrach', 'Врач')
    case 'nurse':
      return tr('Hamshira', 'Медсестра')
    case 'head_nurse':
      return tr('Katta hamshira', 'Старшая медсестра')
    case 'lab':
      return tr('Laboratoriya', 'Лаборатория')
    case 'diagnostics':
      return tr('UZI / EKG', 'УЗИ / ЭКГ', 'УЗИ / ЭКГ')
    case 'physio':
      return tr('Fizioterapiya', 'Физиотерапия')
  }
}

export const ROLES: Role[] = ['admin', 'reception', 'doctor', 'nurse', 'head_nurse', 'lab', 'diagnostics', 'physio']

export function categoryLabel(tr: Tr, c: ServiceCategory): string {
  switch (c) {
    case 'lab':
      return tr('Laboratoriya', 'Лаборатория')
    case 'ifa':
      return tr('IFA tahlillari', 'ИФА анализы', 'ИФА таҳлиллари')
    case 'uzi':
      return tr('UZI (UTT)', 'УЗИ', 'УЗИ (УТТ)')
    case 'ekg':
      return tr('EKG', 'ЭКГ', 'ЭКГ')
    case 'physio':
      return tr('Fizioterapiya', 'Физиотерапия')
    case 'massage':
      return tr('Massaj', 'Массаж')
    default: {
      // admin qo'shgan toifa
      const def = registeredCategory(c)
      return def ? tr(def.name.uz, def.name.ru, def.name.oz) : c
    }
  }
}

export function visitStatusLabel(tr: Tr, s: VisitStatus): string {
  switch (s) {
    case 'waiting':
      return tr('Navbatda', 'В очереди')
    case 'in_progress':
      return tr('Qabulda', 'На приёме')
    case 'done':
      return tr('Yakunlandi', 'Завершён')
    case 'cancelled':
      return tr('Bekor qilindi', 'Отменён')
  }
}

export function orderStatusLabel(tr: Tr, s: OrderStatus): string {
  switch (s) {
    case 'unpaid':
      return tr("To'lov kutilmoqda", 'Ожидает оплаты')
    case 'queued':
      return tr('Navbatda', 'В очереди')
    case 'in_progress':
      return tr('Bajarilmoqda', 'Выполняется')
    case 'done':
      return tr('Tayyor', 'Готово')
    case 'cancelled':
      return tr('Bekor qilindi', 'Отменён')
  }
}

export function routeLabel(tr: Tr, r: RxRoute): string {
  switch (r) {
    case 'oral':
      return tr('Ichish uchun', 'Внутрь')
    case 'im':
      return tr("M/o (mushak orasiga)", 'В/м')
    case 'iv':
      return tr('V/i (venaga)', 'В/в')
    case 'drip':
      return tr('Kapelnitsa (v/i tomchi)', 'Капельница (в/в кап.)')
    case 'sc':
      return tr('Teri ostiga (ukol)', 'П/к (укол)')
    case 'topical':
      return tr('Teriga surtish', 'Наружно')
    case 'inhalation':
      return tr('Ingalyatsiya', 'Ингаляция')
    case 'procedure':
      return tr('Muolaja', 'Процедура')
  }
}

export function routeShort(tr: Tr, r: RxRoute): string {
  switch (r) {
    case 'oral':
      return tr('ichish', 'внутрь')
    case 'im':
      return tr('m/o', 'в/м', 'м/о')
    case 'iv':
      return tr('v/i', 'в/в', 'в/и')
    case 'drip':
      return tr('kapelnitsa', 'капельница')
    case 'sc':
      return tr('t/o', 'п/к', 'т/о')
    case 'topical':
      return tr('surtish', 'наружно')
    case 'inhalation':
      return tr('ingalyatsiya', 'ингаляция')
    case 'procedure':
      return tr('muolaja', 'процедура')
  }
}

/** Hamshira tugmasi: "Ukol qilindi" / "Ichildi" / "Muolaja qilindi". */
export function routeDoneLabel(tr: Tr, r: RxRoute): string {
  switch (r) {
    case 'im':
    case 'iv':
    case 'sc':
      return tr('Ukol qilindi', 'Укол сделан')
    case 'oral':
      return tr('Ichildi', 'Принято')
    case 'drip':
      return tr("Kapelnitsa qo'yildi", 'Капельница поставлена')
    case 'topical':
      return tr('Surtildi', 'Нанесено')
    default:
      return tr('Muolaja qilindi', 'Процедура выполнена')
  }
}

export const RX_ROUTES: RxRoute[] = ['oral', 'im', 'iv', 'drip', 'sc', 'topical', 'inhalation', 'procedure']

export function equipmentStatusLabel(tr: Tr, s: EquipmentStatus): string {
  switch (s) {
    case 'working':
      return tr('Ishlayapti', 'Работает')
    case 'repair':
      return tr("Ta'mirda", 'В ремонте')
    case 'retired':
      return tr('Hisobdan chiqarilgan', 'Списано')
  }
}

export function stockMoveLabel(tr: Tr, k: StockMoveKind): string {
  switch (k) {
    case 'in':
      return tr('Kirim', 'Приход')
    case 'use':
      return tr('Xizmatga sarf', 'Расход на услугу')
    case 'out':
      return tr('Hisobdan chiqarildi', 'Списание')
  }
}

export function patientSourceLabel(tr: Tr, s: PatientSource): string {
  switch (s) {
    case 'instagram':
      return 'Instagram'
    case 'telegram':
      return 'Telegram'
    case 'ads':
      return tr('Reklama (banner, TV, radio)', 'Реклама (баннер, ТВ, радио)')
    case 'recommendation':
      return tr('Tanish-bilish / tavsiya', 'Знакомые / рекомендация')
    case 'clinic':
      return tr("Boshqa klinika / vrach yo'lladi", 'Направила другая клиника / врач')
    case 'walk_in':
      return tr("O'zi keldi", 'Пришёл сам')
    case 'other':
      return tr('Boshqa', 'Другое')
  }
}

/** Manba tafsiloti maydonining yorlig'i (bemor formasi). */
export function patientSourceNoteLabel(tr: Tr, s: PatientSource): string {
  switch (s) {
    case 'instagram':
      return tr('Qaysi sahifa yoki post', 'Какая страница или пост')
    case 'telegram':
      return tr('Qaysi kanal yoki guruh', 'Какой канал или группа')
    case 'ads':
      return tr('Qayerdagi banner, qaysi TV yoki radio', 'Где баннер, какое ТВ или радио')
    case 'recommendation':
      return tr('Kim tavsiya qildi', 'Кто порекомендовал')
    case 'clinic':
      return tr('Klinika nomi, vrach', 'Название клиники, врач')
    case 'walk_in':
      return tr('Izoh', 'Примечание')
    case 'other':
      return tr('Nimadan bilib keldi', 'Откуда узнал')
  }
}

/** Manba tafsiloti maydonidagi namuna. */
export function patientSourceNoteHint(tr: Tr, s: PatientSource): string {
  switch (s) {
    case 'instagram':
      return tr('Masalan: klinika sahifasi, blogger posti', 'Например: страница клиники, пост блогера')
    case 'telegram':
      return tr('Masalan: kanal nomi', 'Например: название канала')
    case 'ads':
      return tr('Masalan: Urganch, bozor oldidagi banner', 'Например: Ургенч, баннер у базара')
    case 'recommendation':
      return tr('Ism, telefon', 'Имя, телефон')
    case 'clinic':
      return tr('Masalan: Shifo Med — Karimov A.', 'Например: Шифо Мед — Каримов А.')
    case 'walk_in':
      return tr("Masalan: yonidan o'tib ketayotgan edi", 'Например: проходил мимо')
    case 'other':
      return tr('Qisqacha yozing', 'Кратко опишите')
  }
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['food', 'utilities', 'repair', 'household', 'salary', 'tax', 'other']

export function expenseCategoryLabel(tr: Tr, c: ExpenseCategory): string {
  switch (c) {
    case 'food':
      return tr('Oziq-ovqat', 'Питание')
    case 'utilities':
      return tr('Kommunal', 'Коммунальные')
    case 'repair':
      return tr("Ta'mirlash", 'Ремонт')
    case 'household':
      return tr("Xo'jalik mollari", 'Хозтовары')
    case 'salary':
      return tr('Ish haqi', 'Зарплата')
    case 'tax':
      return tr("Soliq va to'lovlar", 'Налоги и сборы')
    case 'other':
      return tr('Boshqa', 'Прочее')
  }
}

export function taskStatusLabel(tr: Tr, s: TaskStatus): string {
  switch (s) {
    case 'done':
      return tr('Bajarildi', 'Выполнено')
    case 'refused':
      return tr('Bemor rad etdi', 'Пациент отказался')
    case 'skipped':
      return tr("O'tkazildi", 'Пропущено')
  }
}

export function payMethodLabel(tr: Tr, m: PaymentMethod): string {
  switch (m) {
    case 'cash':
      return tr('Naqd', 'Наличные')
    case 'card':
      return tr('Karta', 'Карта')
    case 'transfer':
      return tr("O'tkazma", 'Перечисление')
    case 'mixed':
      return tr('Aralash', 'Смешанная')
  }
}

/** "Naqd" yoki aralashda: "Naqd 100 000 + Karta 50 000" */
export function paymentMethodText(tr: Tr, p: Pick<Payment, 'method' | 'split'>): string {
  if (p.method === 'mixed' && p.split?.length) return p.split.map((s) => `${payMethodLabel(tr, s.method)} ${fmtMoney(s.amount)}`).join(' + ')
  return payMethodLabel(tr, p.method)
}

export const PAY_METHODS: PayMethod[] = ['cash', 'card', 'transfer']

export function sexLabel(tr: Tr, s: Sex): string {
  return s === 'M' ? tr('Erkak', 'Мужской') : tr('Ayol', 'Женский')
}

/** Vrach ulushi manbai. */
export function shareBasisLabel(tr: Tr, b: ShareBasis): string {
  switch (b) {
    case 'consult':
      return tr("Qabullar", 'Приёмы')
    case 'referral':
      return tr("Yo'llanmalar", 'Направления')
    case 'stay':
      return tr('Statsionar (palata)', 'Стационар (палата)')
    case 'performed':
      return tr('Bajargan tekshiruvlar', 'Выполненные исследования')
  }
}

/** "2026-11" → "Noyabr 2026" */
export function monthTitle(tr: Tr, month: string): string {
  const [y, m] = month.split('-').map(Number)
  const uz = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
  const ru = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
  return `${tr(uz[m - 1], ru[m - 1])} ${y}`
}

export function outcomeLabel(tr: Tr, o: StayOutcome): string {
  switch (o) {
    case 'recovered':
      return tr('Tuzaldi', 'Выздоровел')
    case 'improved':
      return tr('Yaxshilandi', 'Улучшение')
    case 'unchanged':
      return tr("O'zgarishsiz", 'Без изменений')
    case 'worse':
      return tr('Yomonlashdi', 'Ухудшение')
    case 'transferred':
      return tr("Boshqa muassasaga o'tkazildi", 'Переведён в другое учреждение')
  }
}

export const OUTCOMES: StayOutcome[] = ['recovered', 'improved', 'unchanged', 'worse', 'transferred']

export function transportLabel(tr: Tr, t: Stay['transport']): string {
  switch (t) {
    case 'walking':
      return tr("O'zi yuradi", 'Самостоятельно')
    case 'wheelchair':
      return tr('Aravachada', 'На кресле-каталке')
    case 'stretcher':
      return tr('Zambilda', 'На носилках')
  }
}

export function diagnosisKindLabel(tr: Tr, k: Diagnosis['kind']): string {
  switch (k) {
    case 'main':
      return tr('Asosiy', 'Основной')
    case 'complication':
      return tr('Asorati', 'Осложнение')
    case 'concomitant':
      return tr("Yo'ldosh", 'Сопутствующий')
  }
}

/** "AQB 120/80 mm sim.ust., puls 72/daq, t 36.6 °C, ..." — bo'sh bo'lsa '' */
export function vitalsText(tr: Tr, v: Vitals | undefined): string {
  if (!v) return ''
  const parts: string[] = []
  if (v.bp) parts.push(`${tr('AQB', 'АД')} ${v.bp} ${tr('mm sim.ust.', 'мм рт.ст.')}`)
  if (v.pulse) parts.push(`${tr('puls', 'пульс')} ${v.pulse}/${tr('daq', 'мин')}`)
  if (v.temp) parts.push(`t ${v.temp} °C`)
  if (v.spo2) parts.push(`SpO₂ ${v.spo2}%`)
  if (v.weight) parts.push(`${tr('vazn', 'вес')} ${v.weight} ${tr('kg', 'кг')}`)
  if (v.height) parts.push(`${tr("bo'y", 'рост')} ${v.height} ${tr('sm', 'см')}`)
  if (v.weight && v.height) parts.push(`${tr('TVI', 'ИМТ')} ${(v.weight / (v.height / 100) ** 2).toFixed(1)}`)
  return parts.join(', ')
}

export const BLOOD_GROUPS: BloodGroup[] = ['O(I)', 'A(II)', 'B(III)', 'AB(IV)']

/** "45 yosh" / "45 лет" */
export function ageLabel(tr: Tr, age: number): string {
  if (tr('a', 'b') === 'b') {
    const m10 = age % 10
    const m100 = age % 100
    const word = m10 === 1 && m100 !== 11 ? 'год' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'года' : 'лет'
    return `${age} ${word}`
  }
  return `${age} ${tr('yosh', '')}`
}
