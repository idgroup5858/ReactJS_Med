import { Microscope, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { fmtDate } from '@/domain/format'
import { equipmentStatusLabel } from '@/domain/labels'
import { fmtQty, isLow } from '@/domain/stock'
import type { Equipment, EquipmentStatus } from '@/domain/types'
import { useTr } from '@/i18n'
import { EquipmentModal } from './stockModals'

const TONE: Record<EquipmentStatus, BadgeTone> = { working: 'aqua', repair: 'amber', retired: 'gray' }
const ORDER: Record<EquipmentStatus, number> = { working: 0, repair: 1, retired: 2 }

/** Apparatlar ro'yxati: holati va unga bog'langan materiallar qoldig'i. Tahrirlash — admin va katta hamshira. */
export function EquipmentView({ manage }: { manage: boolean }) {
  const tr = useTr()
  const db = useDb()
  const [dialog, setDialog] = useState<{ equipment?: Equipment } | null>(null)
  const list = [...db.equipment].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name))

  return (
    <Card>
      <CardHeader
        icon={Microscope}
        title={tr('Apparatlar', 'Аппараты')}
        subtitle={tr('Laboratoriya va diagnostika uskunalari', 'Лабораторное и диагностическое оборудование')}
        band
        actions={
          manage && (
            <Button variant="soft" size="sm" icon={Plus} onClick={() => setDialog({})}>
              {tr('Yangi apparat', 'Новый аппарат')}
            </Button>
          )
        }
      />
      {list.length === 0 ? (
        <EmptyState icon={Microscope} title={tr("Apparatlar hali qo'shilmagan", 'Аппараты ещё не добавлены')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>{tr('Apparat', 'Аппарат')}</th>
                <th>{tr('Seriya raqami', 'Серийный номер')}</th>
                <th>{tr('Sotib olingan', 'Куплен')}</th>
                <th>{tr('Holati', 'Состояние')}</th>
                <th>{tr('Materiallar qoldig‘i', 'Остатки материалов')}</th>
                {manage && <th />}
              </tr>
            </thead>
            <tbody>
              {list.map((e) => {
                const items = db.stockItems.filter((i) => i.equipmentId === e.id && i.active)
                return (
                  <tr key={e.id} className={cx(e.status === 'retired' && 'opacity-55')}>
                    <td>
                      <div className="font-semibold text-brand-950">{e.name}</div>
                      {e.note && <div className="text-xs text-slate-500">{e.note}</div>}
                    </td>
                    <td className="text-[13px] text-slate-600">{e.serial || <span className="text-slate-300">—</span>}</td>
                    <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">{e.purchaseDate ? fmtDate(e.purchaseDate) : <span className="text-slate-300">—</span>}</td>
                    <td className="whitespace-nowrap">
                      <Badge tone={TONE[e.status]}>{equipmentStatusLabel(tr, e.status)}</Badge>
                    </td>
                    <td className="text-[13px] text-slate-600">
                      {items.length === 0 ? (
                        <span className="text-slate-300">—</span>
                      ) : (
                        items.map((i) => (
                          <div key={i.id} className="whitespace-nowrap">
                            {i.name}: <b className={isLow(i) ? 'text-rose-600' : 'text-brand-900'}>{fmtQty(i.qty)}</b> {i.unit}
                          </div>
                        ))
                      )}
                    </td>
                    {manage && (
                      <td className="text-right">
                        <Button variant="ghost" size="xs" icon={Pencil} onClick={() => setDialog({ equipment: e })} title={tr('Tahrirlash', 'Редактировать')} />
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {dialog && <EquipmentModal equipment={dialog.equipment} onClose={() => setDialog(null)} />}
    </Card>
  )
}
