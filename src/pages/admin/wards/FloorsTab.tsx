import { Layers, Plus, Save } from 'lucide-react'
import { ActionButton } from '@/components/ui/ActionButton'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/misc'
import { removeById, upsert } from '@/data/actions'
import { uid } from '@/data/db'
import type { Db, Floor } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'
import { nextName, roomOccupancy, toNum } from './wardAdmin'
import { NameFields } from './WardUi'

export function FloorsTab({ db }: { db: Db }) {
  const tr = useTr()
  const loc = useLoc()
  const [edit, setEdit] = useState<Floor | 'new' | null>(null)
  const [num, setNum] = useState('')
  const [uz, setUz] = useState('')
  const [ru, setRu] = useState('')
  // so'rov ketmoqda (jadvaldagi `busy` — band o'rinlar soni, nomi to'qnashmasin)
  const [pending, run] = useBusy()

  const floors = [...db.floors].sort((a, b) => a.number - b.number)

  const open = (f: Floor | 'new') => {
    setEdit(f)
    if (f === 'new') {
      const next = floors.reduce((m, x) => Math.max(m, x.number), 0) + 1
      setNum(String(next))
      setUz(`${next}-qavat`)
      setRu(`${next}-й этаж`)
    } else {
      setNum(String(f.number))
      setUz(f.name.uz)
      setRu(f.name.ru)
    }
  }

  const save = async () => {
    if (!edit) return
    const n = toNum(num)
    if (!Number.isInteger(n)) return alertError(tr('Qavat raqamini kiriting', 'Укажите номер этажа'))
    if (db.floors.some((f) => f.number === n && (edit === 'new' || f.id !== edit.id)))
      return alertError(tr(`${n}-qavat allaqachon bor`, `${n}-й этаж уже существует`))
    const base = edit === 'new' ? undefined : edit
    const name = nextName(base?.name, uz || `${n}-qavat`, ru || `${n}-й этаж`)
    // oyna faqat saqlangandan keyin yopiladi
    await run(async () => {
      await upsert('floors', { id: base?.id ?? uid('fl'), number: n, name })
      setEdit(null)
      toast(tr('Saqlandi', 'Сохранено'))
    })
  }

  const remove = async (f: Floor) => {
    const rooms = db.rooms.filter((r) => r.floorId === f.id).length
    if (rooms > 0)
      return alertError(
        tr("Qavatni o'chirib bo'lmaydi", 'Нельзя удалить этаж'),
        tr(`Bu qavatda ${rooms} ta palata bor. Avval palatalarni o'chiring yoki boshqa qavatga o'tkazing.`, `На этаже ${rooms} палат(ы). Сначала удалите их или перенесите на другой этаж.`),
      )
    if (await confirmDialog(tr(`${loc(f.name)} o'chirilsinmi?`, `Удалить «${loc(f.name)}»?`), undefined, tr("O'chirish", 'Удалить'), true)) {
      await run(async () => {
        await removeById('floors', f.id)
        toast(tr("O'chirildi", 'Удалено'))
      })
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex-1">
          <div className="font-semibold text-brand-950">{tr('Qavatlar', 'Этажи')}</div>
          <div className="text-[12.5px] text-slate-500">{tr("Palatasi bor qavatni o'chirib bo'lmaydi", 'Этаж с палатами удалить нельзя')}</div>
        </div>
        <Button variant="primary" icon={Plus} onClick={() => open('new')}>
          {tr("Qavat qo'shish", 'Добавить этаж')}
        </Button>
      </div>
      {floors.length === 0 ? (
        <EmptyState icon={Layers} title={tr("Qavatlar yo'q", 'Этажей нет')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-16">№</th>
                <th>{tr('Nomi', 'Название')}</th>
                <th className="text-right">{tr('Palatalar', 'Палаты')}</th>
                <th className="text-right">{tr("O'rinlar (band / jami)", 'Койки (занято / всего)')}</th>
                <th className="w-28" />
              </tr>
            </thead>
            <tbody>
              {floors.map((f) => {
                const rooms = db.rooms.filter((r) => r.floorId === f.id)
                const active = rooms.filter((r) => r.active)
                const cap = active.reduce((s, r) => s + r.capacity, 0)
                const busy = active.reduce((s, r) => s + roomOccupancy(db, r).count, 0)
                return (
                  <tr key={f.id}>
                    <td>
                      <span className="grid size-8 place-items-center rounded-lg bg-brand-100 text-sm font-bold text-brand-700">{f.number}</span>
                    </td>
                    <td className="font-semibold text-brand-950">{loc(f.name)}</td>
                    <td className="text-right tabular-nums">
                      {active.length}
                      {rooms.length > active.length && <span className="text-slate-400"> (+{rooms.length - active.length} {tr('nofaol', 'неакт.')})</span>}
                    </td>
                    <td className="text-right tabular-nums">
                      {busy} / {cap}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <ActionButton kind="edit" onClick={() => open(f)} />
                        <ActionButton kind="delete" disabled={pending} onClick={() => void remove(f)} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={edit !== null}
        onClose={() => setEdit(null)}
        icon={Layers}
        size="sm"
        title={edit === 'new' ? tr('Yangi qavat', 'Новый этаж') : tr('Qavatni tahrirlash', 'Изменить этаж')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              {tr('Bekor qilish', 'Отмена')}
            </Button>
            <Button variant="primary" icon={Save} loading={pending} onClick={save}>
              {tr('Saqlash', 'Сохранить')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={tr('Qavat raqami', 'Номер этажа')} required>
            <input className="input" type="number" inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value)} />
          </Field>
          <NameFields uz={uz} ru={ru} onUz={setUz} onRu={setRu} />
        </div>
      </Modal>
    </div>
  )
}
