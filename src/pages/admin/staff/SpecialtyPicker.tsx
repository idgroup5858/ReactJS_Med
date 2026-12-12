import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { saveSpecialty } from '@/data/actions'
import { uid, useDb } from '@/data/db'
import type { ID, Role } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'

const key = (t: string) => t.trim().toLowerCase()

/**
 * Mutaxassislik — ro'yxatdan tanlanadi (shu rol uchun faollari). Ro'yxatda yo'q bo'lsa — "+ Yangi" bilan shu yerning
 * o'zida qo'shiladi (ro'yxatga yoziladi va darhol tanlanadi).
 */
export function SpecialtyPicker({ role, value, onChange }: { role: Role; value: ID | undefined; onChange: (id: ID | undefined) => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [adding, setAdding] = useState<{ uz: string; ru: string } | null>(null)
  const [busy, run] = useBusy()

  const options = db.specialties
    .filter((s) => (s.active && s.roles.includes(role)) || s.id === value)
    .sort((a, b) => loc(a.name).localeCompare(loc(b.name)))

  const add = () => {
    if (!adding) return
    const uz = adding.uz.trim()
    const ru = adding.ru.trim()
    if (!uz && !ru) return
    const same = db.specialties.find((s) => (uz && key(s.name.uz) === key(uz)) || (ru && key(s.name.ru) === key(ru)))
    // tanlash — faqat server saqlagandan keyin (xato bo'lsa oyna chiqadi, panel ochiq qoladi)
    void run(async () => {
      if (same) {
        // bor ekan — shu rolga ham ochamiz va tanlaymiz
        if (!same.active || !same.roles.includes(role)) await saveSpecialty({ ...same, active: true, roles: same.roles.includes(role) ? same.roles : [...same.roles, role] })
        onChange(same.id)
        toast(tr("Bu mutaxassislik ro'yxatda bor edi — tanlandi", 'Такая специальность уже есть — выбрана'), 'info')
      } else {
        const id = uid('sp')
        await saveSpecialty({ id, name: { uz: uz || ru, ru: ru || uz }, roles: [role], active: true })
        onChange(id)
        toast(tr("Ro'yxatga qo'shildi", 'Добавлено в справочник'))
      }
      setAdding(null)
    })
  }

  return (
    <div className="sm:col-span-2">
      <Field label={tr('Mutaxassislik', 'Специальность')} hint={!adding && tr("Ro'yxat: Xodimlar → Mutaxassisliklar", 'Справочник: Сотрудники → Специальности')}>
        <div className="flex gap-2">
          <select className="input min-w-0 flex-1" value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
            <option value="">{tr('— tanlanmagan —', '— не выбрано —')}</option>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {loc(s.name)}
                {!s.active ? ` (${tr('nofaol', 'неактивна')})` : ''}
              </option>
            ))}
          </select>
          {!adding && (
            <Button variant="secondary" icon={Plus} onClick={() => setAdding({ uz: '', ru: '' })}>
              {tr('Yangi', 'Новая')}
            </Button>
          )}
        </div>
      </Field>
      {adding && (
        <div className="mt-2 rounded-xl border border-brand-100 bg-brand-50/50 p-3">
          <div className="mb-2 flex items-center justify-between gap-2 text-[13px] font-semibold text-brand-900">
            {tr("Ro'yxatga yangi mutaxassislik", 'Новая специальность в справочник')}
            <button type="button" onClick={() => setAdding(null)} className="grid size-7 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-white hover:text-slate-600" title={tr('Bekor qilish', 'Отмена')}>
              <X size={15} />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input className="input" autoFocus value={adding.uz} onChange={(e) => setAdding({ ...adding, uz: e.target.value })} placeholder={tr("O'zbekcha: Pediatr", 'По-узбекски: Pediatr')} />
            <input className="input" value={adding.ru} onChange={(e) => setAdding({ ...adding, ru: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={tr('Ruscha: Педиатр', 'По-русски: Педиатр')} />
            <Button variant="primary" icon={Plus} loading={busy} onClick={add} disabled={!adding.uz.trim() && !adding.ru.trim()}>
              {tr("Qo'shish", 'Добавить')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
