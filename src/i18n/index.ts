import { useSyncExternalStore } from 'react'
import { toCyrillic } from './translit'

/**
 * Uch til: `uz` — o'zbek (lotin), `oz` — o'zbek (kirill), `ru` — rus.
 * Matnlar komponent ichida juft yoziladi:  const tr = useTr();  tr("Bemorlar", 'Пациенты')
 * Kirillchasi lotindan avtomatik olinadi; kerak bo'lsa uchinchi argument bilan qo'lda: tr('UZI', 'УЗИ', 'УЗИ').
 * Ma'lumotdagi ikki tilli nomlar (`LText`) — `useLoc()` bilan.
 * MUHIM: `tr`ni modul darajasida (komponent tashqarisida) chaqirmang — til almashganda yangilanmaydi; yorliqlar
 * ro'yxati kerak bo'lsa, `(tr) => [...]` ko'rinishidagi funksiya qiling.
 */

export type Lang = 'uz' | 'oz' | 'ru'
export interface LText {
  uz: string
  ru: string
  /** kirillcha (bo'lmasa — `uz` dan avtomatik) */
  oz?: string
}
export type Tr = (uz: string, ru: string, oz?: string) => string

export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'uz', label: "O'zbekcha", short: 'UZ' },
  { id: 'oz', label: 'Ўзбекча', short: 'ЎЗ' },
  { id: 'ru', label: 'Русский', short: 'RU' },
]

const KEY = 'med.lang'
const listeners = new Set<() => void>()

function readLang(): Lang {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'uz' || v === 'oz' || v === 'ru') return v
  } catch {
    // saqlash bloklangan
  }
  return 'uz'
}

let current: Lang = readLang()

export function getLang(): Lang {
  return current
}

export function setLang(lang: Lang): void {
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // e'tiborsiz
  }
  document.documentElement.lang = lang === 'ru' ? 'ru' : 'uz'
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang)
}

const cyrCache = new Map<string, string>()
/** Lotincha → kirillcha. [ru] — shu matnning ruschasi: undagi ruscha atamalar ("Кальций") va lotincha qisqartmalar
 * (HbA1c) kirillchada ham shunday yoziladi ("Калсий", "ҲбА1ц" emas). */
export function cyr(uz: string, ru?: string): string {
  const key = ru ? `${uz}\u0000${ru}` : uz
  let v = cyrCache.get(key)
  if (v === undefined) {
    v = toCyrillic(uz, ru)
    cyrCache.set(key, v)
  }
  return v
}

export function translate(lang: Lang, uz: string, ru: string, oz?: string): string {
  if (lang === 'ru') return ru
  if (lang === 'oz') return oz ?? cyr(uz, ru)
  return uz
}

/** Komponent ichida: joriy tildagi matn. */
export function useTr(): Tr {
  const lang = useLang()
  return (uz, ru, oz) => translate(lang, uz, ru, oz)
}

/** React tashqarisida (swal, catch, print): joriy tildagi matn. */
export const trNow: Tr = (uz, ru, oz) => translate(current, uz, ru, oz)

export function localize(lang: Lang, text: LText | string | undefined): string {
  if (!text) return ''
  if (typeof text === 'string') return text
  return translate(lang, text.uz, text.ru, text.oz)
}

/** Ma'lumotdagi ikki tilli nom → joriy tilda. */
export function useLoc(): (text: LText | string | undefined) => string {
  const lang = useLang()
  return (text) => localize(lang, text)
}
