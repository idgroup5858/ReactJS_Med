import { Check, FolderCog, Plus } from 'lucide-react'
import { useState } from 'react'
import { ActionButton } from '@/components/ui/ActionButton'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/Modal'
import { removeCategory, saveCategory } from '@/data/actions'
import { getDb, uid, useDb } from '@/data/db'
import { BUILTIN_CATEGORIES, CATEGORY_EXECUTOR_ROLES, customCategories } from '@/domain/categories'
import { categoryLabel, roleLabel } from '@/domain/labels'
import type { Role, ServiceCategoryDef } from '@/domain/types'
import { useLoc, useTr, type Tr } from '@/i18n'
import { runAction, useBusy } from '@/lib/action'
import { queueRowWrite } from '@/lib/rowQueue'
import { confirmDialog, toast } from '@/lib/swal'
import { Switch } from '../shared/Switch'

interface Draft {
  id?: string
  uz: string
  ru: string
  executor: Role
  course: boolean
}

const EMPTY: Draft = { uz: '', ru: '', executor: 'nurse', course: false }
const key = (t: string) => t.trim().toLowerCase()

/**
 * Toifani saqlash navbat bilan: [build] yozuvni yuborish paytidagi eng so'nggi holatidan quradi (`undefined` — yozuv
 * yo'q bo'lib qolgan, hech narsa yuborilmaydi). Ketma-ket bosishlarda oldingi o'zgarish ustidan eski nusxa yozilmaydi.
 */
async function writeCategory(id: string, build: (cur: ServiceCategoryDef | undefined) => ServiceCategoryDef | undefined): Promise<boolean> {
  let sent = false
  await queueRowWrite(`categories:${id}`, async () => {
    const next = build(getDb().categories.find((c) => c.id === id))
    if (!next) return
    await saveCategory(next)
    sent = true
  })
  return sent
}
const trUz: Tr = (uz) => uz
const trRu: Tr = (_uz, ru) => ru

/**
 * Xizmat toifalari: yangi toifa qo'shish ("Hamshira xizmatlari" kabi), nomini tuzatish, nofaol qilish, o'chirish.
 * O'rnatilgan toifalar (laboratoriya, UZI...) o'zgarmaydi — ularning o'z sahifalari bor.
 */
export function CategoriesModal({ onClose, onSaved }: { onClose: () => void; onSaved?: (id: string) => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()

  const list = customCategories(db)
  const services = (id: string) => db.services.filter((s) => s.category === id).length
  const orders = (id: string) => db.orders.filter((o) => o.category === id).length

  const uz = draft.uz.trim()
  const ru = draft.ru.trim()
  const builtinDup = BUILTIN_CATEGORIES.find((c) => (uz && key(categoryLabel(trUz, c)) === key(uz)) || (ru && key(categoryLabel(trRu, c)) === key(ru)))
  const dup = list.find((c) => c.id !== draft.id && ((uz && key(c.name.uz) === key(uz)) || (ru && key(c.name.ru) === key(ru))))
  const error =
    !uz && !ru
      ? tr('Nomini kiriting', 'Введите название')
      : builtinDup
        ? tr(`Bunday toifa bor: ${categoryLabel(tr, builtinDup)}`, `Такая категория уже есть: ${categoryLabel(tr, builtinDup)}`)
        : dup
          ? tr(`Ro'yxatda bor: ${loc(dup.name)}`, `Уже есть: ${loc(dup.name)}`)
          : undefined

  const reset = () => {
    setDraft(EMPTY)
    setTried(false)
  }

  const submit = async () => {
    setTried(true)
    if (error) return
    const prev = draft.id ? list.find((c) => c.id === draft.id) : undefined
    const editing = !!draft.id
    // tahrirlanayotgan toifani shu orada boshqa admin o'chirgan — qayta yaratilmaydi
    const gone = () => {
      toast(tr("Bu toifa o'chirilgan — o'zgarish saqlanmadi", 'Эта категория удалена — изменения не сохранены'), 'warning')
      reset()
    }
    if (editing && !prev) return gone()
    const item: ServiceCategoryDef = {
      id: draft.id ?? uid('cat'),
      name: { uz: uz || ru, ru: ru || uz },
      executor: draft.executor,
      course: draft.course,
      active: prev?.active ?? true,
      sort: prev?.sort ?? Math.max(0, ...list.map((c) => c.sort)) + 1,
    }
    await run(async () => {
      // faollik va tartib — yuborish paytidagi holatdan (shu orada faol/nofaol tugmasi bosilgan bo'lishi mumkin)
      const sent = await writeCategory(item.id, (cur) => (editing && !cur ? undefined : { ...item, active: cur?.active ?? item.active, sort: cur?.sort ?? item.sort }))
      if (!sent) return gone()
      toast(prev ? tr('Toifa saqlandi', 'Категория сохранена') : tr("Toifa qo'shildi — endi unga xizmat qo'shing", 'Категория добавлена — теперь добавьте в неё услуги'))
      if (!prev) onSaved?.(item.id)
      reset()
    })
  }

  // xizmati / yo'llanmasi bor toifani server ham o'chirmaydi — xato oynada uning matni chiqadi
  const remove = async (c: ServiceCategoryDef) => {
    const ok = await confirmDialog(tr(`"${loc(c.name)}" o'chirilsinmi?`, `Удалить «${loc(c.name)}»?`), undefined, tr("O'chirish", 'Удалить'), true)
    if (!ok) return
    await run(async () => {
      await removeCategory(c.id)
      if (draft.id === c.id) reset()
      toast(tr("Toifa o'chirildi", 'Категория удалена'), 'info')
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={FolderCog}
      title={tr('Xizmat toifalari', 'Категории услуг')}
      subtitle={tr(
        "Yangi toifa Preyskurantda alohida bo'lim bo'lib chiqadi. Yo'llanmalari tanlangan xodimlarning «Xizmatlar navbati» sahifasiga tushadi.",
        'Новая категория появится отдельным разделом в прейскуранте. Направления попадут на страницу «Очередь услуг» выбранных сотрудников.',
      )}
      footer={
        <Button variant="soft" onClick={onClose}>
          {tr('Yopish', 'Закрыть')}
        </Button>
      }
    >
      {/* qo'shish / tahrirlash */}
      <div className={cx('mb-5 rounded-xl border p-3', draft.id ? 'border-amber-200 bg-amber-50/50' : 'border-brand-100 bg-brand-50/50')}>
        <div className="mb-2 text-[13px] font-semibold text-brand-900">{draft.id ? tr('Tahrirlash', 'Редактирование') : tr('Yangi toifa', 'Новая категория')}</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input" value={draft.uz} onChange={(e) => setDraft({ ...draft, uz: e.target.value })} placeholder={tr("O'zbekcha: Hamshira xizmatlari", 'По-узбекски: Hamshira xizmatlari')} />
          <input
            className="input"
            value={draft.ru}
            onChange={(e) => setDraft({ ...draft, ru: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
            placeholder={tr('Ruscha: Услуги медсестры', 'По-русски: Услуги медсестры')}
          />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-slate-500">{tr('Kim bajaradi:', 'Кто выполняет:')}</span>
          {CATEGORY_EXECUTOR_ROLES.map((r) => {
            const on = draft.executor === r
            return (
              <button
                key={r}
                type="button"
                onClick={() => setDraft({ ...draft, executor: r })}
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
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-slate-700">
            <input type="checkbox" className="size-4 accent-brand-600" checked={draft.course} onChange={(e) => setDraft({ ...draft, course: e.target.checked })} />
            {tr("Seanslar kursi (vrach seans sonini tanlaydi, narx — 1 seans uchun)", 'Курс сеансов (врач выбирает число сеансов, цена — за 1 сеанс)')}
          </label>
          <div className="flex-1" />
          {draft.id && (
            <Button size="sm" variant="ghost" onClick={reset}>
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
      <div className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">{tr("Qo'shilgan toifalar", 'Добавленные категории')}</div>
      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-[13px] text-slate-400">{tr("Hali toifa qo'shilmagan", 'Категорий пока нет')}</div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {list.map((c) => {
            const nSvc = services(c.id)
            const nOrd = orders(c.id)
            const locked = nSvc > 0 || nOrd > 0
            return (
              <li key={c.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2', draft.id === c.id && 'bg-amber-50/60', !c.active && 'opacity-60')}>
                <div className="min-w-0 flex-1 basis-48">
                  <div className="font-medium text-slate-800">{loc(c.name)}</div>
                  <div className="text-xs text-slate-400">
                    {loc(c.name) === c.name.uz ? c.name.ru : c.name.uz} · {roleLabel(tr, c.executor)} · {c.course ? tr('seanslar kursi', 'курс сеансов') : tr('bir martalik', 'разовая')}
                  </div>
                </div>
                <span className={cx('text-xs tabular-nums', nSvc ? 'font-semibold text-brand-700' : 'text-slate-400')}>
                  {nSvc} {tr('xizmat', 'усл.')}
                </span>
                <Switch
                  checked={c.active}
                  onChange={(v) => void runAction(() => writeCategory(c.id, (cur) => (cur ? { ...cur, active: v } : undefined)))}
                  title={c.active ? tr("Faol — yo'llanma yozishda ko'rinadi", 'Активна — видна при назначении') : tr("Nofaol — yangi yo'llanmada ko'rinmaydi", 'Неактивна — не видна в новых направлениях')}
                />
                <div className="flex items-center">
                  <ActionButton kind="edit" onClick={() => (setDraft({ id: c.id, uz: c.name.uz, ru: c.name.ru, executor: c.executor, course: c.course }), setTried(false))} />
                  <ActionButton
                    kind="delete"
                    disabled={locked || busy}
                    label={
                      nOrd > 0
                        ? tr("Yo'llanmalar yozilgan — o'chirib bo'lmaydi, nofaol qiling", 'Есть направления — удалить нельзя, деактивируйте')
                        : nSvc > 0
                          ? tr("Toifada xizmatlar bor — avval ularni o'chiring", 'В категории есть услуги — сначала удалите их')
                          : undefined
                    }
                    onClick={() => void remove(c)}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <p className="mt-3 text-xs text-slate-400">
        {tr("O'rnatilgan toifalar o'zgarmaydi", 'Встроенные категории не меняются')}: {BUILTIN_CATEGORIES.map((c) => categoryLabel(tr, c)).join(', ')}
      </p>
    </Modal>
  )
}
