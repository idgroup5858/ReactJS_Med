import { Activity, ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, ChevronRight, ClipboardCheck, FileText, Printer, Save, ScanLine, Sparkles, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { useMe } from '@/app/session'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { OrderStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, InfoRow, PageHeader, SectionTitle } from '@/components/ui/misc'
import { saveProtocolResult } from '@/data/actions'
import { useDb } from '@/data/db'
import { fmtDateTime, staffName } from '@/domain/format'
import type { Order, Patient, ProtocolField, ProtocolTemplate } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { isProtocolCategory, orderTemplates, protocolFieldFlag, queueSort } from '@/pages/lab/labUtil'
import { StockWarning } from '@/pages/stock/StockWarning'

export default function ProtocolPage() {
  const { id } = useParams()
  const tr = useTr()
  const navigate = useNavigate()
  const db = useDb()
  const order = db.orders.find((o) => o.id === id)
  const patient = order && db.patients.find((p) => p.id === order.patientId)
  if (!order || !patient || !isProtocolCategory(order.category))
    return (
      <Card>
        <EmptyState
          icon={ScanLine}
          title={tr('Yo‘llanma topilmadi', 'Направление не найдено')}
          action={
            <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => navigate('/diagnostics')}>
              {tr('Navbatga', 'К очереди')}
            </Button>
          }
        />
      </Card>
    )
  return <ProtocolForm key={order.id} order={order} patient={patient} templates={orderTemplates(db, order)} />
}

const fieldKey = (t: ProtocolTemplate, f: ProtocolField) => `${t.id}.${f.id}`

function ProtocolForm({ order, patient, templates }: { order: Order; patient: Patient; templates: ProtocolTemplate[] }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const navigate = useNavigate()
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...order.protocol?.values }))
  const [conclusion, setConclusion] = useState(order.protocol?.conclusion ?? '')
  const [recommendation, setRecommendation] = useState(order.protocol?.recommendation ?? '')
  const [dirty, setDirtyState] = useState(false)
  // `useBlocker` saqlashdan keyingi o'tishda eski qiymatni ko'rmasin
  const dirtyRef = useRef(false)
  const setDirty = (v: boolean) => {
    dirtyRef.current = v
    setDirtyState(v)
  }
  const [saving, runSave] = useBusy()
  const [finishing, runFinish] = useBusy()
  // tahrirlar soni: saqlash javobini kutayotganda kiritilgan o'zgarishlar "saqlanmagan" bo'lib qolsin
  const edits = useRef(0)

  // saqlanmagan yozuvlar jimgina yo'qolmasin: boshqa sahifaga o'tishda va tab yopilganda so'raladi
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirmDialog(
      tr("Saqlanmagan o'zgarishlar bor", 'Есть несохранённые изменения'),
      tr("Chiqsangiz, yozganlaringiz yo'qoladi.", 'Если выйти, введённые данные пропадут.'),
      tr('Saqlamasdan chiqish', 'Выйти без сохранения'),
      true,
    ).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const isEkg = order.category === 'ekg'
  const by = db.staff.find((s) => s.id === order.orderedBy)
  const allFields = templates.flatMap((t) => t.sections.flatMap((s) => s.fields.map((f) => ({ t, f }))))
  const filled = allFields.filter(({ t, f }) => values[fieldKey(t, f)]?.trim()).length
  const outOfNorm = allFields.filter(({ t, f }) => protocolFieldFlag(f, values[fieldKey(t, f)])).length
  const others = db.orders
    .filter((o) => o.patientId === order.patientId && o.id !== order.id && isProtocolCategory(o.category) && (o.status === 'queued' || o.status === 'in_progress'))
    .sort(queueSort)

  const touch = () => {
    edits.current += 1
    setDirty(true)
  }

  const set = (k: string, v: string) => {
    setValues((prev) => ({ ...prev, [k]: v }))
    touch()
  }

  /** Me'yoriy qiymati bor barcha bo'sh maydonlarni (o'lchamlar ham) to'ldiradi; vrach faqat farq qilganini o'zgartiradi. */
  const fillNormal = (list: ProtocolTemplate[]) => {
    setValues((prev) => {
      const next = { ...prev }
      for (const t of list)
        for (const s of t.sections)
          for (const f of s.fields) if (f.normal && !next[fieldKey(t, f)]?.trim()) next[fieldKey(t, f)] = f.normal
      return next
    })
    touch()
  }

  const fillAll = () => {
    fillNormal(templates)
    if (!conclusion.trim()) setConclusion(templates.map((t) => t.normalConclusion).join(' '))
  }

  const appendConclusion = (text: string) => {
    setConclusion((c) => (c.includes(text) ? c : c.trim() ? `${c.trim()} ${text}` : text))
    touch()
  }

  const payload = () => {
    const clean: Record<string, string> = {}
    for (const [k, v] of Object.entries(values)) if (v.trim()) clean[k] = v.trim()
    return { values: clean, conclusion: conclusion.trim(), recommendation: recommendation.trim() || undefined }
  }

  /** Serverga yuborish; xato bo'lsa — `ApiError` (useBusy oynada ko'rsatadi), `dirty` o'zgarmaydi. */
  const save = async (done: boolean) => {
    const at = edits.current
    await saveProtocolResult(order.id, payload(), me.id, done)
    if (edits.current === at) setDirty(false)
  }

  const saveDraft = () =>
    runSave(async () => {
      await save(false)
      toast(tr('Qoralama saqlandi', 'Черновик сохранён'))
    })

  const finish = async () => {
    if (!conclusion.trim()) {
      toast(tr('Xulosa yozilmagan', 'Не заполнено заключение'), 'warning')
      return
    }
    const empty = templates.filter((t) => !t.sections.some((s) => s.fields.some((f) => values[fieldKey(t, f)]?.trim())))
    if (templates.length > 1 && empty.length) {
      const names = empty.map((t) => t.name).join(', ')
      const ok = await confirmDialog(
        tr("To'ldirilmagan bo'limlar bor", 'Есть незаполненные разделы'),
        tr(`${names} — natija kiritilmagan, qog'ozga chiqmaydi. Davom etasizmi?`, `${names} — результат не введён и не будет напечатан. Продолжить?`),
        tr('Ha, tayyor', 'Да, готово'),
      )
      if (!ok) return
    }
    const sizes = allFields.filter(({ f }) => f.kind === 'number')
    const emptySizes = sizes.filter(({ t, f }) => !values[fieldKey(t, f)]?.trim()).length
    if (sizes.length && emptySizes === sizes.length) {
      const ok = await confirmDialog(
        tr("O'lchamlar kiritilmagan", 'Не введены размеры'),
        tr('Protokol faqat tavsif va xulosa bilan saqlanadi. Davom etasizmi?', 'Протокол будет сохранён только с описанием и заключением. Продолжить?'),
        tr('Ha, tayyor', 'Да, готово'),
      )
      if (!ok) return
    }
    await runFinish(async () => {
      await save(true)
      toast(tr('Protokol tayyor', 'Протокол готов'))
    })
  }

  /** Tayyor bayonnomaga kiritilgan o'zgarishlar avval saqlanadi, keyin chop etiladi / keyingisiga o'tiladi. */
  const saveThen = (next: () => void) =>
    runSave(async () => {
      if (dirtyRef.current) {
        await save(false)
        toast(tr('Saqlandi', 'Сохранено'))
      }
      next()
    })

  return (
    <div className="space-y-5">
      <PageHeader
        icon={isEkg ? Activity : ScanLine}
        title={loc(order.title)}
        subtitle={`№${order.no} · ${templates.map((t) => t.name).join(', ') || '—'}`}
        actions={
          <>
            {templates.length > 0 && (
              <Button variant="soft" icon={Wand2} onClick={fillAll}>
                {tr("Me'yor bilan to'ldirish", 'Заполнить нормой')}
              </Button>
            )}
            {order.status === 'done' && (
              <Button variant="primary" icon={Printer} loading={saving} onClick={() => saveThen(() => window.open(`/print/protocol/${order.id}`, '_blank'))}>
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
              <PatientHeader patient={patient} link={me.role !== 'diagnostics'} compact />
            </CardBody>
          </Card>

          <StockWarning order={order} />

          {!templates.length && (
            <Card>
              <EmptyState
                icon={FileText}
                title={tr('Protokol shabloni biriktirilmagan', 'Шаблон протокола не привязан')}
                text={tr('Faqat xulosa yozishingiz mumkin', 'Можно заполнить только заключение')}
              />
            </Card>
          )}

          {templates.map((t) => (
            <Card key={t.id} className="overflow-hidden">
              <CardHeader
                band
                icon={t.kind === 'ekg' ? Activity : ScanLine}
                title={t.name}
                subtitle={tr(
                  `${t.sections.reduce((n, s) => n + s.fields.filter((f) => values[fieldKey(t, f)]?.trim()).length, 0)} / ${t.sections.reduce((n, s) => n + s.fields.length, 0)} to'ldirildi`,
                  `заполнено ${t.sections.reduce((n, s) => n + s.fields.filter((f) => values[fieldKey(t, f)]?.trim()).length, 0)} из ${t.sections.reduce((n, s) => n + s.fields.length, 0)}`,
                )}
                actions={
                  <Button size="sm" variant="ghost" icon={Sparkles} onClick={() => fillNormal([t])}>
                    {tr("Me'yor", 'Норма')}
                  </Button>
                }
              />
              <CardBody className="space-y-5">
                {t.sections.map((s, si) => (
                  <div key={si}>
                    {(t.sections.length > 1 || s.title !== t.name) && <SectionTitle>{s.title}</SectionTitle>}
                    <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                      {s.fields.map((f) => (
                        <FieldInput key={f.id} field={f} value={values[fieldKey(t, f)] ?? ''} onChange={(v) => set(fieldKey(t, f), v)} />
                      ))}
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>
          ))}

          <Card className="overflow-hidden">
            <CardHeader band icon={ClipboardCheck} title={tr('Xulosa va tavsiyalar', 'Заключение и рекомендации')} />
            <CardBody className="space-y-4">
              <div>
                <label className="label">
                  {tr('Xulosa', 'Заключение')} <span className="text-rose-500">*</span>
                </label>
                <textarea
                  className="input min-h-24"
                  value={conclusion}
                  onChange={(e) => {
                    setConclusion(e.target.value)
                    touch()
                  }}
                  placeholder={tr('Masalan: Эхопризнаков патологии не выявлено.', 'Например: Эхопризнаков патологии не выявлено.')}
                />
                {templates.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {templates.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => appendConclusion(t.normalConclusion)}
                        className="cursor-pointer rounded-full bg-brand-50 px-2.5 py-1 text-[11.5px] font-medium text-brand-700 ring-1 ring-brand-200/70 hover:bg-brand-100"
                      >
                        + {tr("me'yor", 'норма')}: {t.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="label">{tr('Tavsiyalar', 'Рекомендации')}</label>
                <textarea
                  className="input min-h-16"
                  value={recommendation}
                  onChange={(e) => {
                    setRecommendation(e.target.value)
                    touch()
                  }}
                  placeholder={tr('Masalan: Консультация терапевта', 'Например: Консультация терапевта')}
                />
              </div>
            </CardBody>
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
              {order.doneAt && <InfoRow label={tr('Tayyor', 'Готово')}>{fmtDateTime(order.doneAt)}</InfoRow>}
              {order.executorId && <InfoRow label={tr('Vrach', 'Врач')}>{staffName(db.staff.find((s) => s.id === order.executorId))}</InfoRow>}
              <InfoRow label={tr("To'ldirildi", 'Заполнено')}>
                {filled} / {allFields.length}
              </InfoRow>
              {outOfNorm > 0 && (
                <div className="mt-2">
                  <Badge tone="red">{tr(`Me'yordan chetda: ${outOfNorm}`, `Вне нормы: ${outOfNorm}`)}</Badge>
                </div>
              )}
              {order.note && <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{order.note}</div>}
            </CardBody>
          </Card>

          {others.length > 0 && (
            <Card>
              <CardHeader title={tr('Shu bemorning navbatdagi tekshiruvlari', 'Другие исследования пациента')} />
              <ul className="divide-y divide-slate-100">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link to={`/diagnostics/${o.id}`} className="flex items-center gap-2 px-5 py-2.5 text-sm hover:bg-brand-50/60">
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
              <div>{tr("«Me'yor bilan to'ldirish» — bo'sh maydonlarni (o'lchamlar ham) me'yoriy qiymat bilan to'ldiradi; farq qilganini o'zgartiring.", '«Заполнить нормой» — подставляет нормальные значения во все пустые поля (и размеры); измените только отличающиеся.')}</div>
              <div>{tr("O'lcham me'yordan chiqsa, maydon qizil bilan belgilanadi.", 'Размер вне нормы подсвечивается красным.')}</div>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="sticky bottom-3 z-20 rounded-2xl border border-slate-200/80 bg-white shadow-pop">
        <div className="flex flex-wrap items-center gap-3 px-5 py-3">
          <div className="flex-1 text-sm text-slate-500">
            {dirty ? tr('Saqlanmagan o‘zgarishlar bor', 'Есть несохранённые изменения') : order.status === 'done' ? tr('Protokol tayyor', 'Протокол готов') : tr("Protokolni to'ldiring", 'Заполните протокол')}
          </div>
          <Button variant="secondary" icon={Save} onClick={saveDraft} loading={saving} disabled={!dirty || finishing}>
            {order.status === 'done' ? tr('Saqlash', 'Сохранить') : tr('Qoralama', 'Черновик')}
          </Button>
          {order.status !== 'done' ? (
            <Button variant="primary" icon={CheckCircle2} onClick={finish} loading={finishing} disabled={saving}>
              {tr('Tayyor', 'Готово')}
            </Button>
          ) : (
            <Button variant="primary" icon={ChevronRight} loading={saving} onClick={() => saveThen(() => navigate(others[0] ? `/diagnostics/${others[0].id}` : '/diagnostics'))}>
              {dirty ? tr('Saqlash va davom etish', 'Сохранить и продолжить') : others[0] ? tr('Keyingi tekshiruv', 'Следующее исследование') : tr('Navbatga', 'К очереди')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function FieldInput({ field: f, value, onChange }: { field: ProtocolField; value: string; onChange: (v: string) => void }) {
  const tr = useTr()
  const flag = protocolFieldFlag(f, value)
  const cls = cx('input input-sm', flag && 'border-rose-300 bg-rose-50/60 font-semibold text-rose-700')
  return (
    <label className={cx('block', f.kind === 'textarea' && 'sm:col-span-2')}>
      <span className="mb-1 flex items-baseline gap-2">
        <span className="text-[12.5px] font-semibold text-slate-600">{f.label}</span>
        {flag && (flag === 'high' ? <ArrowUp size={13} className="text-rose-600" /> : <ArrowDown size={13} className="text-rose-600" />)}
      </span>
      <div className="flex items-center gap-2">
        {f.kind === 'select' ? (
          <select className={cls} value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">—</option>
            {(f.options ?? []).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            {value && !f.options?.includes(value) && <option value={value}>{value}</option>}
          </select>
        ) : f.kind === 'textarea' ? (
          <textarea className={cx(cls, 'min-h-16')} value={value} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input
            className={cx(cls, f.kind === 'number' && 'tabular-nums')}
            inputMode={f.kind === 'number' ? 'decimal' : undefined}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={f.kind === 'text' && f.normal ? f.normal : undefined}
          />
        )}
        {f.unit && <span className="w-10 shrink-0 text-xs text-slate-500">{f.unit}</span>}
      </div>
      {f.norm && (
        <span className="mt-0.5 block text-[11px] text-slate-400">
          {tr("me'yor", 'норма')}: {f.norm}
        </span>
      )}
    </label>
  )
}
