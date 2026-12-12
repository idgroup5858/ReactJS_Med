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

function applyCase(source: string, target: string, nextIsUpper: boolean): string {
  if (source === source.toLowerCase()) return target
  // "SH" (hammasi katta) yoki "Sh" (faqat birinchisi)
  if (source.length > 1 && source === source.toUpperCase()) return target.toUpperCase()
  if (source.length === 1 && nextIsUpper) return target.toUpperCase()
  return target.charAt(0).toUpperCase() + target.slice(1)
}

export function toCyrillic(text: string): string {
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
