import { findIcd, type IcdItem } from '@/data/icd10'
import type { Diagnosis } from '@/domain/types'
import { useLang, useTr } from '@/i18n'

/** ICD nomi joriy tilda (ru — ruscha, uz/oz — o'zbekcha). */
export function useIcdName(): (item: IcdItem) => string {
  const lang = useLang()
  const tr = useTr()
  return (item) => (lang === 'ru' ? item.ru : tr(item.uz, item.ru))
}

/**
 * Tashxis matni joriy tilda: MKB nomi o'zgartirilmagan bo'lsa — tarjimasi, aks holda vrach yozgani
 * (o'zbekcha kirillda — avtomatik kirillga o'giriladi).
 */
export function useDxText(): (d: Diagnosis) => string {
  const tr = useTr()
  const icdName = useIcdName()
  return (d) => {
    const icd = d.code ? findIcd(d.code) : undefined
    if (icd && (d.text === icd.uz || d.text === icd.ru)) return icdName(icd)
    return tr(d.text, d.text)
  }
}

/** Tashxis qatori matni: "I10 — Essensial gipertenziya" */
export function diagnosisText(d: Diagnosis): string {
  return d.code ? `${d.code} — ${d.text}` : d.text
}

/** Asosiy tashxis (bo'lmasa — birinchisi). */
export function mainDiagnosis(list: Diagnosis[] | undefined): Diagnosis | undefined {
  if (!list?.length) return undefined
  return list.find((d) => d.kind === 'main') ?? list[0]
}
