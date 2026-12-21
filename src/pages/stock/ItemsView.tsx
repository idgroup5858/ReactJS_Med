import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, Package, Pencil, Plus, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, SearchInput, StatTile } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { fmtSum } from '@/domain/format'
import { avgCost, fmtQty, isLow, servicesUsing, sortedItems } from '@/domain/stock'
import type { StockItem } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { ItemModal, MoveModal } from './stockModals'

type Dialog = { kind: 'item'; item?: StockItem } | { kind: 'in' | 'out'; item?: StockItem }

/**
 * Materiallar qoldig'i. [manage] — admin va katta hamshira: narx/summa, kirim, chiqim, tahrirlash.
 * Laborant faqat miqdorni ko'radi.
 */
export function ItemsView({ manage }: { manage: boolean }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [q, setQ] = useState('')
  const [equipmentId, setEquipmentId] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  // nofaol (ishlatilmay qolgan) materiallar — faqat so'ralsa
  const [showInactive, setShowInactive] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const all = useMemo(() => sortedItems(db), [db])
  const items = all.filter(
    (i) =>
      (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase())) &&
      (!equipmentId || (equipmentId === '-' ? !i.equipmentId : i.equipmentId === equipmentId)) &&
      (!onlyLow || isLow(i)) &&
      (showInactive || i.active),
  )
  const low = all.filter(isLow).length
  const avg = (i: StockItem) => avgCost(db.stockMoves, i.id)
  const totalSum = manage ? all.reduce((s, i) => s + Math.max(0, i.qty) * avg(i), 0) : 0
  const eqName = (id?: string) => db.equipment.find((e) => e.id === id)?.name

  return (
    <div className="space-y-5">
      <div className={cx('grid gap-3', manage ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2')}>
        <StatTile label={tr('Materiallar', 'Материалы')} value={all.filter((i) => i.active).length} icon={Boxes} accent="brand" />
        <StatTile
          label={tr('Kam qolgan / tugagan', 'Мало / закончилось')}
          value={low}
          hint={low ? tr('kirim qilish kerak', 'нужен приход') : undefined}
          icon={AlertTriangle}
          accent={low ? 'red' : 'aqua'}
        />
        {manage && (
          <StatTile label={tr('Qoldiq summasi', 'Сумма остатка')} value={fmtSum(Math.round(totalSum))} hint={tr("o'rtacha kirim narxida", 'по средней цене прихода')} icon={Wallet} accent="navy" className="col-span-2 lg:col-span-1" />
        )}
      </div>

      <Card>
        <CardHeader
          icon={Package}
          title={tr('Qoldiq', 'Остатки')}
          subtitle={tr("Xizmat natijasi tayyor bo'lganda me'yor bo'yicha avtomatik kamayadi", 'Уменьшается автоматически по норме, когда результат услуги готов')}
          band
          actions={
            manage && (
              <>
                <Button variant="primary" size="sm" icon={ArrowDownToLine} onClick={() => setDialog({ kind: 'in' })} disabled={!all.length}>
                  {tr('Kirim', 'Приход')}
                </Button>
                <Button variant="soft" size="sm" icon={Plus} onClick={() => setDialog({ kind: 'item' })}>
                  {tr('Yangi material', 'Новый материал')}
                </Button>
              </>
            )
          }
        />
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
          <SearchInput className="min-w-52 flex-1" value={q} onChange={setQ} placeholder={tr('Material nomi', 'Название материала')} />
          <select className="input w-auto min-w-48" value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)}>
            <option value="">{tr('Barcha apparatlar', 'Все аппараты')}</option>
            {db.equipment.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
            <option value="-">{tr('Apparatsiz (umumiy)', 'Без аппарата (общие)')}</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="size-4 accent-brand-600" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />
            {tr('Faqat kam qolganlar', 'Только заканчивающиеся')}
          </label>
          {all.some((i) => !i.active) && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="size-4 accent-brand-600" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
              {tr(`Nofaollarni ko'rsatish (${all.filter((i) => !i.active).length})`, `Показать неактивные (${all.filter((i) => !i.active).length})`)}
            </label>
          )}
        </div>
        {items.length === 0 ? (
          <EmptyState
            icon={Package}
            title={all.length ? tr('Hech narsa topilmadi', 'Ничего не найдено') : tr("Skladda hali material yo'q", 'На складе пока нет материалов')}
            text={!all.length && manage ? tr("Material qo'shing, so'ng kirim qiling. Preyskurantda xizmatga sarf me'yorini belgilang.", 'Добавьте материал и оформите приход. В прейскуранте задайте норму расхода для услуги.') : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Material', 'Материал')}</th>
                  <th className="text-right">{tr('Qoldiq', 'Остаток')}</th>
                  <th className="text-right">{tr('Minimal', 'Минимум')}</th>
                  {manage && <th className="text-right">{tr("O'rtacha narx", 'Средняя цена')}</th>}
                  {manage && <th className="text-right">{tr('Summa', 'Сумма')}</th>}
                  <th>{tr('Qaysi xizmatlarga', 'Для каких услуг')}</th>
                  {manage && <th />}
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const lowNow = isLow(i)
                  const price = manage ? avg(i) : 0
                  const uses = servicesUsing(db, i.id)
                  return (
                    <tr key={i.id} className={cx(!i.active && 'opacity-55', lowNow && 'bg-rose-50/50')}>
                      <td>
                        <div className="font-semibold text-brand-950">{i.name}</div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          {eqName(i.equipmentId) ?? tr('umumiy', 'общий')}
                          {!i.active && <Badge tone="gray">{tr('nofaol', 'неактивен')}</Badge>}
                        </div>
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <span className={cx('font-bold tabular-nums', lowNow ? 'text-rose-600' : 'text-brand-950')}>{fmtQty(i.qty)}</span> <span className="text-xs text-slate-500">{i.unit}</span>
                        {lowNow && (
                          <div className="mt-0.5">
                            <Badge tone="red" icon={AlertTriangle}>
                              {i.qty <= 0 ? tr('Tugagan', 'Закончился') : tr('Kam qoldi', 'Мало')}
                            </Badge>
                          </div>
                        )}
                      </td>
                      <td className="text-right text-slate-500 tabular-nums">{i.minQty != null ? fmtQty(i.minQty) : '—'}</td>
                      {manage && <td className="text-right whitespace-nowrap text-slate-600 tabular-nums">{price ? fmtSum(Math.round(price)) : '—'}</td>}
                      {manage && <td className="text-right font-semibold whitespace-nowrap text-brand-900 tabular-nums">{price ? fmtSum(Math.round(Math.max(0, i.qty) * price)) : '—'}</td>}
                      <td className="max-w-[260px] text-[13px] text-slate-600">
                        {uses.length === 0 ? (
                          <span className="text-slate-300">—</span>
                        ) : (
                          uses.map((u) => (
                            <div key={u.service.id} className="truncate">
                              {loc(u.service.name)} <span className="text-slate-400">× {fmtQty(u.qty)}</span>
                            </div>
                          ))
                        )}
                      </td>
                      {manage && (
                        <td className="text-right whitespace-nowrap">
                          <Button variant="ghost" size="xs" icon={ArrowDownToLine} onClick={() => setDialog({ kind: 'in', item: i })} title={tr('Kirim', 'Приход')} />
                          <Button variant="ghost" size="xs" icon={ArrowUpFromLine} onClick={() => setDialog({ kind: 'out', item: i })} title={tr('Hisobdan chiqarish', 'Списание')} />
                          <Button variant="ghost" size="xs" icon={Pencil} onClick={() => setDialog({ kind: 'item', item: i })} title={tr('Tahrirlash', 'Редактировать')} />
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {dialog?.kind === 'item' && <ItemModal item={dialog.item} onClose={() => setDialog(null)} />}
      {(dialog?.kind === 'in' || dialog?.kind === 'out') && <MoveModal kind={dialog.kind} item={dialog.item} onClose={() => setDialog(null)} />}
    </div>
  )
}
