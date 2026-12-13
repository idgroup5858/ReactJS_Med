import { FileText, FolderPlus, Info, Plus, ReceiptText, Settings, Stethoscope } from 'lucide-react'
import { ActionButton } from '@/components/ui/ActionButton'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Avatar, EmptyState, PageHeader, SearchInput } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { removeById, updateSettings, upsert } from '@/data/actions'
import { getDb, useDb } from '@/data/db'
import { categoryOrder, findCategory, isBuiltinCategory } from '@/domain/categories'
import { fmtMoney, norm } from '@/domain/format'
import { categoryLabel, roleLabel } from '@/domain/labels'
import type { Service, ServiceCategory, Staff } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { runAction, useBusy } from '@/lib/action'
import { queueRowWrite } from '@/lib/rowQueue'
import { confirmDialog, toast } from '@/lib/swal'
import { CategoriesModal } from './services/CategoriesModal'
import { PriceInput } from './services/PriceInput'
import { ServiceModal } from './services/ServiceModal'
import { useLabNames } from '@/pages/lab/labNames'
import { Switch } from './shared/Switch'

type TabId = 'consult' | ServiceCategory

export default function ServicesPage() {
  const tr = useTr()
  const loc = useLoc()
  const ln = useLabNames()
  const db = useDb()
  const [tab, setTab] = useState<TabId>('lab')
  const [q, setQ] = useState('')
  const [modal, setModal] = useState<{ service?: Service; key: number } | null>(null)
  const [catsOpen, setCatsOpen] = useState(false)
  const [busy, run] = useBusy()

  const doctors = db.staff.filter((s) => s.role === 'doctor')
  const tabs = [
    { id: 'consult' as TabId, label: tr("Vrach ko'rigi", 'Приём врача'), icon: Stethoscope, count: doctors.length },
    ...categoryOrder(db).map((c) => ({ id: c as TabId, label: categoryLabel(tr, c), count: db.services.filter((s) => s.category === c).length })),
  ]
  // tanlangan toifa o'chirilgan bo'lsa — birinchisiga
  const tabValid = tab === 'consult' || isBuiltinCategory(tab) || !!findCategory(db, tab)
  if (!tabValid) setTab('lab')
  const customDef = tab !== 'consult' && !isBuiltinCategory(tab) ? findCategory(db, tab) : undefined

  const groups = useMemo(() => {
    if (tab === 'consult') return []
    const nq = norm(q)
    const list = db.services
      .filter((s) => s.category === tab)
      .filter((s) => !nq || norm(`${s.name.uz} ${s.name.ru} ${s.group?.uz ?? ''} ${s.group?.ru ?? ''}`).includes(nq))
      .sort((a, b) => a.sort - b.sort)
    const map = new Map<string, { label: Service['group']; items: Service[] }>()
    for (const s of list) {
      const key = s.group?.uz ?? ''
      const g = map.get(key) ?? { label: s.group, items: [] }
      g.items.push(s)
      map.set(key, g)
    }
    return [...map.entries()].map(([key, g]) => ({ key, ...g }))
  }, [db.services, tab, q])

  const usage = useMemo(() => {
    const m = new Map<string, number>()
    for (const o of db.orders) m.set(o.serviceId, (m.get(o.serviceId) ?? 0) + 1)
    return m
  }, [db.orders])

  /** Xizmatning bitta maydoni (narx, faollik): navbat bilan, eng so'nggi holatdan — ketma-ket o'zgarishlar yo'qolmaydi. */
  const writeService = (id: string, change: Partial<Service>) =>
    queueRowWrite(`services:${id}`, async () => {
      const cur = getDb().services.find((x) => x.id === id)
      if (!cur) throw new Error(tr("Xizmat topilmadi — o'chirilgan bo'lishi mumkin", 'Услуга не найдена — возможно, удалена'))
      await upsert('services', { ...cur, ...change })
    })

  // jadval ichidagi narx: saqlanguncha PriceInput kiritilgan narxni ko'rsatib turadi
  const setPrice = async (s: Service, price: number | undefined) => {
    if (price === undefined) return
    await runAction(async () => {
      await writeService(s.id, { price })
      toast(`${loc(s.name)}: ${fmtMoney(price)}`)
    })
  }

  const remove = async (s: Service) => {
    const used = usage.get(s.id) ?? 0
    if (used > 0) {
      if (!s.active) {
        toast(tr("Xizmat allaqachon nofaol", 'Услуга уже неактивна'), 'info')
        return
      }
      const ok = await confirmDialog(
        tr("O'chirib bo'lmaydi", 'Удалить нельзя'),
        tr(
          `Bu xizmat ${used} marta yozilgan — tarix saqlanishi kerak. O'rniga nofaol qilinsinmi? (yangi yo'llanmalarda ko'rinmaydi)`,
          `Услуга назначалась ${used} раз — история должна сохраниться. Сделать неактивной? (не будет видна в новых направлениях)`,
        ),
        tr('Nofaol qilish', 'Деактивировать'),
      )
      if (ok) await run(() => writeService(s.id, { active: false }))
      return
    }
    const ok = await confirmDialog(tr("Xizmat o'chirilsinmi?", 'Удалить услугу?'), loc(s.name), tr("O'chirish", 'Удалить'), true)
    if (!ok) return
    await run(async () => {
      await removeById('services', s.id)
      toast(tr("Xizmat o'chirildi", 'Услуга удалена'))
    })
  }

  const setDoctorPrice = async (d: Staff, price: number | undefined) => {
    await runAction(async () => {
      await queueRowWrite(`staff:${d.id}`, async () => {
        const cur = getDb().staff.find((x) => x.id === d.id)
        if (!cur) throw new Error(tr('Xodim topilmadi', 'Сотрудник не найден'))
        const next: Staff = { ...cur }
        if (price === undefined) delete next.consultPrice
        else next.consultPrice = price
        await upsert('staff', next)
      })
      toast(`${d.fullName}: ${fmtMoney(price ?? getDb().settings.defaultConsultPrice)}`)
    })
  }

  const category = tab === 'consult' ? 'lab' : tab

  return (
    <div>
      <PageHeader
        icon={ReceiptText}
        title={tr('Preyskurant', 'Прейскурант')}
        subtitle={tr("Xizmatlar va narxlar. Narxni o'zgartirish uchun ustiga bosing", 'Услуги и цены. Чтобы изменить цену — нажмите на неё')}
        actions={
          tab !== 'consult' && (
            <Button variant="primary" icon={Plus} onClick={() => setModal({ key: Date.now() })}>
              {tr("Xizmat qo'shish", 'Добавить услугу')}
            </Button>
          )
        }
      />

      <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
        <Info size={16} className="mt-0.5 shrink-0" />
        <div>
          {tr(
            "Preyskurant rasmlarida yo'q bo'lgan ayrim xizmatlar (UZI, EKG, fizioterapiya va ba'zi tahlillar) narxi taxminiy kiritilgan — klinika narxlari bilan solishtirib, to'g'rilab chiqing.",
            'Цены некоторых услуг, которых нет на фото прейскуранта (УЗИ, ЭКГ, физиотерапия и часть анализов), внесены ориентировочно — сверьте с ценами клиники и исправьте.',
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs items={tabs} value={tab} onChange={setTab} />
        <Button variant="soft" icon={FolderPlus} onClick={() => setCatsOpen(true)}>
          {tr("Toifa qo'shish", 'Добавить категорию')}
        </Button>
        {tab !== 'consult' && <SearchInput className="w-full sm:ml-auto sm:w-72" value={q} onChange={setQ} placeholder={tr('Xizmat qidirish…', 'Поиск услуги…')} />}
      </div>

      {customDef && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-500">
          <span>
            {tr('Bajaradi', 'Выполняет')}: <b className="font-semibold text-slate-700">{roleLabel(tr, customDef.executor)}</b>
          </span>
          <span>·</span>
          <span>{customDef.course ? tr('seanslar kursi (narx — 1 seans uchun)', 'курс сеансов (цена — за 1 сеанс)') : tr('bir martalik xizmat', 'разовая услуга')}</span>
          {!customDef.active && <Badge tone="gray">{tr('Nofaol toifa', 'Неактивная категория')}</Badge>}
          <button type="button" className="cursor-pointer text-xs font-semibold text-brand-600 hover:text-brand-800" onClick={() => setCatsOpen(true)}>
            {tr("Toifani o'zgartirish", 'Изменить категорию')} →
          </button>
        </div>
      )}

      {tab === 'consult' ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Card className="overflow-hidden xl:col-span-2">
            <CardHeader icon={Stethoscope} title={tr("Vrach ko'rigi narxlari", 'Цены приёма врачей')} subtitle={tr("Bo'sh qoldirilsa — standart narx", 'Если пусто — стандартная цена')} />
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Vrach', 'Врач')}</th>
                    <th>{tr('Kabinet', 'Кабинет')}</th>
                    <th className="text-right">{tr("Ko'rik narxi", 'Цена приёма')}</th>
                    <th>{tr('Holat', 'Статус')}</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={d.fullName} size={32} />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800">{d.fullName}</div>
                            <div className="truncate text-xs text-slate-500">{loc(d.specialty)}</div>
                          </div>
                        </div>
                      </td>
                      <td className="text-slate-600">{d.cabinet ?? '—'}</td>
                      <td>
                        <div className="flex items-center justify-end gap-2">
                          {d.consultPrice === undefined && <span className="text-[11px] text-slate-400">{tr('standart', 'стандарт')}</span>}
                          <PriceInput
                            key={`${d.id}.${d.consultPrice ?? 'd'}.${db.settings.defaultConsultPrice}`}
                            value={d.consultPrice ?? db.settings.defaultConsultPrice}
                            allowEmpty
                            onCommit={(v) => setDoctorPrice(d, v)}
                          />
                        </div>
                      </td>
                      <td>{d.active ? <Badge tone="aqua">{tr('Faol', 'Активен')}</Badge> : <Badge tone="gray">{tr('Nofaol', 'Неактивен')}</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader icon={Settings} title={tr('Qoidalar', 'Правила')} />
            <CardBody className="space-y-4 text-[13px] text-slate-600">
              <div>
                <div className="label">{tr("Standart ko'rik narxi", 'Стандартная цена приёма')}</div>
                <PriceInput
                  key={db.settings.defaultConsultPrice}
                  className="w-44"
                  value={db.settings.defaultConsultPrice}
                  onCommit={async (v) => {
                    if (v === undefined) return
                    await runAction(async () => {
                      await updateSettings({ defaultConsultPrice: v })
                      toast(tr('Standart narx saqlandi', 'Стандартная цена сохранена'))
                    })
                  }}
                />
                <p className="mt-1.5 text-xs text-slate-400">{tr("O'z narxi kiritilmagan vrachlarga qo'llanadi", 'Применяется к врачам без своей цены')}</p>
              </div>
              <div className="rounded-xl bg-sky-soft px-4 py-3">
                <div className="font-semibold text-brand-900">{tr("Qayta ko'rik", 'Повторный приём')}</div>
                <p className="mt-1">
                  {tr(
                    `Shu vrachga oxirgi pullik ko'rikdan keyin 1–${db.settings.freeFollowUpDays}-kun ichida — bepul, ${db.settings.freeFollowUpDays + 1}-kundan boshlab — pullik.`,
                    `К тому же врачу в течение 1–${db.settings.freeFollowUpDays} дней после последнего платного приёма — бесплатно, с ${db.settings.freeFollowUpDays + 1}-го дня — платно.`,
                  )}
                </p>
                <Link to="/admin/settings" className="mt-2 inline-block text-xs font-semibold text-brand-600 hover:text-brand-800">
                  {tr("Sozlamalarda o'zgartirish", 'Изменить в настройках')} →
                </Link>
              </div>
            </CardBody>
          </Card>
        </div>
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={ReceiptText}
            title={q ? tr('Hech narsa topilmadi', 'Ничего не найдено') : tr("Bu toifada xizmat yo'q", 'В этой категории услуг нет')}
            action={
              <Button variant="primary" icon={Plus} onClick={() => setModal({ key: Date.now() })}>
                {tr("Xizmat qo'shish", 'Добавить услугу')}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <Card key={g.key} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-100 bg-sky-soft px-5 py-2.5">
                <div className="h-4 w-1 rounded-full bg-brand-gradient" />
                <div className="flex-1 text-[13px] font-semibold text-brand-900">{g.label ? loc(g.label) : categoryLabel(tr, tab)}</div>
                <span className="text-xs text-slate-500">
                  {g.items.length} {tr('ta', 'шт.')}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-[46%]">{tr('Xizmat', 'Услуга')}</th>
                      <th>{tr('Shablon', 'Шаблон')}</th>
                      <th className="text-right">{tab === 'massage' ? tr('1 birlik', '1 единица') : customDef?.course ? tr('1 seans', '1 сеанс') : tr('Narx', 'Цена')}</th>
                      <th>{tr('Holat', 'Статус')}</th>
                      <th className="text-right">{tr('Amallar', 'Действия')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map((s) => {
                      const labTest = s.labTestId ? db.labTests.find((t) => t.id === s.labTestId) : undefined
                      const used = usage.get(s.id) ?? 0
                      return (
                        <tr key={s.id} className={s.active ? undefined : 'opacity-60'}>
                          <td>
                            <div className="font-medium text-slate-800">{loc(s.name)}</div>
                            <div className="text-xs text-slate-400">
                              {s.name.ru !== loc(s.name) ? s.name.ru : s.name.uz}
                              {used > 0 && ` · ${used} ${tr('marta yozilgan', 'назначений')}`}
                            </div>
                          </td>
                          <td className="text-xs text-slate-500">
                            {labTest ? (
                              <span className="inline-flex items-center gap-1">
                                <FileText size={13} className="text-brand-500" />
                                {ln.name(labTest)}
                              </span>
                            ) : s.protocolIds?.length ? (
                              <span className="inline-flex items-center gap-1">
                                <FileText size={13} className="text-brand-500" />
                                {s.protocolIds.length} {tr('protokol', 'протокол(ов)')}
                              </span>
                            ) : s.perUnit ? (
                              tr('birlik × seans', 'единицы × сеансы')
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>
                            <div className="flex justify-end">
                              <PriceInput key={`${s.id}.${s.price}`} value={s.price} onCommit={(v) => setPrice(s, v)} />
                            </div>
                          </td>
                          <td>
                            <Switch
                              checked={s.active}
                              onChange={(v) => void runAction(() => writeService(s.id, { active: v }))}
                              label={s.active ? tr('Faol', 'Активна') : tr('Nofaol', 'Неактивна')}
                            />
                          </td>
                          <td>
                            <div className="flex justify-end gap-1">
                              <ActionButton kind="edit" onClick={() => setModal({ service: s, key: Date.now() })} />
                              <ActionButton kind="delete" disabled={busy} onClick={() => void remove(s)} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modal && <ServiceModal key={modal.key} open onClose={() => setModal(null)} service={modal.service} category={category} />}
      {catsOpen && <CategoriesModal onClose={() => setCatsOpen(false)} onSaved={(id) => setTab(id)} />}
    </div>
  )
}
