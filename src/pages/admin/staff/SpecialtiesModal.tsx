import { Check, Plus, Stethoscope } from 'lucide-react'
import { useState } from 'react'
import { ActionButton } from '@/components/ui/ActionButton'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/Modal'
import { removeSpecialty, saveSpecialty } from '@/data/actions'
import { uid, useDb } from '@/data/db'
import { roleLabel } from '@/domain/labels'
import type { Role, Specialty } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { runAction, useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { Switch } from '../shared/Switch'

/** Mutaxassislik bo'lishi mumkin bo'lgan rollar (ro'yxat shu tartibda guruhlanadi). */
const SPEC_ROLES: Role[] = ['doctor', 'diagnostics', 'physio', 'lab', 'admin']

interface Draft {
  id?: string
  uz: string
  ru: string
  roles: Role[]
}

const EMPTY: Draft = { uz: '', ru: '', roles: ['doctor'] }
const key = (t: string) => t.trim().toLowerCase()

/** Mutaxassisliklar ro'yxati: qo'shish, nomini tuzatish (hamma joyda o'zgaradi), nofaol qilish, o'chirish. */
export function SpecialtiesModal({ onClose }: { onClose: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()

  const used = (id: string) => db.staff.filter((s) => s.specialtyId === id).length
  const uz = draft.uz.trim()
  const ru = draft.ru.trim()
  const dup = db.specialties.find((s) => s.id !== draft.id && ((uz && key(s.name.uz) === key(uz)) || (ru && key(s.name.ru) === key(ru))))
  const error = !uz && !ru ? tr('Nomini kiriting', 'Введите название') : dup ? tr(`Ro'yxatda bor: ${loc(dup.name)}`, `Уже есть: ${loc(dup.name)}`) : !draft.roles.length ? tr('Kamida bitta rol', 'Хотя бы одна роль') : undefined

  const submit = () => {
    setTried(true)
    if (error) return
    const prev = draft.id ? db.specialties.find((s) => s.id === draft.id) : undefined
    const item: Specialty = { id: draft.id ?? uid('sp'), name: { uz: uz || ru, ru: ru || uz }, roles: draft.roles, active: prev?.active ?? true }
    const n = draft.id ? used(draft.id) : 0
    void run(async () => {
      await saveSpecialty(item)
      toast(draft.id ? (n ? tr(`Saqlandi — ${n} ta xodimda yangilandi`, `Сохранено — обновлено у ${n} сотр.`) : tr('Saqlandi', 'Сохранено')) : tr("Qo'shildi", 'Добавлено'))
      setDraft(EMPTY)
      setTried(false)
    })
  }

  const remove = async (s: Specialty) => {
    const ok = await confirmDialog(tr(`"${loc(s.name)}" o'chirilsinmi?`, `Удалить «${loc(s.name)}»?`), undefined, tr("O'chirish", 'Удалить'), true)
    if (!ok) return
    // xodimga biriktirilgan bo'lsa server rad etadi (specialty_in_use) — oyna chiqadi
    await runAction(async () => {
      await removeSpecialty(s.id)
      setDraft((d) => (d.id === s.id ? EMPTY : d))
      toast(tr("O'chirildi", 'Удалено'), 'info')
    })
  }

  const toggleRole = (r: Role) => setDraft((d) => ({ ...d, roles: d.roles.includes(r) ? d.roles.filter((x) => x !== r) : [...d.roles, r] }))

  const groups = SPEC_ROLES.map((role) => ({
    role,
    items: db.specialties.filter((s) => (s.roles.find((r) => SPEC_ROLES.includes(r)) ?? 'doctor') === role).sort((a, b) => Number(b.active) - Number(a.active) || loc(a.name).localeCompare(loc(b.name))),
  })).filter((g) => g.items.length > 0)

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={Stethoscope}
      title={tr('Mutaxassisliklar', 'Специальности')}
      subtitle={tr("Xodimga ro'yxatdan tanlanadi. Nomi tuzatilsa — hamma joyda o'zgaradi.", 'Сотруднику выбирается из списка. Исправите название — изменится везде.')}
      footer={
        <Button variant="soft" onClick={onClose}>
          {tr('Yopish', 'Закрыть')}
        </Button>
      }
    >
      {/* qo'shish / tahrirlash */}
      <div className={cx('mb-5 rounded-xl border p-3', draft.id ? 'border-amber-200 bg-amber-50/50' : 'border-brand-100 bg-brand-50/50')}>
        <div className="mb-2 text-[13px] font-semibold text-brand-900">{draft.id ? tr('Tahrirlash', 'Редактирование') : tr("Yangi mutaxassislik", 'Новая специальность')}</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input" value={draft.uz} onChange={(e) => setDraft({ ...draft, uz: e.target.value })} placeholder={tr("O'zbekcha: Pediatr", 'По-узбекски: Pediatr')} />
          <input className="input" value={draft.ru} onChange={(e) => setDraft({ ...draft, ru: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder={tr('Ruscha: Педиатр', 'По-русски: Педиатр')} />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-slate-500">{tr('Kimlar uchun:', 'Для кого:')}</span>
          {SPEC_ROLES.map((r) => {
            const on = draft.roles.includes(r)
            return (
              <button
                key={r}
                type="button"
                onClick={() => toggleRole(r)}
                className={cx(
                  'inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-semibold ring-1 transition ring-inset',
                  on ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-500 ring-slate-200 hover:text-brand-700',
                )}
              >
                {on && <Check size={12} />}
                {roleLabel(tr, r)}
              </button>
            )
          })}
          <div className="flex-1" />
          {draft.id && (
            <Button size="sm" variant="ghost" onClick={() => (setDraft(EMPTY), setTried(false))}>
              {tr('Bekor qilish', 'Отмена')}
            </Button>
          )}
          <Button size="sm" variant="primary" icon={draft.id ? Check : Plus} loading={busy} onClick={submit}>
            {draft.id ? tr('Saqlash', 'Сохранить') : tr("Qo'shish", 'Добавить')}
          </Button>
        </div>
        {tried && error && <div className="mt-1.5 text-xs text-rose-600">{error}</div>}
      </div>

      {/* ro'yxat */}
      <div className="space-y-4">
        {groups.map((g) => (
          <div key={g.role}>
            <div className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">{roleLabel(tr, g.role)}</div>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {g.items.map((s) => {
                const n = used(s.id)
                return (
                  <li key={s.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2', draft.id === s.id && 'bg-amber-50/60', !s.active && 'opacity-60')}>
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="font-medium text-slate-800">{loc(s.name)}</div>
                      <div className="text-xs text-slate-400">
                        {loc(s.name) === s.name.uz ? s.name.ru : s.name.uz}
                        {s.roles.length > 1 && ` · ${s.roles.map((r) => roleLabel(tr, r)).join(', ')}`}
                      </div>
                    </div>
                    <span className={cx('text-xs tabular-nums', n ? 'font-semibold text-brand-700' : 'text-slate-400')}>
                      {n} {tr('xodim', 'сотр.')}
                    </span>
                    <Switch
                      checked={s.active}
                      onChange={(v) => void runAction(() => saveSpecialty({ ...s, active: v }))}
                      title={s.active ? tr("Faol — tanlash ro'yxatida bor", 'Активна — есть в списке выбора') : tr('Nofaol — yangi xodimga tanlanmaydi', 'Неактивна — новому сотруднику не выбирается')}
                    />
                    <div className="flex items-center">
                      <ActionButton kind="edit" onClick={() => (setDraft({ id: s.id, uz: s.name.uz, ru: s.name.ru, roles: [...s.roles] }), setTried(false))} />
                      <ActionButton kind="delete" disabled={n > 0} label={n > 0 ? tr("Xodimlarga biriktirilgan — o'chirib bo'lmaydi, nofaol qiling", 'Назначена сотрудникам — удалить нельзя, деактивируйте') : undefined} onClick={() => void remove(s)} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </Modal>
  )
}
