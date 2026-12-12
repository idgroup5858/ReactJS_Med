import { getLang, type Lang } from '@/i18n'
import { parseISODate } from './dates'
import type { ISODate, ISODateTime, Patient, Staff } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** 150000 → "150 000" */
export function fmtMoney(n: number): string {
  const sign = n < 0 ? '−' : ''
  return sign + Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

/** "150 000 so'm" (joriy tilda) */
export function fmtSum(n: number, lang: Lang = getLang()): string {
  return `${fmtMoney(n)} ${lang === 'ru' ? 'сум' : lang === 'oz' ? 'сўм' : "so'm"}`
}

/** '2026-12-09' yoki ISO vaqt → "09.12.2026" */
export function fmtDate(value: ISODate | ISODateTime | undefined): string {
  if (!value) return '—'
  const d = value.length <= 10 ? parseISODate(value) : new Date(value)
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`
}

export function fmtTime(value: ISODateTime | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fmtDateTime(value: ISODateTime | undefined): string {
  if (!value) return '—'
  return `${fmtDate(value)} ${fmtTime(value)}`
}

const MONTHS: Record<Lang, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  oz: ['январ', 'феврал', 'март', 'апрел', 'май', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
}
const WEEKDAYS: Record<Lang, string[]> = {
  uz: ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'],
  oz: ['якшанба', 'душанба', 'сешанба', 'чоршанба', 'пайшанба', 'жума', 'шанба'],
  ru: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'],
}

/** "9-dekabr, 2026" / "9 декабря 2026" */
export function fmtDateLong(value: ISODate | ISODateTime, lang: Lang = getLang(), withWeekday = false): string {
  const d = value.length <= 10 ? parseISODate(value) : new Date(value)
  const m = MONTHS[lang][d.getMonth()]
  const base = lang === 'ru' ? `${d.getDate()} ${m} ${d.getFullYear()}` : `${d.getDate()}-${m}, ${d.getFullYear()}`
  return withWeekday ? `${base}, ${WEEKDAYS[lang][d.getDay()]}` : base
}

export function monthName(month0: number, lang: Lang = getLang()): string {
  return MONTHS[lang][month0]
}

/** "Karimov Bahodir Akmalovich" */
export function patientName(p: Pick<Patient, 'lastName' | 'firstName' | 'middleName'> | undefined): string {
  if (!p) return '—'
  return [p.lastName, p.firstName, p.middleName].filter(Boolean).join(' ')
}

/** "Karimov B." */
export function patientShort(p: Pick<Patient, 'lastName' | 'firstName'> | undefined): string {
  if (!p) return '—'
  return `${p.lastName} ${p.firstName.charAt(0)}.`
}

/** "Karimov Bahodir Akmalovich" → "Karimov B.A." */
export function shortName(fullName: string | undefined): string {
  if (!fullName) return '—'
  const [last, ...rest] = fullName.split(/\s+/)
  return rest.length ? `${last} ${rest.map((r) => r.charAt(0) + '.').join('')}` : last
}

export function staffName(s: Staff | undefined): string {
  return s ? shortName(s.fullName) : '—'
}

/** Ism bosh harflari (avatar uchun). */
export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase()
}

/** "+998 90 123 45 67" */
export function fmtPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('998'))
    return `+998 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}`
  if (digits.length === 9) return `+998 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 7)} ${digits.slice(7)}`
  return phone
}

/** Qidiruv uchun: kichik harf, apostroflarsiz. */
export function norm(s: string): string {
  return s.toLowerCase().replace(/[ʻʼ'`‘’]/g, '').replace(/\s+/g, ' ').trim()
}
