import type { ReactNode } from 'react'

export interface HBarItem {
  key: string
  label: string
  value: number
}

/**
 * Gorizontal ustunlar ro'yxati (bitta rang). Har qatorda: yorliq · qiymat · ulush % (matn bilan — rangga
 * tayanmaydi), ostida to'liq kenglikdagi ustun. Nol qiymatlar ham ko'rsatiladi (ustunsiz).
 */
export function HBarList({ items, format, emptyText }: { items: HBarItem[]; format: (v: number) => ReactNode; emptyText?: string }) {
  const max = Math.max(0, ...items.map((i) => i.value))
  const total = items.reduce((s, i) => s + i.value, 0)
  if (total === 0 && emptyText) return <div className="py-8 text-center text-sm text-slate-400">{emptyText}</div>
  return (
    <div className="space-y-3">
      {items.map((it) => {
        const pct = max > 0 ? (it.value / max) * 100 : 0
        const share = total > 0 ? Math.round((it.value / total) * 100) : 0
        return (
          <div key={it.key} className="group">
            <div className="mb-1 flex items-baseline gap-3 text-[13px]">
              <span className="min-w-0 flex-1 truncate text-slate-600" title={it.label}>
                {it.label}
              </span>
              <span className="font-semibold text-slate-800 tabular-nums">{format(it.value)}</span>
              <span className="w-9 text-right text-[11px] text-slate-400 tabular-nums">{share}%</span>
            </div>
            <div className="h-2 rounded-r-[4px] bg-slate-100/70">
              {it.value > 0 && <div className="h-full rounded-r-[4px] bg-brand-500 transition-colors group-hover:bg-brand-700" style={{ width: `${Math.max(pct, 1)}%` }} />}
            </div>
          </div>
        )
      })}
    </div>
  )
}
