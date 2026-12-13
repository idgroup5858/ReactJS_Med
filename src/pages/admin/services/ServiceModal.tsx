import { ReceiptText, Save } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { upsert } from '@/data/actions'
import { uid, useDb } from '@/data/db'
import { categoryOrder, findCategory, isBuiltinCategory } from '@/domain/categories'
import { fmtMoney } from '@/domain/format'
import { categoryLabel } from '@/domain/labels'
import type { Service, ServiceCategory } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'
import { useLabNames } from '@/pages/lab/labNames'

interface Form {
  category: ServiceCategory
  groupUz: string
  groupRu: string
  nameUz: string
  nameRu: string
  price: string
  labTestId: string
  protocolIds: string[]
  perUnit: boolean
  active: boolean
}

function toForm(s: Service | undefined, category: ServiceCategory): Form {
  return {
    category: s?.category ?? category,
    groupUz: s?.group?.uz ?? '',
    groupRu: s?.group?.ru ?? '',
    nameUz: s?.name.uz ?? '',
    nameRu: s?.name.ru ?? '',
    price: s ? String(s.price) : '',
    labTestId: s?.labTestId ?? '',
    protocolIds: s?.protocolIds ?? [],
    perUnit: s?.perUnit ?? category === 'massage',
    active: s?.active ?? true,
  }
}

/** Xizmat qo'shish / tahrirlash. `service` bo'lmasa — yangi (tanlangan toifada). */
export function ServiceModal({ open, onClose, service, category }: { open: boolean; onClose: () => void; service?: Service; category: ServiceCategory }) {
  const tr = useTr()
  const ln = useLabNames()
  const db = useDb()
  const [form, setForm] = useState<Form>(() => toForm(service, category))
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  const isLab = form.category === 'lab' || form.category === 'ifa'
  const isProto = form.category === 'uzi' || form.category === 'ekg'
  const groups = [...new Map(db.services.filter((s) => s.category === form.category && s.group).map((s) => [s.group!.uz, s.group!])).values()]
  const priceNum = Number(form.price.replace(/\D/g, ''))
  const errors = {
    nameUz: !form.nameUz.trim() ? tr('Nomini kiriting', 'Введите название') : undefined,
    nameRu: !form.nameRu.trim() ? tr('Ruscha nomini kiriting', 'Введите название на русском') : undefined,
    price: form.price.replace(/\D/g, '') === '' ? tr('Narxni kiriting', 'Введите цену') : undefined,
  }
  const valid = !errors.nameUz && !errors.nameRu && !errors.price

  const save = async () => {
    setTried(true)
    if (!valid) return
    const sameCat = db.services.filter((s) => s.category === form.category)
    const gUz = form.groupUz.trim()
    const gRu = form.groupRu.trim()
    const item: Service = {
      id: service?.id ?? uid('svc'),
      category: form.category,
      group: gUz || gRu ? { uz: gUz || gRu, ru: gRu || gUz } : undefined,
      name: { uz: form.nameUz.trim(), ru: form.nameRu.trim() },
      price: priceNum,
      active: form.active,
      labTestId: isLab && form.labTestId ? form.labTestId : undefined,
      protocolIds: isProto && form.protocolIds.length ? form.protocolIds : undefined,
      perUnit: form.category === 'massage' ? form.perUnit : undefined,
      sort: service && service.category === form.category ? service.sort : Math.max(0, ...sameCat.map((s) => s.sort)) + 1,
    }
    // oyna faqat saqlangandan keyin yopiladi (xatoda — ochiq qoladi)
    await run(async () => {
      await upsert('services', item)
      toast(service ? tr('Xizmat saqlandi', 'Услуга сохранена') : tr("Xizmat qo'shildi", 'Услуга добавлена'))
      onClose()
    })
  }

  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined)

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={ReceiptText}
      title={service ? tr('Xizmatni tahrirlash', 'Редактирование услуги') : tr('Yangi xizmat', 'Новая услуга')}
      subtitle={tr("Narx o'zgarsa — faqat yangi yo'llanmalarga ta'sir qiladi", 'Изменение цены влияет только на новые направления')}
      footer={
        <>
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
        <Field label={tr('Toifa', 'Категория')} required>
          <select className="input" value={form.category} onChange={(e) => set('category', e.target.value as ServiceCategory)}>
            {categoryOrder(db)
              .filter((c) => c === form.category || isBuiltinCategory(c) || findCategory(db, c)?.active)
              .map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(tr, c)}
                </option>
              ))}
          </select>
        </Field>
        <Field
          label={
            form.category === 'massage'
              ? tr('1 birlik narxi', 'Цена 1 единицы')
              : findCategory(db, form.category)?.course
                ? tr('1 seans narxi', 'Цена 1 сеанса')
                : tr('Narx', 'Цена')
          }
          required
          error={err('price')}
        >
          <div className="relative">
            <input
              className="input pr-14 text-right font-semibold tabular-nums"
              inputMode="numeric"
              value={form.price ? fmtMoney(Number(form.price)) : ''}
              onChange={(e) => set('price', e.target.value.replace(/\D/g, ''))}
              placeholder="0"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">{tr("so'm", 'сум')}</span>
          </div>
        </Field>
        <Field label={tr('Nomi (o\'zbekcha)', 'Название (узб.)')} required error={err('nameUz')}>
          <input className="input" value={form.nameUz} onChange={(e) => set('nameUz', e.target.value)} placeholder={tr('Umumiy qon tahlili', 'Umumiy qon tahlili')} />
        </Field>
        <Field label={tr('Nomi (ruscha)', 'Название (рус.)')} required error={err('nameRu')}>
          <input className="input" value={form.nameRu} onChange={(e) => set('nameRu', e.target.value)} placeholder="Общий анализ крови" />
        </Field>
        <Field label={tr("Guruh (o'zbekcha)", 'Группа (узб.)')} hint={tr("Ro'yxatdan tanlang yoki yangi yozing", 'Выберите из списка или введите новую')}>
          <input
            className="input"
            list="svc-groups-uz"
            value={form.groupUz}
            onChange={(e) => {
              const v = e.target.value
              const g = groups.find((x) => x.uz === v)
              setForm((f) => ({ ...f, groupUz: v, groupRu: g ? g.ru : f.groupRu }))
            }}
          />
          <datalist id="svc-groups-uz">
            {groups.map((g) => (
              <option key={g.uz} value={g.uz} />
            ))}
          </datalist>
        </Field>
        <Field label={tr('Guruh (ruscha)', 'Группа (рус.)')}>
          <input className="input" value={form.groupRu} onChange={(e) => set('groupRu', e.target.value)} />
        </Field>

        {isLab && (
          <Field className="sm:col-span-2" label={tr('Natija shabloni (blanka)', 'Шаблон результата (бланк)')} hint={tr('Laborant shu blanka bo\'yicha natija kiritadi', 'Лаборант вводит результат по этому бланку')}>
            <select className="input" value={form.labTestId} onChange={(e) => set('labTestId', e.target.value)}>
              <option value="">{tr('— tanlanmagan (erkin matn) —', '— не выбран (свободный текст) —')}</option>
              {[...db.labTests]
                .sort((a, b) => ln.group(a.group).localeCompare(ln.group(b.group)) || ln.name(a).localeCompare(ln.name(b)))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {ln.group(t.group)} — {ln.name(t)}
                  </option>
                ))}
            </select>
          </Field>
        )}

        {isProto && (
          <div className="sm:col-span-2">
            <span className="label">{tr('Protokol shablonlari', 'Шаблоны протоколов')}</span>
            <div className="grid max-h-48 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-2">
              {db.protocols
                .filter((p) => p.kind === form.category)
                .map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-brand-50">
                    <input
                      type="checkbox"
                      className="size-4 accent-brand-600"
                      checked={form.protocolIds.includes(p.id)}
                      onChange={(e) => set('protocolIds', e.target.checked ? [...form.protocolIds, p.id] : form.protocolIds.filter((x) => x !== p.id))}
                    />
                    {p.name}
                  </label>
                ))}
              {db.protocols.filter((p) => p.kind === form.category).length === 0 && (
                <div className="px-2 py-1.5 text-[13px] text-slate-400">{tr("Shablon yo'q", 'Шаблонов нет')}</div>
              )}
            </div>
          </div>
        )}

        {form.category === 'massage' && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 sm:col-span-2">
            <input type="checkbox" className="size-4 accent-brand-600" checked={form.perUnit} onChange={(e) => set('perUnit', e.target.checked)} />
            {tr('Narx birlik bo\'yicha (narx × birlik × seans)', 'Цена за единицу (цена × единицы × сеансы)')}
          </label>
        )}
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" className="size-4 accent-brand-600" checked={form.active} onChange={(e) => set('active', e.target.checked)} />
          {tr('Faol (yo\'llanma yozishda ko\'rinadi)', 'Активна (видна при назначении)')}
        </label>
      </div>
    </Modal>
  )
}
