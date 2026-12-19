import { AlertTriangle } from 'lucide-react'
import { useDb } from '@/data/db'
import { fmtQty } from '@/domain/stock'
import type { Order } from '@/domain/types'
import { useTr } from '@/i18n'

/**
 * Xizmatning sarf materiali skladda tugagan bo'lsa — ogohlantirish (ishni to'xtatmaydi: natija saqlanadi, qoldiq
 * minusga tushadi). Faqat ochiq yo'llanmada ko'rinadi.
 */
export function StockWarning({ order }: { order: Order }) {
  const tr = useTr()
  const db = useDb()
  if (order.status === 'done' || order.status === 'cancelled') return null
  const norms = db.services.find((s) => s.id === order.serviceId)?.consumption ?? []
  const out = norms.map((n) => db.stockItems.find((i) => i.id === n.itemId)).filter((i) => i && i.qty <= 0)
  if (!out.length) return null
  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800 ring-1 ring-amber-200">
      <AlertTriangle size={17} className="mt-px shrink-0 text-amber-600" />
      <div>
        <b>{tr('Skladda tugagan', 'На складе закончилось')}:</b> {out.map((i) => `${i!.name} (${fmtQty(i!.qty)} ${i!.unit})`).join(', ')}.{' '}
        {tr('Natijani saqlash mumkin — katta hamshiraga xabar bering.', 'Результат можно сохранить — сообщите старшей медсестре.')}
      </div>
    </div>
  )
}
