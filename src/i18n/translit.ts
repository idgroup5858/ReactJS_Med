/**
 * O'zbek lotin → kirill transliteratsiyasi. Interfeys matnlari lotin va rus tilida yoziladi, "Ўзбекча" esa shu funksiya
 * bilan lotinchadan avtomatik olinadi. Avtomatik natija noto'g'ri chiqadigan joylarda `tr(uz, ru, oz)` — kirillchasi
 * qo'lda beriladi.
 *
 * Ruschadan kirgan atama (dori, tahlil, kasallik nomi) kirillda ruscha yoziladi — lotinchada yo'qolgan "ц" va "ь" bilan:
 * "Kalsiy" → "Кальций" ("Калсий" emas), "reaksiyasi" → "реакцияси". Ikki yo'l bilan:
 *  1. matnning ruschasi berilsa (`tr`, ikki tilli nom) — undagi so'z ("Кальций") o'zbekcha so'zning boshiga faqat ц/с va ь
 *     farqi bilan to'g'ri kelsa, ruscha yozilishi olinadi; admin qo'shgan yangi nomlarda ham o'zi ishlaydi;
 *  2. ruschasi boshqa shaklda bo'lgan so'zlar ("Infeksiyalar" — "Инфекции") — `LOANS` lug'ati.
 * Ruscha so'z oxiridagi "ь" qo'shimchadan oldin tushadi (o'zbek kirill imlosi): "Parol" → "Пароль", "Parolni" → "Паролни".
 * Ruschasida lotincha yozilgan qisqartma (HbA1c, RW, HBsAg) kirillda ham lotincha qoladi.
 */

const APOS = /[ʻʼ'`‘’]/

const SINGLE: Record<string, string> = {
  a: 'а', b: 'б', d: 'д', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п',
  q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', c: 'ц', w: 'в',
}

const VOWELS = 'aeiouAEIOU'

function isLetter(ch: string | undefined): boolean {
  return !!ch && /[a-zA-Zʻʼ'`‘’]/.test(ch)
}

/** [i] dagi "ts": o'zbekcha qo'shimcha boshlanadimi (-siz, -sa, -sin) — unda "тс". */
function isSuffixTs(text: string, i: number): boolean {
  const rest = (/^[a-z]*/i.exec(text.slice(i + 2))?.[0] ?? '').toLowerCase()
  if (/^iz/.test(rest)) return true
  return text[i - 1]?.toLowerCase() !== 'i' && /^(a|in)(ngiz|ng|k|m|lar|chi|di)?$/.test(rest)
}

function applyCase(source: string, target: string, nextIsUpper: boolean): string {
  if (source === source.toLowerCase()) return target
  // "SH" (hammasi katta) yoki "Sh" (faqat birinchisi)
  if (source.length > 1 && source === source.toUpperCase()) return target.toUpperCase()
  if (source.length === 1 && nextIsUpper) return target.toUpperCase()
  return target.charAt(0).toUpperCase() + target.slice(1)
}

/** [word] ning bosh harflari qanday bo'lsa, [target] ham shunday: "KALSIY" → "КАЛЬЦИЙ", "Kalsiy" → "Кальций". */
function caseLike(word: string, target: string): string {
  if (word.length > 1 && word === word.toUpperCase() && word !== word.toLowerCase()) return target.toUpperCase()
  if (word[0] !== word[0].toLowerCase()) return target.charAt(0).toUpperCase() + target.slice(1)
  return target
}

/**
 * Lotincha qoladigan nomlar va qisqartmalar (dastur, fayl turi, brend, xalqaro laboratoriya belgisi): "FaceID", "Excel",
 * "HbA1c", "B12" — "ФацеИД", "ҲбА1ц" emas. O'zimizning qisqartmalar (UZI, EKG, ALT, EChT) kirillga o'tadi.
 */
const KEEP_LATIN =
  /\b(?:FaceID|PostgreSQL|Excel|CSV|PDF|PNG|QR|HR|ID|VIP|COVID|Vita Med|Wi-?Fi|Telegram|Payme|Click|Uzcard|Humo|HbA1c|HBsAg|HCV|HIV|RW|Rh|Ig[AGEM]|pH|Hb|[A-Z][A-Za-z]?\d+[a-z]?)\b/g

/** Lotin so'z — oldi-ortida harf yoki tutuq belgisi yo'q ("o'zbek" dagi "o" emas). */
const LATIN_TOKEN = /(?<![A-Za-zʻʼ'`‘’])[A-Za-z][A-Za-z0-9]*(?![A-Za-zʻʼ'`‘’])/g

/**
 * Ruschasi boshqa shaklda bo'lgan (yoki ruschasi berilmaydigan) ruscha atamalar: so'z boshi (lotin, kichik harf, RegExp)
 * → kirillchasi. Faqat so'z boshida ishlaydi; qolgan qismi (o'zbekcha qo'shimcha) odatdagidek o'giriladi.
 */
const LOANS: [string, string][] = [
  // tahlil, kasallik, mutaxassislik
  ['kalsiy', 'кальций'],
  ['alfa(?!vit)', 'альфа'], // "alfavit" — "алфавит"
  ['albumin', 'альбумин'],
  ['reaksiya', 'реакция'],
  ['infeksi', 'инфекци'],
  ['funksi', 'функци'],
  ['konsentratsi', 'концентраци'],
  ['silindr', 'цилиндр'],
  ['sitrat', 'цитрат'],
  ['sitolog', 'цитолог'],
  ['sitomegalovirus', 'цитомегаловирус'],
  ['sirroz', 'цирроз'],
  ['sistit', 'цистит'],
  ['sikl', 'цикл'],
  ['servikal', 'цервикал'],
  ['serebr', 'церебр'],
  ['ensefal', 'энцефал'],
  ['essensial', 'эссенциал'],
  ['insult', 'инсульт'],
  ['migren', 'мигрень'],
  ['salpingo', 'сальпинго'],
  ['kolp', 'кольп'],
  ['gelmint', 'гельминт'],
  ['xedd(?:e)?lson', 'хеддельсон'],
  ['pulmonolog', 'пульмонолог'],
  ['oftalmolog', 'офтальмолог'],
  ['puls(?!iz)', 'пульс'], // "pulsiz" — pulsiz (bepul), "пульс" emas
  ['amplipuls', 'амплипульс'],
  ['galvan', 'гальван'],
  ['kvars', 'кварц'],
  ['ultra', 'ультра'],
  ['kapelnits', 'капельниц'],
  // dorilar
  ['sulfa', 'сульфа'],
  ['analgin', 'анальгин'],
  ['milgamma', 'мильгамма'],
  ['pirasetam', 'пирацетам'],
  ['sefazolin', 'цефазолин'],
  ['seftriakson', 'цефтриаксон'],
  ['sefotaksim', 'цефотаксим'],
  ['sefuroksim', 'цефуроксим'],
  ['sefepim', 'цефепим'],
  ['sefiksim', 'цефиксим'],
  ['sefaleksin', 'цефалексин'],
  ['siprofloksatsin', 'ципрофлоксацин'],
  ['levofloksatsin', 'левофлоксацин'],
  ['ofloksatsin', 'офлоксацин'],
  ['moksifloksatsin', 'моксифлоксацин'],
  // interfeys
  ['parol', 'пароль'],
  ['profil(?!akt)', 'профиль'], // "profilaktika" — "профилактика"
  ['panel', 'панель'],
  ['tabel', 'табель'],
  ['filtr', 'фильтр'],
  ['kompyuter', 'компьютер'],
]
const LOAN_RES = LOANS.map(([stem, cyr]) => [new RegExp(`^${stem}`, 'i'), cyr] as const)

/** "Kalsiy" → "Кальций": [i] da lug'atdagi so'z boshi bo'lsa — kirillchasi va uzunligi. */
function loanAt(text: string, i: number): { out: string; len: number } | undefined {
  const rest = text.slice(i)
  for (const [re, cyr] of LOAN_RES) {
    const m = re.exec(rest)
    if (!m) continue
    const word = /^[A-Za-z]+/.exec(rest)?.[0] ?? m[0]
    // so'z oxiridagi "ь" qo'shimchadan oldin tushadi: "Parolni" → "Паролни"
    const target = cyr.endsWith('ь') && isLetter(text[i + m[0].length]) ? cyr.slice(0, -1) : cyr
    return { out: caseLike(word, target), len: m[0].length }
  }
  return undefined
}

export function toCyrillic(text: string, ru?: string): string {
  // lotincha qoladigan bo'laklar: doimiy ro'yxat + ruschasida ham lotincha yozilgan so'zlar
  const keep: [number, number][] = []
  for (const m of text.matchAll(KEEP_LATIN)) keep.push([m.index, m.index + m[0].length])
  if (ru) {
    const ruLatin = new Set((ru.match(LATIN_TOKEN) ?? []).map((t) => t.toLowerCase()))
    if (ruLatin.size) {
      for (const m of text.matchAll(LATIN_TOKEN)) if (ruLatin.has(m[0].toLowerCase())) keep.push([m.index, m.index + m[0].length])
    }
  }
  keep.sort((a, b) => a[0] - b[0])
  let out = ''
  let last = 0
  for (const [from, to] of keep) {
    if (from < last) continue
    out += convert(text.slice(last, from)) + text.slice(from, to)
    last = to
  }
  out += convert(text.slice(last))
  return ru ? russianSpelling(out, ru) : out
}

const CYR_WORD = /[а-яёўқғҳ]+/gi
const loanKey = (s: string) => s.toLowerCase().replace(/ц/g, 'с').replace(/ь/g, '')
const ruWordsCache = new Map<string, { word: string; key: string }[]>()

/** Ruscha matndagi so'zlar (kalit — ц/с va ь farqisiz), 4 harfdan uzunlari. */
function ruWords(ru: string): { word: string; key: string }[] {
  let words = ruWordsCache.get(ru)
  if (!words) {
    words = [...new Set(ru.match(CYR_WORD) ?? [])].map((w) => ({ word: w.toLowerCase(), key: loanKey(w) })).filter((w) => w.key.length >= 4)
    ruWordsCache.set(ru, words)
  }
  return words
}

/**
 * Kirill matndagi so'z ruscha matndagi so'z bilan boshlansa va faqat ц/с, ь bilan farq qilsa — ruscha yozilishi:
 * "Калсий" + "Кальций" → "Кальций", "реаксияси" + "Реакция" → "реакцияси", "Паролни" + "пароль" → "Паролни".
 */
function russianSpelling(text: string, ru: string): string {
  const words = ruWords(ru).filter((w) => /[ць]/.test(w.word))
  if (!words.length) return text
  return text.replace(CYR_WORD, (w) => {
    const key = loanKey(w)
    let best: { word: string; key: string } | undefined
    for (const r of words) if (key.startsWith(r.key) && (!best || r.key.length > best.key.length)) best = r
    if (!best) return w
    // [w] dagi shu so'zga to'g'ri keladigan bo'lak (ь larni ham hisobga olib)
    let j = 0
    for (let n = 0; n < best.key.length; j++) if (w[j].toLowerCase() !== 'ь') n++
    if (w[j]?.toLowerCase() === 'ь') j++
    const rest = w.slice(j)
    const stem = rest && best.word.endsWith('ь') ? best.word.slice(0, -1) : best.word
    return stem === w.slice(0, j).toLowerCase() ? w : caseLike(w, stem) + rest
  })
}

function convert(text: string): string {
  let out = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    const lower = ch.toLowerCase()
    const next = text[i + 1]
    const nextLower = next?.toLowerCase()
    const prev = text[i - 1]
    const atWordStart = !isLetter(prev)
    const nextIsUpper = !!next && next !== next.toLowerCase()

    // ruschadan kirgan atama: "Kalsiy" → "Кальций"
    if (atWordStart && isLetter(ch)) {
      const loan = loanAt(text, i)
      if (loan) {
        out += loan.out
        i += loan.len
        continue
      }
    }
    // yolg'iz "C" — lotin harfi nomi: "gepatit C" → "гепатит С", "C-reaktiv" → "С-реактив" ("Ц" emas)
    if (lower === 'c' && atWordStart && !isLetter(next) && !/\d/.test(prev ?? '')) {
      out += ch === 'C' ? 'С' : 'с'
      i += 1
      continue
    }
    // o' → ў, g' → ғ
    if ((lower === 'o' || lower === 'g') && next && APOS.test(next)) {
      out += applyCase(ch, lower === 'o' ? 'ў' : 'ғ', nextIsUpper)
      i += 2
      continue
    }
    // tutuq belgisi → ъ
    if (APOS.test(ch)) {
      out += isLetter(prev) && isLetter(next) ? 'ъ' : ch
      i += 1
      continue
    }
    if (nextLower) {
      const pair = lower + nextLower
      // "yo'q", "yo'llanma" → "йўқ", "йўлланма" ("ёъқ" emas): y — й, o' — keyingi qadamda ў
      if (pair === 'yo' && APOS.test(text[i + 2] ?? '')) {
        out += applyCase(ch, 'й', false)
        i += 1
        continue
      }
      // t + qo'shimcha: "apparatsiz" → "аппаратсиз", "ketsa" → "кетса", "o'tsin" → "ўтсин" ("ц" emas).
      // "kapelnitsa", "azitromitsin" (…its…) — ruscha so'z, "ц" qoladi
      if (pair === 'ts' && isSuffixTs(text, i)) {
        out += applyCase(ch, 'т', nextIsUpper)
        i += 1
        continue
      }
      const map: Record<string, string> = { sh: 'ш', ch: 'ч', yo: 'ё', yu: 'ю', ya: 'я', ts: 'ц' }
      if (pair === 'ye') {
        out += applyCase(ch + next, 'е', false)
        i += 2
        continue
      }
      if (map[pair]) {
        out += applyCase(ch + next, map[pair], false)
        i += 2
        continue
      }
    }
    if (lower === 'e') {
      const hard = atWordStart || (!!prev && VOWELS.includes(prev))
      out += applyCase(ch, hard ? 'э' : 'е', nextIsUpper)
      i += 1
      continue
    }
    const mapped = SINGLE[lower]
    out += mapped ? applyCase(ch, mapped, nextIsUpper) : ch
    i += 1
  }
  return out
}
