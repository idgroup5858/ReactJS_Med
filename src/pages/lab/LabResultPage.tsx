import { ArrowLeft, CheckCircle2, ChevronRight, FlaskConical, Printer, Save, TestTube, Wand2 } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMe } from '@/app/session'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { OrderStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, InfoRow, PageHeader } from '@/components/ui/misc'
import { saveLabResult } from '@/data/actions'
import { useDb } from '@/data/db'
import { ageYears, dateOf } from '@/domain/dates'
import { fmtDateTime, staffName } from '@/domain/format'
import { flagValue, type LabFlag } from '@/domain/labNorms'
import type { LabParam, LabTest, Order, Patient } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { useLabNames } from './labNames'
import { groupParams, isLabCategory, labNormalValue, labPrintPath, labSheetOrders, orderLabTest, queueSort } from './labUtil'
import { FlagMark } from './LabResultsView'
import { StockWarning } from '@/pages/stock/StockWarning'

export default function LabResultPage() {
  const { id } = useParams()
  const tr = useTr()
  const db = useDb()
  const order = db.orders.find((o) => o.id === id)
  const patient = order && db.patients.find((p) => p.id === order.patientId)
  const test = order && orderLabTest(db, order)

  if (!order || !patient || !isLabCategory(order.category))
    return (
      <Card>
        <EmptyState icon={FlaskConical} title={tr('Yo‘llanma topilmadi', 'Направление не найдено')} action={<BackButton />} />
      </Card>
    )
  return <LabResultForm key={order.id} order={order} patient={patient} test={test} />
}

function BackButton() {
  const tr = useTr()
  const navigate = useNavigate()
  return (
    <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => navigate('/lab')}>
      {tr('Navbatga', 'К очереди')}
    </Button>
  )
}

function LabResultForm({ order, patient, test }: { order: Order; patient: Patient; test: LabTest | undefined }) {
  const tr = useTr()
  const loc = useLoc()
  const ln = useLabNames()
  const db = useDb()
  const me = useMe()
  const navigate = useNavigate()
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...order.lab?.values }))
  const [comment, setComment] = useState(order.lab?.comment ?? '')
  const [dirty, setDirty] = useState(false)
  const inputs = useRef<(HTMLInputElement | HTMLSelectElement | null)[]>([])
  const [saving, runSave] = useBusy()
  const [finishing, runFinish] = useBusy()
  // tahrirlar soni: saqlash javobini kutayotganda kiritilgan o'zgarishlar "saqlanmagan" bo'lib qolsin
  const edits = useRef(0)

  const age = ageYears(patient.birthDate, dateOf(order.doneAt ?? order.createdAt))
  const params = test?.params ?? []
  const flags = new Map<string, LabFlag | undefined>(params.map((p) => [p.id, flagValue(p, values[p.id], patient.sex, age)]))
  const filled = params.filter((p) => values[p.id]?.trim()).length
  const abnormal = [...flags.values()].filter((f) => f && f !== 'normal').length
  const by = db.staff.find((s) => s.id === order.orderedBy)
  const others = db.orders
    .filter((o) => o.patientId === order.patientId && o.id !== order.id && isLabCategory(o.category) && (o.status === 'queued' || o.status === 'in_progress'))
    .sort(queueSort)

  const touch = () => {
    edits.current += 1
    setDirty(true)
  }

  const set = (pid: string, v: string) => {
    setValues((prev) => ({ ...prev, [pid]: v }))
    touch()
  }

  // me'yoriy qiymati bor ko'rsatkichlar (UZI'dagi "Me'yor bilan to'ldirish" kabi)
  const normals = params.flatMap((p) => {
    const v = labNormalValue(p, patient.sex, age)
    return v ? [{ id: p.id, v }] : []
  })

  /** Me'yoriy qiymati bor barcha bo'sh ko'rsatkichlarni to'ldiradi; laborant faqat farq qilganini o'zgartiradi. */
  const fillNormal = () => {
    setValues((prev) => {
      const next = { ...prev }
      for (const { id, v } of normals) if (!next[id]?.trim()) next[id] = v
      return next
    })
    touch()
  }

  const payload = () => {
    const clean: Record<string, string> = {}
    for (const [k, v] of Object.entries(values)) if (v.trim()) clean[k] = v.trim()
    return { values: clean, comment: comment.trim() || undefined }
  }

  /** Serverga yuborish; xato bo'lsa — `ApiError` (useBusy oynada ko'rsatadi), `dirty` o'zgarmaydi. */
  const save = async (done: boolean) => {
    const at = edits.current
    await saveLabResult(order.id, payload(), me.id, done)
    if (edits.current === at) setDirty(false)
  }

  const saveDraft = () =>
    runSave(async () => {
      await save(false)
      toast(tr('Qoralama saqlandi', 'Черновик сохранён'))
    })

  const finish = async () => {
    if (filled === 0) {
      toast(tr('Hech bir ko‘rsatkich kiritilmagan', 'Не введено ни одного показателя'), 'warning')
      return
    }
    if (filled < params.length) {
      const ok = await confirmDialog(
        tr(`${params.length - filled} ta ko'rsatkich bo'sh`, `${params.length - filled} показ. не заполнено`),
        tr("Bo'sh ko'rsatkichlar blankada chiqmaydi. Natijani tayyor deb belgilaysizmi?", 'Пустые показатели не попадут в бланк. Отметить результат готовым?'),
        tr('Ha, tayyor', 'Да, готово'),
      )
      if (!ok) return
    }
    await runFinish(async () => {
      await save(true)
      toast(tr('Natija tayyor', 'Результат готов'))
    })
  }

  const focusNext = (i: number) => {
    const next = inputs.current.slice(i + 1).find((el) => el)
    next?.focus()
    if (next instanceof HTMLInputElement) next.select()
  }

  const indexOf = new Map(params.map((p, i) => [p.id, i]))

  return (
    <div className="space-y-5">
      <PageHeader
        icon={TestTube}
        title={loc(order.title)}
        subtitle={`№${order.no}${test ? ` · ${ln.name(test)} · ${ln.sample(test.sample)}` : ''}`}
        actions={
          <>
            {normals.length > 0 && (
              <Button variant="soft" icon={Wand2} onClick={fillNormal}>
                {tr("Me'yor bilan to'ldirish", 'Заполнить нормой')}
              </Button>
            )}
            {order.status === 'done' && (
              <Button variant="primary" icon={Printer} onClick={() => window.open(labPrintPath(labSheetOrders(db, order)), '_blank')}>
                {tr('Chop etish', 'Печать')}
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Card>
            <CardBody className="py-4">
              <PatientHeader patient={patient} link={me.role !== 'lab'} compact />
            </CardBody>
          </Card>

          <StockWarning order={order} />

          <Card className="overflow-hidden">
            <CardHeader
              band
              icon={FlaskConical}
              title={test?.name ?? loc(order.title)}
              subtitle={tr(`${filled} / ${params.length} kiritildi`, `заполнено ${filled} из ${params.length}`)}
              actions={
                abnormal > 0 ? (
                  <Badge tone="red">{tr(`Me'yordan chetda: ${abnormal}`, `Вне нормы: ${abnormal}`)}</Badge>
                ) : filled > 0 ? (
                  <Badge tone="aqua">{tr("Hammasi me'yorda", 'Всё в норме')}</Badge>
                ) : undefined
              }
            />
            {!test ? (
              <EmptyState
                icon={FlaskConical}
                title={tr('Natija shabloni topilmadi', 'Шаблон результата не найден')}
                text={tr("Admin panelda xizmatni laboratoriya shabloniga bog'lang", 'Привяжите услугу к шаблону в админ-панели')}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tr("Ko'rsatkich", 'Показатель')}</th>
                      <th className="w-44">{tr('Natija', 'Результат')}</th>
                      <th>{tr('Birlik', 'Ед. изм.')}</th>
                      <th>{tr("Me'yor", 'Норма')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupParams(params).map((g, gi) => (
                      <SectionRows key={gi} section={g.section}>
                        {g.params.map((p) => {
                          const i = indexOf.get(p.id) ?? 0
                          return (
                            <ParamRow
                              key={p.id}
                              param={p}
                              value={values[p.id] ?? ''}
                              flag={flags.get(p.id)}
                              onChange={(v) => set(p.id, v)}
                              inputRef={(el) => {
                                inputs.current[i] = el
                              }}
                              onEnter={() => focusNext(i)}
                            />
                          )
                        })}
                      </SectionRows>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t border-slate-100 p-4">
              <label className="label">{tr('Izoh (blankada chiqadi)', 'Примечание (выводится в бланке)')}</label>
              <textarea
                className="input min-h-16"
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value)
                  touch()
                }}
                placeholder={tr('Masalan: namuna gemolizlangan', 'Например: образец гемолизирован')}
              />
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title={tr("Yo'llanma", 'Направление')} />
            <CardBody className="py-3">
              <InfoRow label={tr('Holat', 'Статус')}>
                <OrderStatusBadge status={order.status} />
              </InfoRow>
              <InfoRow label={tr("Yo'llagan", 'Направил')}>{by?.role === 'doctor' ? staffName(by) : tr('Qabulxona', 'Регистратура')}</InfoRow>
              <InfoRow label={tr('Berilgan', 'Создано')}>{fmtDateTime(order.createdAt)}</InfoRow>
              {order.startedAt && <InfoRow label={tr('Namuna olindi', 'Образец взят')}>{fmtDateTime(order.startedAt)}</InfoRow>}
              {order.doneAt && <InfoRow label={tr('Tayyor', 'Готово')}>{fmtDateTime(order.doneAt)}</InfoRow>}
              {order.executorId && <InfoRow label={tr('Laborant', 'Лаборант')}>{staffName(db.staff.find((s) => s.id === order.executorId))}</InfoRow>}
              <InfoRow label={tr("To'lov", 'Оплата')}>{order.billing === 'stay' ? tr('Statsionar hisobiga', 'За счёт стационара') : tr("To'langan", 'Оплачено')}</InfoRow>
              {order.note && <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{order.note}</div>}
            </CardBody>
          </Card>

          {others.length > 0 && (
            <Card>
              <CardHeader title={tr('Shu bemorning navbatdagi tahlillari', 'Другие анализы пациента')} subtitle={tr(`${others.length} ta`, `${others.length} шт.`)} />
              <ul className="divide-y divide-slate-100">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link to={`/lab/${o.id}`} className="flex items-center gap-2 px-5 py-2.5 text-sm hover:bg-brand-50/60">
                      <span className="flex-1 font-medium text-slate-700">{loc(o.title)}</span>
                      <OrderStatusBadge status={o.status} />
                      <ChevronRight size={15} className="text-slate-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="bg-sky-soft/50">
            <CardBody className="space-y-1.5 py-4 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <FlagMark flag="high" /> {tr("me'yordan yuqori", 'выше нормы')}
              </div>
              <div className="flex items-center gap-2">
                <FlagMark flag="low" /> {tr("me'yordan past", 'ниже нормы')}
              </div>
              <div className="flex items-center gap-2">
                <FlagMark flag="abnormal" /> {tr("me'yoriy javobdan farq qiladi", 'отличается от нормы')}
              </div>
              <div className="pt-1 text-slate-500">{tr("Enter — keyingi ko'rsatkichga o'tish", 'Enter — к следующему показателю')}</div>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="sticky bottom-3 z-20 rounded-2xl border border-slate-200/80 bg-white shadow-pop">
        <div className="flex flex-wrap items-center gap-3 px-5 py-3">
          <div className="flex-1 text-sm text-slate-500">
            {dirty ? tr('Saqlanmagan o‘zgarishlar bor', 'Есть несохранённые изменения') : order.status === 'done' ? tr('Natija tayyor', 'Результат готов') : tr('Natijani kiriting', 'Введите результат')}
          </div>
          <Button variant="secondary" icon={Save} onClick={saveDraft} loading={saving} disabled={!test || !dirty || finishing}>
            {order.status === 'done' ? tr('Saqlash', 'Сохранить') : tr('Qoralama', 'Черновик')}
          </Button>
          {order.status !== 'done' ? (
            <Button variant="primary" icon={CheckCircle2} onClick={finish} loading={finishing} disabled={!test || saving}>
              {tr('Tayyor', 'Готово')}
            </Button>
          ) : (
            <Button variant="primary" icon={ChevronRight} onClick={() => navigate(others[0] ? `/lab/${others[0].id}` : '/lab')}>
              {others[0] ? tr('Keyingi tahlil', 'Следующий анализ') : tr('Navbatga', 'К очереди')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function SectionRows({ section, children }: { section?: string; children: ReactNode }) {
  const ln = useLabNames()
  return (
    <>
      {section && (
        <tr>
          <td colSpan={4} className="bg-brand-50/60 py-1.5 text-[11.5px] font-bold tracking-wide text-brand-700 uppercase">
            {ln.section(section)}
          </td>
        </tr>
      )}
      {children}
    </>
  )
}

function ParamRow({
  param: p,
  value,
  flag,
  onChange,
  inputRef,
  onEnter,
}: {
  param: LabParam
  value: string
  flag: LabFlag | undefined
  onChange: (v: string) => void
  inputRef: (el: HTMLInputElement | HTMLSelectElement | null) => void
  onEnter: () => void
}) {
  const ln = useLabNames()
  const bad = flag === 'high' || flag === 'low' || flag === 'abnormal'
  const fieldCls = cx('input input-sm', bad && 'border-rose-300 bg-rose-50/60 font-semibold text-rose-700')
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onEnter()
    }
  }
  return (
    <tr>
      <td>
        <div className="font-medium text-slate-800" title={ln.lang === 'ru' ? undefined : p.name}>
          {ln.name(p)}
        </div>
        {p.abbr && <div className="text-[11px] font-semibold text-slate-400">{p.abbr}</div>}
      </td>
      <td>
        <div className="flex items-center gap-1.5">
          {p.kind === 'select' ? (
            <select ref={inputRef} className={fieldCls} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown}>
              <option value="">—</option>
              {(p.options ?? []).map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
              {value && !p.options?.includes(value) && <option value={value}>{value}</option>}
            </select>
          ) : (
            <input
              ref={inputRef}
              className={cx(fieldCls, p.kind === 'number' && 'text-right tabular-nums')}
              inputMode={p.kind === 'number' ? 'decimal' : undefined}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={p.kind === 'number' ? '0,0' : ''}
            />
          )}
          <span className="w-5 shrink-0">{bad && <FlagMark flag={flag} />}</span>
        </div>
      </td>
      <td className="text-xs whitespace-nowrap text-slate-500">{p.unit}</td>
      <td className="text-xs leading-snug whitespace-pre-line text-slate-500">{p.normText}</td>
    </tr>
  )
}
