import { norm } from '@/domain/format'
import type { LabParam, LabTest } from '@/domain/types'
import { cyr, useLang, type Lang } from '@/i18n'

/**
 * Laboratoriya nomlari ekranda: tahlil va ko'rsatkich — `nameUz` bo'lsa o'zbek tilida (kirillchasi avtomatik), rus
 * tilida yoki `nameUz` bo'lmasa — `name`. Guruh, bo'lim va namuna — ma'lum (seed'dagi) nomlar lug'atdan, notanishi
 * o'zicha. Chop etiladigan blanka (LabPrint) doim rus tilida — u yerda bu funksiyalar ishlatilmaydi.
 */

type Named = Pick<LabTest | LabParam, 'name' | 'nameUz'>

/** [ru] — ruscha nomi: kirillchada ruscha atama va lotincha qisqartma shundayligicha qoladi ("Кальций", "HbA1c"). */
function uzText(uz: string | undefined, lang: Lang, ru: string): string | undefined {
  const text = uz?.trim()
  if (!text || lang === 'ru') return undefined
  return lang === 'oz' ? cyr(text, ru) : text
}

/** Tahlil yoki ko'rsatkich nomi — [lang] tilida. */
export function labName(item: Named | undefined, lang: Lang): string {
  if (!item) return ''
  return uzText(item.nameUz, lang, item.name) ?? item.name
}

const GROUPS: Record<string, string> = {
  Гематология: 'Gematologiya',
  Коагулология: 'Koagulologiya',
  Моча: 'Siydik',
  Кал: 'Najas',
  Биохимия: 'Bioximiya',
  Гормоны: 'Gormonlar',
  Инфекции: 'Infeksiyalar',
  Серология: 'Serologiya',
  ИФА: 'IFA',
  Прочее: 'Boshqa',
}

const SECTIONS: Record<string, string> = {
  Лейкоциты: 'Leykotsitlar',
  Эритроциты: 'Eritrotsitlar',
  Тромбоциты: 'Trombotsitlar',
  СОЭ: 'EChT',
  'Лейкоцитарная формула': 'Leykotsitar formula',
  Морфология: 'Morfologiya',
  'Физико-химические свойства': 'Fizik-kimyoviy xossalari',
  'Микроскопия осадка': "Cho'kma mikroskopiyasi",
  Гормоны: 'Gormonlar',
  'Биохимические анализы': 'Biokimyoviy tahlillar',
}

const SAMPLES: Record<string, string> = {
  кровь: 'qon',
  'кровь (капиллярная)': 'qon (kapillyar)',
  'кровь (венозная)': 'qon (venoz)',
  'плазма (цитрат)': 'plazma (sitrat)',
  'сыворотка крови': 'qon zardobi',
  моча: 'siydik',
  кал: 'najas',
}

export const labGroupName = (group: string, lang: Lang) => uzText(GROUPS[group], lang, group) ?? group
export const labSectionName = (section: string, lang: Lang) => uzText(SECTIONS[section], lang, section) ?? section
export const labSampleName = (sample: string, lang: Lang) => uzText(SAMPLES[sample], lang, sample) ?? sample

/** Komponent ichida: joriy tildagi nomlar. */
export function useLabNames() {
  const lang = useLang()
  return {
    lang,
    name: (item: Named | undefined) => labName(item, lang),
    group: (group: string) => labGroupName(group, lang),
    section: (section: string) => labSectionName(section, lang),
    sample: (sample: string) => labSampleName(sample, lang),
  }
}

/** Qidiruv uchun matn: ikkala tildagi nom (kirillchasi ham), qisqartma, guruh — tanlangan tildan qat'i nazar topiladi. */
export function labSearchText(t: LabTest): string {
  const parts = [t.id, t.name, t.nameUz, t.nameUz && cyr(t.nameUz), t.nameUz && cyr(t.nameUz, t.name), t.group, GROUPS[t.group]]
  for (const p of t.params) parts.push(p.name, p.nameUz, p.nameUz && cyr(p.nameUz), p.nameUz && cyr(p.nameUz, p.name), p.abbr)
  return norm(parts.filter(Boolean).join(' '))
}
