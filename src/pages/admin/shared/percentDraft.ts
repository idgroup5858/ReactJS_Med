import type { CategoryPercents } from '@/domain/types'

/** Tahrir uchun: toifa → kiritilgan matn ('' — standart). */
export type PercentDraft = Record<string, string>

export function toPercentDraft(p: CategoryPercents | undefined): PercentDraft {
  const out: PercentDraft = {}
  for (const [c, v] of Object.entries(p ?? {})) if (v != null) out[c] = String(v)
  return out
}

/** Matndan foizlarga: bo'sh qatorlar tashlanadi; `bad` — 0–100 dan tashqari yoki son emas. */
export function parsePercentDraft(draft: PercentDraft): { percents: CategoryPercents | undefined; bad: string[] } {
  const out: CategoryPercents = {}
  const bad: string[] = []
  for (const [c, raw] of Object.entries(draft)) {
    const t = raw.trim().replace(',', '.')
    if (t === '') continue
    const n = Number(t)
    if (!Number.isFinite(n) || n < 0 || n > 100) bad.push(c)
    else out[c] = n
  }
  return { percents: Object.keys(out).length ? out : undefined, bad }
}

/** Ikki holat bir xilmi (saqlanmagan o'zgarish bormi). */
export function sameDraft(a: PercentDraft, b: PercentDraft): boolean {
  const norm = (d: PercentDraft) =>
    JSON.stringify(
      Object.entries(d)
        .map(([k, v]) => [k, v.trim()])
        .filter(([, v]) => v !== '')
        .sort(([x], [y]) => x.localeCompare(y)),
    )
  return norm(a) === norm(b)
}
