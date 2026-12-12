import { DoorOpen, Plus, Save, Sun } from 'lucide-react'
import { ActionButton } from '@/components/ui/ActionButton'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/misc'
import { removeById, upsert } from '@/data/actions'
import { uid } from '@/data/db'
import { fmtMoney } from '@/domain/format'
import type { Db, Room } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'
import { roomInHistory, roomOccupancy, toNum } from './wardAdmin'
import { Note } from './WardUi'

interface Form {
  floorId: string
  number: string
  roomTypeId: string
  capacity: string
  note: string
  active: boolean
}

export function RoomsTab({ db }: { db: Db }) {
  const tr = useTr()
  const loc = useLoc()
  const [floorFilter, setFloorFilter] = useState('')
  const [edit, setEdit] = useState<Room | 'new' | null>(null)
  const [form, setForm] = useState<Form>({ floorId: '', number: '', roomTypeId: '', capacity: '2', note: '', active: true })
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))
  const [busy, run] = useBusy()

  const floors = [...db.floors].sort((a, b) => a.number - b.number)
  const floorById = new Map(db.floors.map((f) => [f.id, f]))
  const typeById = new Map(db.roomTypes.map((t) => [t.id, t]))
  const rooms = db.rooms
    .filter((r) => !floorFilter || r.floorId === floorFilter)
    .sort(
      (a, b) =>
        (floorById.get(a.floorId)?.number ?? 0) - (floorById.get(b.floorId)?.number ?? 0) ||
        a.number.localeCompare(b.number, undefined, { numeric: true }),
    )

  const busyError = (room: Room, count: number, what: string) =>
    alertError(what, tr(`${room.number}-palatada hozir ${count} ta bemor yotibdi. Avval ularni chiqaring yoki boshqa palataga ko'chiring.`, `В палате ${room.number} сейчас ${count} пациент(ов). Сначала выпишите или переведите их.`))

  const open = (r: Room | 'new') => {
    setEdit(r)
    if (r === 'new')
      setForm({ floorId: floorFilter || floors[0]?.id || '', number: '', roomTypeId: db.roomTypes[0]?.id ?? '', capacity: '2', note: '', active: true })
    else setForm({ floorId: r.floorId, number: r.number, roomTypeId: r.roomTypeId, capacity: String(r.capacity), note: r.note ?? '', active: r.active })
  }

  const save = async () => {
    if (!edit) return
    const number = form.number.trim()
    const capacity = toNum(form.capacity)
    if (!form.floorId) return alertError(tr('Qavatni tanlang', 'Выберите этаж'))
    if (!number) return alertError(tr('Palata raqamini kiriting', 'Укажите номер палаты'))
    if (!form.roomTypeId) return alertError(tr('Palata turini tanlang', 'Выберите тип палаты'))
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 30) return alertError(tr("O'rinlar soni 1 dan 30 gacha", 'Количество коек от 1 до 30'))
    if (db.rooms.some((r) => r.number.toLowerCase() === number.toLowerCase() && (edit === 'new' || r.id !== edit.id)))
      return alertError(tr(`${number}-palata allaqachon bor`, `Палата ${number} уже существует`))
    if (edit !== 'new') {
      const occ = roomOccupancy(db, edit)
      if (!form.active && occ.count > 0) return busyError(edit, occ.count, tr("Palatani nofaol qilib bo'lmaydi", 'Нельзя деактивировать палату'))
      if (capacity < occ.maxBed)
        return alertError(
          tr("O'rinlar sonini kamaytirib bo'lmaydi", 'Нельзя уменьшить число коек'),
          tr(`${edit.number}-palataning ${occ.maxBed}-o'rnida bemor yotibdi — kamida ${occ.maxBed} ta o'rin bo'lishi kerak.`, `В палате ${edit.number} занята койка №${occ.maxBed} — нужно не меньше ${occ.maxBed} коек.`),
        )
    }
    const base = edit === 'new' ? undefined : edit
    const room: Room = {
      id: base?.id ?? uid('rm'),
      floorId: form.floorId,
      number,
      roomTypeId: form.roomTypeId,
      capacity,
      active: form.active,
    }
    if (form.note.trim()) room.note = form.note.trim()
    // oyna faqat saqlangandan keyin yopiladi
    await run(async () => {
      await upsert('rooms', room)
      setEdit(null)
      toast(tr('Saqlandi', 'Сохранено'))
    })
  }

  const toggle = async (r: Room) => {
    if (r.active) {
      const occ = roomOccupancy(db, r)
      if (occ.count > 0) return busyError(r, occ.count, tr("Palatani nofaol qilib bo'lmaydi", 'Нельзя деактивировать палату'))
    }
    await run(async () => {
      await upsert('rooms', { ...r, active: !r.active })
      toast(r.active ? tr('Palata nofaol qilindi', 'Палата деактивирована') : tr('Palata faollashtirildi', 'Палата активирована'))
    })
  }

  const remove = async (r: Room) => {
    const occ = roomOccupancy(db, r)
    if (occ.count > 0) return busyError(r, occ.count, tr("Palatani o'chirib bo'lmaydi", 'Нельзя удалить палату'))
    if (roomInHistory(db, r.id))
      return alertError(
        tr("Palatani o'chirib bo'lmaydi", 'Нельзя удалить палату'),
        tr("Bu palata kasallik tarixlarida va hisob-kitoblarda ishlatilgan. O'chirish o'rniga nofaol qiling.", 'Палата есть в историях болезни и расчётах. Вместо удаления деактивируйте её.'),
      )
    if (await confirmDialog(tr(`${r.number}-palata o'chirilsinmi?`, `Удалить палату ${r.number}?`), undefined, tr("O'chirish", 'Удалить'), true)) {
      await run(async () => {
        await removeById('rooms', r.id)
        toast(tr("O'chirildi", 'Удалено'))
      })
    }
  }

  const selType = typeById.get(form.roomTypeId)

  return (
    <div>
      <Note>
        {tr(
          "Bemor yotgan palatani o'chirib, nofaol qilib yoki o'rinlar sonini kamaytirib bo'lmaydi. Palata turini o'zgartirsangiz, yangi narx faqat yangi yotqizishlarga qo'llanadi.",
          'Палату с пациентами нельзя удалить, деактивировать или уменьшить число коек. При смене типа новая цена применяется только к новым госпитализациям.',
        )}
      </Note>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex-1">
            <div className="font-semibold text-brand-950">{tr('Palatalar', 'Палаты')}</div>
            <div className="text-[12.5px] text-slate-500">
              {tr(`${db.rooms.filter((r) => r.active).length} ta faol palata`, `${db.rooms.filter((r) => r.active).length} активных палат`)}
            </div>
          </div>
          <select className="input w-auto min-w-40" value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)}>
            <option value="">{tr('Barcha qavatlar', 'Все этажи')}</option>
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {loc(f.name)}
              </option>
            ))}
          </select>
          <Button variant="primary" icon={Plus} onClick={() => open('new')} disabled={floors.length === 0 || db.roomTypes.length === 0}>
            {tr("Palata qo'shish", 'Добавить палату')}
          </Button>
        </div>
        {rooms.length === 0 ? (
          <EmptyState icon={DoorOpen} title={tr("Palatalar yo'q", 'Палат нет')} text={floors.length === 0 ? tr("Avval qavat qo'shing", 'Сначала добавьте этаж') : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-20">{tr('Palata', 'Палата')}</th>
                  <th>{tr('Qavat', 'Этаж')}</th>
                  <th>{tr('Turi', 'Тип')}</th>
                  <th className="text-right">{tr("Narx/kun", 'Цена/день')}</th>
                  <th className="text-right">{tr("Band / o'rin", 'Занято / коек')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                  <th className="w-36" />
                </tr>
              </thead>
              <tbody>
                {rooms.map((r) => {
                  const type = typeById.get(r.roomTypeId)
                  const occ = roomOccupancy(db, r)
                  return (
                    <tr key={r.id} className={cx(!r.active && 'opacity-60')}>
                      <td>
                        <span className={cx('inline-grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm font-bold', type?.dayCare ? 'bg-aqua-100 text-aqua-700' : 'bg-brand-100 text-brand-700')}>
                          {r.number}
                        </span>
                      </td>
                      <td className="whitespace-nowrap">{loc(floorById.get(r.floorId)?.name) || '—'}</td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          {type?.dayCare && <Sun size={14} className="shrink-0 text-aqua-600" />}
                          <span className="font-medium text-slate-800">{loc(type?.name) || '—'}</span>
                        </div>
                        {r.note && <div className="text-[12px] text-slate-400">{r.note}</div>}
                      </td>
                      <td className="text-right tabular-nums">{type ? fmtMoney(type.pricePerDay) : '—'}</td>
                      <td className="text-right font-semibold tabular-nums">
                        <span className={occ.count ? 'text-brand-700' : 'text-slate-400'}>{occ.count}</span>
                        <span className="text-slate-400"> / </span>
                        {r.capacity}
                      </td>
                      <td>
                        {r.active ? (
                          <Badge tone="aqua" dot>
                            {tr('Faol', 'Активна')}
                          </Badge>
                        ) : (
                          <Badge tone="gray" dot>
                            {tr('Nofaol', 'Неактивна')}
                          </Badge>
                        )}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <ActionButton kind="edit" onClick={() => open(r)} />
                          <ActionButton kind={r.active ? 'deactivate' : 'activate'} disabled={busy} onClick={() => void toggle(r)} />
                          <ActionButton kind="delete" disabled={busy} onClick={() => void remove(r)} />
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
        icon={DoorOpen}
        title={edit === 'new' ? tr('Yangi palata', 'Новая палата') : tr(`${edit?.number ?? ''}-palatani tahrirlash`, `Изменить палату ${edit?.number ?? ''}`)}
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr('Qavat', 'Этаж')} required>
              <select className="input" value={form.floorId} onChange={(e) => set('floorId', e.target.value)}>
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {loc(f.name)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('Palata raqami', 'Номер палаты')} required hint={tr('Masalan: 9, 12, K-1', 'Например: 9, 12, K-1')}>
              <input className="input" value={form.number} onChange={(e) => set('number', e.target.value)} autoFocus={edit === 'new'} />
            </Field>
          </div>
          <Field
            label={tr('Palata turi', 'Тип палаты')}
            required
            hint={selType ? `${fmtMoney(selType.pricePerDay)} ${tr("so'm/kun", 'сум/день')}${selType.priceWithCompanion ? ` · ${tr('qarovchi bilan', 'с сопровожд.')} ${fmtMoney(selType.priceWithCompanion)}` : ''}` : undefined}
          >
            <select className="input" value={form.roomTypeId} onChange={(e) => set('roomTypeId', e.target.value)}>
              {db.roomTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {loc(t.name)}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr("O'rinlar soni", 'Количество коек')} required>
              <input className="input" type="number" inputMode="numeric" min={1} max={30} value={form.capacity} onChange={(e) => set('capacity', e.target.value)} />
            </Field>
            <Field label={tr('Izoh', 'Примечание')}>
              <input className="input" value={form.note} onChange={(e) => set('note', e.target.value)} />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-slate-700 select-none">
            <input type="checkbox" className="size-4 accent-brand-600" checked={form.active} onChange={(e) => set('active', e.target.checked)} />
            {tr('Faol (yotqizishda tanlash mumkin)', 'Активна (доступна при госпитализации)')}
          </label>
        </div>
      </Modal>
    </div>
  )
}
