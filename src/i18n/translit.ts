/**
 * O'zbek lotin → kirill transliteratsiyasi. Interfeys matnlari lotin va rus tilida yoziladi, "Ўзбекча" esa shu funksiya
 * bilan lotinchadan avtomatik olinadi. Avtomatik natija noto'g'ri chiqadigan joylarda `tr(uz, ru, oz)` — kirillchasi
 * qo'lda beriladi.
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

/** Lotincha qoladigan nomlar va qisqartmalar (dastur, fayl turi, brend): "FaceID", "Excel" — "ФацеИД" emas. */
const KEEP_LATIN = /\b(?:FaceID|PostgreSQL|Excel|CSV|PDF|QR|HR|ID|Vita Med|Wi-?Fi|Telegram|Payme|Click|Uzcard|Humo)\b/g

export function toCyrillic(text: string): string {
  let out = ''
  let last = 0
  for (const m of text.matchAll(KEEP_LATIN)) {
    out += convert(text.slice(last, m.index)) + m[0]
    last = m.index + m[0].length
  }
  return last ? out + convert(text.slice(last)) : convert(text)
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
