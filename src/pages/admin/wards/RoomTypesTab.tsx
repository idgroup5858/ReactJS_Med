import { BedDouble, Plus, Save, Sun, Users } from 'lucide-react'
import { ActionButton } from '@/components/ui/ActionButton'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/misc'
import { removeById, upsert } from '@/data/actions'
import { uid } from '@/data/db'
import { fmtMoney } from '@/domain/format'
import type { Db, RoomType } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'
import { nextName, toNum } from './wardAdmin'
import { NameFields, Note } from './WardUi'

export function RoomTypesTab({ db }: { db: Db }) {
  const tr = useTr()
  const loc = useLoc()
  const [edit, setEdit] = useState<RoomType | 'new' | null>(null)
  const [uz, setUz] = useState('')
  const [ru, setRu] = useState('')
  const [price, setPrice] = useState('')
  const [priceComp, setPriceComp] = useState('')
  const [dayCare, setDayCare] = useState(false)
  const [busy, run] = useBusy()

  const open = (t: RoomType | 'new') => {
    setEdit(t)
    setUz(t === 'new' ? '' : t.name.uz)
    setRu(t === 'new' ? '' : t.name.ru)
    setPrice(t === 'new' ? '' : String(t.pricePerDay))
    setPriceComp(t === 'new' || !t.priceWithCompanion ? '' : String(t.priceWithCompanion))
    setDayCare(t !== 'new' && !!t.dayCare)
  }

  const save = async () => {
    if (!edit) return
    if (!uz.trim()) return alertError(tr('Nomini kiriting', 'Укажите название'))
    const p = toNum(price)
    if (!Number.isFinite(p) || p <= 0) return alertError(tr("Kunlik narxni to'g'ri kiriting", 'Укажите корректную цену за день'))
    const pc = priceComp.trim() ? toNum(priceComp) : undefined
    if (pc !== undefined && (!Number.isFinite(pc) || pc < p))
      return alertError(tr("Qarovchi bilan narx oddiy narxdan kam bo'lmasin", 'Цена с сопровождающим не может быть ниже обычной'))
    const base = edit === 'new' ? undefined : edit
    const item: RoomType = { id: base?.id ?? uid('rt'), name: nextName(base?.name, uz, ru), pricePerDay: Math.round(p) }
    if (pc !== undefined) item.priceWithCompanion = Math.round(pc)
    if (dayCare) item.dayCare = true
    // oyna faqat saqlangandan keyin yopiladi
    await run(async () => {
      await upsert('roomTypes', item)
      setEdit(null)
      toast(tr('Saqlandi', 'Сохранено'))
    })
  }

  const remove = async (t: RoomType) => {
    const used = db.rooms.filter((r) => r.roomTypeId === t.id)
    if (used.length > 0)
      return alertError(
        tr("Palata turini o'chirib bo'lmaydi", 'Нельзя удалить тип палаты'),
        tr(`Bu tur ${used.length} ta palatada ishlatilgan: ${used.map((r) => r.number).join(', ')}`, `Тип используется в ${used.length} палат(ах): ${used.map((r) => r.number).join(', ')}`),
      )
    if (await confirmDialog(tr(`"${loc(t.name)}" o'chirilsinmi?`, `Удалить «${loc(t.name)}»?`), undefined, tr("O'chirish", 'Удалить'), true)) {
      await run(async () => {
        await removeById('roomTypes', t.id)
        toast(tr("O'chirildi", 'Удалено'))
      })
    }
  }

  return (
    <div>
      <Note>
        {tr(
          "Narx o'zgarishi faqat yangi yotqizish va boshqa palataga ko'chirishlarga ta'sir qiladi. Hozir yotgan bemorlarning narxi yotqizilgan paytdagicha qoladi.",
          'Изменение цены действует только для новых госпитализаций и переводов. Для уже лежащих пациентов цена остаётся прежней.',
        )}
      </Note>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex-1">
            <div className="font-semibold text-brand-950">{tr('Palata turlari va narxlari', 'Типы палат и цены')}</div>
            <div className="text-[12.5px] text-slate-500">{tr("Palatalarda ishlatilgan turni o'chirib bo'lmaydi", 'Используемый тип удалить нельзя')}</div>
          </div>
          <Button variant="primary" icon={Plus} onClick={() => open('new')}>
            {tr("Tur qo'shish", 'Добавить тип')}
          </Button>
        </div>
        {db.roomTypes.length === 0 ? (
          <EmptyState icon={BedDouble} title={tr("Palata turlari yo'q", 'Типов палат нет')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Nomi', 'Название')}</th>
                  <th className="text-right">{tr("Kunlik narx (so'm)", 'Цена за день (сум)')}</th>
                  <th className="text-right">{tr('Qarovchi bilan', 'С сопровождающим')}</th>
                  <th className="text-right">{tr('Palatalar', 'Палаты')}</th>
                  <th className="w-28" />
                </tr>
              </thead>
              <tbody>
                {db.roomTypes.map((t) => {
                  const rooms = db.rooms.filter((r) => r.roomTypeId === t.id)
                  return (
                    <tr key={t.id}>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-brand-950">{loc(t.name)}</span>
                          {t.dayCare && (
                            <Badge tone="aqua" icon={Sun}>
                              {tr('Kunduzgi', 'Дневной')}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="text-right font-semibold tabular-nums">{fmtMoney(t.pricePerDay)}</td>
                      <td className="text-right tabular-nums">
                        {t.priceWithCompanion ? (
                          <span className="inline-flex items-center gap-1">
                            <Users size={13} className="text-brand-500" />
                            {fmtMoney(t.priceWithCompanion)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="text-right text-slate-600 tabular-nums">{rooms.length ? rooms.map((r) => r.number).join(', ') : '—'}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <ActionButton kind="edit" onClick={() => open(t)} />
                          <ActionButton kind="delete" disabled={busy} onClick={() => void remove(t)} />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={edit !== null}
        onClose={() => setEdit(null)}
        icon={BedDouble}
        title={edit === 'new' ? tr('Yangi palata turi', 'Новый тип палаты') : tr('Palata turini tahrirlash', 'Изменить тип палаты')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              {tr('Bekor qilish', 'Отмена')}
            </Button>
            <Button variant="primary" icon={Save} loading={busy} onClick={save}>
              {tr('Saqlash', 'Сохранить')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <NameFields uz={uz} ru={ru} onUz={setUz} onRu={setRu} autoFocus />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr("Kunlik narx, so'm (1 kishi)", 'Цена за день, сум (1 чел.)')} required>
              <input className="input" type="number" inputMode="numeric" min={0} step={1000} value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field label={tr("Qarovchi bilan, so'm", 'С сопровождающим, сум')} hint={tr("Bo'sh — qarovchi qo'shib bo'lmaydi", 'Пусто — без сопровождающего')}>
              <input className="input" type="number" inputMode="numeric" min={0} step={1000} value={priceComp} onChange={(e) => setPriceComp(e.target.value)} />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-aqua-50/60 px-3 py-2.5 text-[13.5px] text-slate-700 ring-1 ring-aqua-200/70 select-none">
            <input type="checkbox" className="size-4 accent-aqua-600" checked={dayCare} onChange={(e) => setDayCare(e.target.checked)} />
            <Sun size={16} className="text-aqua-600" />
            {tr('Kunduzgi statsionar (bemor kechqurun uyiga ketadi)', 'Дневной стационар (пациент вечером уходит домой)')}
          </label>
          {edit !== 'new' && edit && (
            <div className="text-[12px] text-slate-500">
              {tr("Eslatma: narx o'zgarishi hozir yotgan bemorlar hisobiga ta'sir qilmaydi.", 'Напоминание: изменение цены не влияет на счёт уже лежащих пациентов.')}
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}
