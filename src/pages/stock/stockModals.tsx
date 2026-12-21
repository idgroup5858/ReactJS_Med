import { ArrowDownToLine, ArrowUpFromLine, Microscope, Package, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { receiveStock, removeEquipment, removeStockItem, saveEquipment, saveStockItem, writeOffStock } from '@/data/actions'
import { uid, useDb } from '@/data/db'
import { todayISO } from '@/domain/dates'
import { fmtMoney } from '@/domain/format'
import { equipmentStatusLabel } from '@/domain/labels'
import { avgCost, fmtQty, sortedItems } from '@/domain/stock'
import type { Equipment, EquipmentStatus, StockItem } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'

const EQUIPMENT_STATUSES: EquipmentStatus[] = ['working', 'repair', 'retired']
const UNITS = ['dona', 'ml', 'l', 'g', 'quti', 'paket', 'flakon', 'rulon', 'juft', "to'plam"]

/** "12,5" → 12.5; bo'sh yoki noto'g'ri — NaN. */
const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/\s/g, '').replace(',', '.')))
const qtyInput = (s: string) => s.replace(/[^\d.,]/g, '')

// ─────────────────────────── material ───────────────────────────

export function ItemModal({ item, onClose }: { item?: StockItem; onClose: () => void }) {
  const tr = useTr()
  const db = useDb()
  const [name, setName] = useState(item?.name ?? '')
  const [unit, setUnit] = useState(item?.unit ?? 'dona')
  const [equipmentId, setEquipmentId] = useState(item?.equipmentId ?? '')
  const [minQty, setMinQty] = useState(item?.minQty != null ? String(item.minQty) : '')
  const [active, setActive] = useState(item?.active ?? true)
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()
  const min = num(minQty)
  const errors = {
    name: !name.trim() ? tr('Nomini kiriting', 'Введите название') : undefined,
    unit: !unit.trim() ? tr("O'lchov birligini kiriting", 'Введите единицу') : undefined,
    minQty: minQty.trim() && !(min >= 0) ? tr("Son kiriting", 'Введите число') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const equipment = db.equipment.filter((e) => e.status !== 'retired' || e.id === item?.equipmentId)

  const save = () => {
    setTried(true)
    if (!valid) return
    void run(async () => {
      await saveStockItem({ id: item?.id ?? uid('si'), name: name.trim(), unit: unit.trim(), equipmentId: equipmentId || undefined, minQty: minQty.trim() ? min : undefined, active })
      toast(item ? tr('Material saqlandi', 'Материал сохранён') : tr("Material qo'shildi", 'Материал добавлен'))
      onClose()
    })
  }
  const remove = async () => {
    if (!item) return
    const ok = await confirmDialog(tr("Materialni o'chirasizmi?", 'Удалить материал?'), item.name, tr("O'chirish", 'Удалить'), true)
    if (!ok) return
    await run(async () => {
      await removeStockItem(item.id)
      toast(tr("Material o'chirildi", 'Материал удалён'))
      onClose()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={Package}
      title={item ? tr('Materialni tahrirlash', 'Редактирование материала') : tr('Yangi material', 'Новый материал')}
      subtitle={tr("Qoldiq faqat kirim va chiqim bilan o'zgaradi", 'Остаток меняется только приходом и расходом')}
      footer={
        <>
          {item && (
            <Button variant="ghost" icon={Trash2} className="mr-auto text-rose-600 hover:bg-rose-50" disabled={busy} onClick={() => void remove()}>
              {tr("O'chirish", 'Удалить')}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Save} loading={busy} onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label={tr('Nomi', 'Название')} required error={tried ? errors.name : undefined}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('Masalan: Probirka (binafsha qopqoq)', 'Например: Пробирка (фиолетовая крышка)')} autoFocus={!item} />
        </Field>
        <Field label={tr("O'lchov birligi", 'Единица измерения')} required error={tried ? errors.unit : undefined}>
          <input className="input" list="stock-units" value={unit} onChange={(e) => setUnit(e.target.value)} />
          <datalist id="stock-units">
            {UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>
        <Field label={tr('Minimal qoldiq', 'Минимальный остаток')} hint={tr('Shundan kam qolsa — ogohlantirish', 'Если меньше — предупреждение')} error={tried ? errors.minQty : undefined}>
          <input className="input tabular-nums" inputMode="decimal" value={minQty} onChange={(e) => setMinQty(qtyInput(e.target.value))} placeholder="20" />
        </Field>
        <Field className="sm:col-span-2" label={tr('Apparat', 'Аппарат')} hint={tr("Hisobotda shu apparat bo'yicha guruhlanadi", 'В отчёте группируется по этому аппарату')}>
          <select className="input" value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)}>
            <option value="">{tr('— umumiy (apparatsiz) —', '— общее (без аппарата) —')}</option>
            {equipment.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
                {e.serial ? ` · ${e.serial}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" className="size-4 accent-brand-600" checked={active} onChange={(e) => setActive(e.target.checked)} />
          {tr('Faol (ishlatilmay qolgan bo‘lsa — o‘chiring)', 'Активен (снимите, если больше не используется)')}
        </label>
      </div>
    </Modal>
  )
}

// ─────────────────────────── apparat ───────────────────────────

export function EquipmentModal({ equipment, onClose }: { equipment?: Equipment; onClose: () => void }) {
  const tr = useTr()
  const [name, setName] = useState(equipment?.name ?? '')
  const [serial, setSerial] = useState(equipment?.serial ?? '')
  const [purchaseDate, setPurchaseDate] = useState(equipment?.purchaseDate ?? '')
  const [status, setStatus] = useState<EquipmentStatus>(equipment?.status ?? 'working')
  const [note, setNote] = useState(equipment?.note ?? '')
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()
  const error = !name.trim() ? tr('Nomini kiriting', 'Введите название') : undefined

  const save = () => {
    setTried(true)
    if (error) return
    void run(async () => {
      await saveEquipment({
        id: equipment?.id ?? uid('eq'),
        name: name.trim(),
        serial: serial.trim() || undefined,
        purchaseDate: purchaseDate || undefined,
        status,
        note: note.trim() || undefined,
      })
      toast(equipment ? tr('Apparat saqlandi', 'Аппарат сохранён') : tr("Apparat qo'shildi", 'Аппарат добавлен'))
      onClose()
    })
  }
  const remove = async () => {
    if (!equipment) return
    const ok = await confirmDialog(tr("Apparatni o'chirasizmi?", 'Удалить аппарат?'), equipment.name, tr("O'chirish", 'Удалить'), true)
    if (!ok) return
    await run(async () => {
      await removeEquipment(equipment.id)
      toast(tr("Apparat o'chirildi", 'Аппарат удалён'))
      onClose()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={Microscope}
      title={equipment ? tr('Apparatni tahrirlash', 'Редактирование аппарата') : tr('Yangi apparat', 'Новый аппарат')}
      footer={
        <>
          {equipment && (
            <Button variant="ghost" icon={Trash2} className="mr-auto text-rose-600 hover:bg-rose-50" disabled={busy} onClick={() => void remove()}>
              {tr("O'chirish", 'Удалить')}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Save} loading={busy} onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label={tr('Nomi', 'Название')} required error={tried ? error : undefined}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('Masalan: Gematologik analizator', 'Например: Гематологический анализатор')} autoFocus={!equipment} />
        </Field>
        <Field label={tr('Seriya raqami', 'Серийный номер')}>
          <input className="input" value={serial} onChange={(e) => setSerial(e.target.value)} />
        </Field>
        <Field label={tr('Sotib olingan sana', 'Дата покупки')}>
          <input type="date" className="input" value={purchaseDate} max={todayISO()} onChange={(e) => setPurchaseDate(e.target.value)} />
        </Field>
        <Field className="sm:col-span-2" label={tr('Holati', 'Состояние')}>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value as EquipmentStatus)}>
            {EQUIPMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {equipmentStatusLabel(tr, s)}
              </option>
            ))}
          </select>
        </Field>
        <Field className="sm:col-span-2" label={tr('Izoh', 'Комментарий')}>
          <textarea className="input min-h-16 py-2" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

// ─────────────────────────── kirim / chiqim ───────────────────────────

/** Kirim (miqdor + narx yoki jami summa) yoki qo'lda hisobdan chiqarish (sababi majburiy). */
export function MoveModal({ kind, item, onClose }: { kind: 'in' | 'out'; item?: StockItem; onClose: () => void }) {
  const tr = useTr()
  const db = useDb()
  const items = sortedItems(db).filter((i) => i.active || i.id === item?.id)
  const [itemId, setItemId] = useState(item?.id ?? '')
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState('')
  const [sum, setSum] = useState('')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()
  const selected = db.stockItems.find((i) => i.id === itemId)
  const q = num(qty)
  const total = Number(sum.replace(/\D/g, ''))
  const isIn = kind === 'in'
  const avg = selected ? avgCost(db.stockMoves, selected.id) : 0

  const errors = {
    item: !selected ? tr('Materialni tanlang', 'Выберите материал') : undefined,
    qty: !(q > 0) ? tr('Miqdorni kiriting', 'Введите количество') : undefined,
    sum: isIn && sum.replace(/\D/g, '') === '' ? tr('Summani kiriting', 'Введите сумму') : undefined,
    note: !isIn && !note.trim() ? tr('Sababini yozing', 'Укажите причину') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)

  // narx ↔ jami summa: birini yozsa, ikkinchisi hisoblanadi
  const onPrice = (v: string) => {
    const p = v.replace(/\D/g, '')
    setPrice(p)
    if (p && q > 0) setSum(String(Math.round(Number(p) * q)))
  }
  const onSum = (v: string) => {
    const s = v.replace(/\D/g, '')
    setSum(s)
    if (s && q > 0) setPrice(String(Math.round(Number(s) / q)))
  }
  const onQty = (v: string) => {
    const next = qtyInput(v)
    setQty(next)
    const nq = num(next)
    if (price && nq > 0) setSum(String(Math.round(Number(price) * nq)))
  }

  const save = () => {
    setTried(true)
    if (!valid || !selected) return
    void run(async () => {
      if (isIn) await receiveStock({ itemId: selected.id, qty: q, sum: total, note: note.trim() || undefined })
      else await writeOffStock({ itemId: selected.id, qty: q, note: note.trim() })
      toast(isIn ? tr('Kirim saqlandi', 'Приход сохранён') : tr('Hisobdan chiqarildi', 'Списано'))
      onClose()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={isIn ? ArrowDownToLine : ArrowUpFromLine}
      title={isIn ? tr('Kirim (prixod)', 'Приход') : tr('Hisobdan chiqarish', 'Списание')}
      subtitle={
        selected
          ? tr(`Hozirgi qoldiq: ${fmtQty(selected.qty)} ${selected.unit}`, `Текущий остаток: ${fmtQty(selected.qty)} ${selected.unit}`)
          : isIn
            ? tr("Kelgan material, miqdori va to'langan summa", 'Поступивший материал, количество и сумма')
            : tr('Singan, muddati o‘tgan yoki yo‘qolgan material', 'Разбитый, просроченный или утерянный материал')
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant={isIn ? 'primary' : 'danger'} icon={Save} loading={busy} onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label={tr('Material', 'Материал')} required error={tried ? errors.item : undefined}>
          <select className="input" value={itemId} onChange={(e) => setItemId(e.target.value)} disabled={!!item}>
            <option value="">{tr('— tanlang —', '— выберите —')}</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({fmtQty(i.qty)} {i.unit})
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${tr('Miqdor', 'Количество')}${selected ? `, ${selected.unit}` : ''}`} required error={tried ? errors.qty : undefined}>
          <input className="input text-right font-semibold tabular-nums" inputMode="decimal" value={qty} onChange={(e) => onQty(e.target.value)} placeholder="0" autoFocus={!!item} />
        </Field>
        {isIn ? (
          <>
            <Field label={tr('1 birlik narxi', 'Цена за единицу')} hint={avg > 0 ? tr(`O'rtacha: ${fmtMoney(Math.round(avg))} so'm`, `Средняя: ${fmtMoney(Math.round(avg))} сум`) : undefined}>
              <input className="input text-right tabular-nums" inputMode="numeric" value={price ? fmtMoney(Number(price)) : ''} onChange={(e) => onPrice(e.target.value)} placeholder="0" />
            </Field>
            <Field className="sm:col-span-2" label={tr("Jami to'langan summa", 'Итого оплачено')} required error={tried ? errors.sum : undefined}>
              <div className="relative">
                <input className="input pr-14 text-right text-[15px] font-bold tabular-nums" inputMode="numeric" value={sum ? fmtMoney(Number(sum)) : ''} onChange={(e) => onSum(e.target.value)} placeholder="0" />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">{tr("so'm", 'сум')}</span>
              </div>
            </Field>
            <Field className="sm:col-span-2" label={tr('Izoh', 'Комментарий')}>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Yetkazib beruvchi, hujjat raqami', 'Поставщик, номер документа')} />
            </Field>
          </>
        ) : (
          <Field className="sm:col-span-2" label={tr('Sababi', 'Причина')} required error={tried ? errors.note : undefined}>
            <textarea className="input min-h-16 py-2" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Masalan: muddati o‘tgan, singan', 'Например: просрочен, разбит')} />
          </Field>
        )}
      </div>
    </Modal>
  )
}
