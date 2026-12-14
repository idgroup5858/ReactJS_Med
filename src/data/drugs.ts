import { norm } from '@/domain/format'
import { cyr, type Lang } from '@/i18n'

/** Ko'p yoziladigan dori: o'zbekcha (lotin) va ruscha nomi. */
export interface Drug {
  uz: string
  ru: string
}

/** O'zbekiston klinikalarida ko'p yoziladigan dorilar (retsept / tayinlov oynasidagi takliflar). */
export const DRUGS: Drug[] = [
  // antibiotiklar
  { uz: 'Seftriakson', ru: 'Цефтриаксон' },
  { uz: 'Sefazolin', ru: 'Цефазолин' },
  { uz: 'Ampitsillin', ru: 'Ампициллин' },
  { uz: 'Amoksiklav', ru: 'Амоксиклав' },
  { uz: 'Azitromitsin', ru: 'Азитромицин' },
  { uz: 'Siprofloksatsin', ru: 'Ципрофлоксацин' },
  { uz: 'Levofloksatsin', ru: 'Левофлоксацин' },
  { uz: 'Metronidazol', ru: 'Метронидазол' },
  // infuziya
  { uz: 'Natriy xlorid 0,9%', ru: 'Натрия хлорид 0,9%' },
  { uz: 'Glyukoza 5%', ru: 'Глюкоза 5%' },
  { uz: 'Reosorbilakt', ru: 'Реосорбилакт' },
  { uz: 'Ringer eritmasi', ru: 'Раствор Рингера' },
  // og'riq, isitma, spazm
  { uz: 'Paratsetamol', ru: 'Парацетамол' },
  { uz: 'Ibuprofen', ru: 'Ибупрофен' },
  { uz: 'Diklofenak', ru: 'Диклофенак' },
  { uz: 'Ketorolak', ru: 'Кеторолак' },
  { uz: 'Nimesulid', ru: 'Нимесулид' },
  { uz: 'Analgin', ru: 'Анальгин' },
  { uz: 'Drotaverin (No-shpa)', ru: 'Дротаверин (Но-шпа)' },
  // oshqozon-ichak
  { uz: 'Pantoprazol', ru: 'Пантопразол' },
  { uz: 'Omeprazol', ru: 'Омепразол' },
  { uz: 'Famotidin', ru: 'Фамотидин' },
  { uz: 'Metoklopramid', ru: 'Метоклопрамид' },
  { uz: 'Smekta', ru: 'Смекта' },
  // yurak-qon tomir
  { uz: 'Amlodipin', ru: 'Амлодипин' },
  { uz: 'Lizinopril', ru: 'Лизиноприл' },
  { uz: 'Enalapril', ru: 'Эналаприл' },
  { uz: 'Bisoprolol', ru: 'Бисопролол' },
  { uz: 'Metoprolol', ru: 'Метопролол' },
  { uz: 'Aspirin kardio', ru: 'Аспирин кардио' },
  { uz: 'Atorvastatin', ru: 'Аторвастатин' },
  { uz: 'Furosemid', ru: 'Фуросемид' },
  { uz: 'Spironolakton', ru: 'Спиронолактон' },
  { uz: 'Enoksaparin', ru: 'Эноксапарин' },
  { uz: 'Geparin', ru: 'Гепарин' },
  // endokrin
  { uz: 'Metformin', ru: 'Метформин' },
  { uz: 'Insulin (Aktrapid)', ru: 'Инсулин (Актрапид)' },
  // nevrologiya
  { uz: 'Tiogamma', ru: 'Тиогамма' },
  { uz: 'Milgamma', ru: 'Мильгамма' },
  { uz: 'Meksidol', ru: 'Мексидол' },
  { uz: 'Aktovegin', ru: 'Актовегин' },
  { uz: 'Kavinton', ru: 'Кавинтон' },
  { uz: 'Pirasetam', ru: 'Пирацетам' },
  // gormon, allergiya, nafas
  { uz: 'Deksametazon', ru: 'Дексаметазон' },
  { uz: 'Prednizolon', ru: 'Преднизолон' },
  { uz: 'Suprastin', ru: 'Супрастин' },
  { uz: 'Loratadin', ru: 'Лоратадин' },
  { uz: 'Ambroksol', ru: 'Амброксол' },
  { uz: 'Berodual (ingalyatsiya)', ru: 'Беродуал (ингаляция)' },
  // boshqalar
  { uz: 'Kalsiy glyukonat 10%', ru: 'Кальция глюконат 10%' },
  { uz: 'Magniy sulfat 25%', ru: 'Магния сульфат 25%' },
  { uz: 'Vitamin C 5% (askorbin kislotasi)', ru: 'Витамин С 5% (аскорбиновая кислота)' },
  { uz: 'Tamsulozin', ru: 'Тамсулозин' },
  { uz: 'Kanefron', ru: 'Канефрон' },
]

/** Tanlangan tildagi nomi: lotin — o'zbekcha, kirill va rus — ruscha (shifokorlar kirillda dorini ruscha yozadi). */
export function drugName(d: Drug, lang: Lang): string {
  return lang === 'uz' ? d.uz : d.ru
}

// qidiruv kalitlari: o'zbekcha lotin, o'zbekcha kirill (Сефтриаксон) va ruscha (Цефтриаксон)
const KEYS = DRUGS.map((d) => [norm(d.uz), norm(cyr(d.uz)), norm(d.ru)])

/** Qidiruv: lotin, kirill yoki rus harflarida. O'rni: nom boshi → so'z boshi → matn ichida. */
export function searchDrugs(query: string, limit = 6): Drug[] {
  const n = norm(query)
  if (!n) return []
  const tierOf = (keys: string[]) => {
    if (keys.some((k) => k.startsWith(n))) return 0
    if (keys.some((k) => k.includes(` ${n}`) || k.includes(`(${n}`))) return 1
    if (keys.some((k) => k.includes(n))) return 2
    return undefined
  }
  return DRUGS.map((d, i) => ({ d, tier: tierOf(KEYS[i]) }))
    .filter((x): x is { d: Drug; tier: number } => x.tier !== undefined)
    .sort((a, b) => a.tier - b.tier)
    .slice(0, limit)
    .map((x) => x.d)
}
