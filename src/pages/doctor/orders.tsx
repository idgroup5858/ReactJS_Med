import { ClipboardPlus, FlaskConical, MapPin, Pencil, Send, Stethoscope, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useMe } from '@/app/session'
import { canCancelStayOrder, canEditCourse, useCancelOrder } from '@/components/domain/courseActions'
import { CourseEditModal } from '@/components/domain/CourseEditModal'
import { CourseModal, CourseProgress, StoppedBadge } from '@/components/domain/CourseView'
import { ResultActions } from '@/components/domain/ResultView'
import { OrderStatusBadge } from '@/components/domain/StatusBadge'
import { ServicePicker, itemsTotal } from '@/components/domain/ServicePicker'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/Modal'
import { createOrders, type OrderItemInput } from '@/data/actions'
import { useDb } from '@/data/db'
import { findStaff, isCourseOrder, orderQtySuffix } from '@/domain/clinic'
import { ageYears } from '@/domain/dates'
import { fmtDate, fmtSum, shortName } from '@/domain/format'
import { categoryLabel } from '@/domain/labels'
import { flagValue } from '@/domain/labNorms'
import type { Db, ID, LabParam, Order, Patient } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'
import { useLabNames } from '@/pages/lab/labNames'

/**
 * Tekshiruv / muolajaga yo'llanma berish (ServicePicker). Statsionar bo'lsa — hisob chiqishda; vrach bo'lmagan xodim
 * (qabulxona) yo'llasa — yo'llanma ulushi davolovchi vrachga (`orderReferrer`). [onDone] — yo'llanma berilgach.
 */
export function OrderModal({
  open,
  onClose,
  onDone,
  patientId,
  visitId,
  stayId,
}: {
  open: boolean
  onClose: () => void
  onDone?: () => void
  patientId: ID
  visitId?: ID
  stayId?: ID
}) {
  const tr = useTr()
  const me = useMe()
  const db = useDb()
  const [items, setItems] = useState<OrderItemInput[]>([])
  const total = itemsTotal(db.services, items)
  const [busy, run] = useBusy()
  const stay = stayId ? db.stays.find((s) => s.id === stayId) : undefined
  const attending = me.role !== 'doctor' ? findStaff(db, stay?.doctorId) : undefined

  // xato bo'lsa — oyna ochiq qoladi, tanlangan xizmatlar saqlanadi
  const submit = () => {
    if (!items.length) return
    void run(async () => {
      await createOrders({ patientId, items, by: me.id, visitId, stayId })
      toast(
        stayId
          ? tr("Yo'llanma berildi — statsionar hisobiga yoziladi", 'Направление выдано — в счёт стационара')
          : tr("Yo'llanma berildi — bemor kassada to'laydi", 'Направление выдано — оплата в кассе'),
      )
      setItems([])
      onClose()
      onDone?.()
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      icon={ClipboardPlus}
      title={tr("Tekshiruv va muolajalarga yo'llanma", 'Направление на обследования и процедуры')}
      subtitle={
        stayId
          ? tr('Statsionar bemor: navbatga darhol tushadi, to‘lov chiqishda', 'Стационарный пациент: сразу в очередь, оплата при выписке')
          : tr("Ambulator: bemor kassada to'lagach navbatga tushadi", 'Амбулаторно: в очередь после оплаты в кассе')
      }
      footer={
        <>
          <div className="mr-auto text-sm text-slate-500">
            {tr('Jami', 'Итого')}: <b className="text-brand-900 tabular-nums">{fmtSum(total)}</b>
          </div>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Send} disabled={!items.length} loading={busy} onClick={submit}>
            {tr(`Yo'llanma berish (${items.length})`, `Направить (${items.length})`)}
          </Button>
        </>
      }
    >
      {attending && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-sky-soft px-3 py-2 text-[13px] text-brand-800">
          <Stethoscope size={16} className="shrink-0" />
          <span>
            {tr('Davolovchi vrach nomidan', 'От имени лечащего врача')}: <b>{shortName(attending.fullName)}</b> —{' '}
            {tr("yo'llanma ulushi unga yoziladi", 'доля за направление начисляется ему')}
          </span>
        </div>
      )}
      <ServicePicker value={items} onChange={setItems} />
    </Modal>
  )
}

/** Natija havolasi (laboratoriya / UZI-EKG xulosasi), kursning borishi yoki (hali qilinmagan statsionar tekshiruvi) bekor qilish. */
function ResultCell({ o, onOpenCourse }: { o: Order; onOpenCourse: () => void }) {
  const tr = useTr()
  const { role } = useMe()
  const { busy, cancel } = useCancelOrder()
  if (isCourseOrder(o)) return <CourseProgress order={o} onOpen={onOpenCourse} />
  if (canCancelStayOrder(o, role))
    return (
      <Button size="sm" variant="ghost" icon={XCircle} loading={busy} className="-ml-2.5" onClick={() => void cancel(o)}>
        {tr('Bekor qilish', 'Отменить')}
      </Button>
    )
  if (o.status !== 'done') return <span className="text-xs text-slate-400">—</span>
  return <ResultActions order={o} className="-ml-2 whitespace-nowrap" />
}

/** Yo'llanmalar ro'yxati (vrach ko'rigi / statsionar). Fizio / massaj qatori bosilsa — kursning borishi (seanslar). */
export function OrdersList({ orders, showDate }: { orders: Order[]; showDate?: boolean }) {
  const tr = useTr()
  const loc = useLoc()
  const { role } = useMe()
  // id saqlanadi (yo'llanmaning o'zi emas): oyna ochiq turganda belgilangan seans ham darhol ko'rinadi
  const [courseId, setCourseId] = useState<ID>()
  const [editId, setEditId] = useState<ID>()
  const editing = orders.find((o) => o.id === editId)
  if (!orders.length) return <div className="py-6 text-center text-sm text-slate-400">{tr("Yo'llanma berilmagan", 'Направлений нет')}</div>
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>№</th>
            {showDate && <th>{tr('Sana', 'Дата')}</th>}
            <th>{tr('Xizmat', 'Услуга')}</th>
            <th>{tr('Holat', 'Статус')}</th>
            <th className="text-right">{tr('Summa', 'Сумма')}</th>
            <th>{tr('Natija', 'Результат')}</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr
              key={o.id}
              className={cx(o.status === 'cancelled' && 'opacity-50', isCourseOrder(o) && 'cursor-pointer')}
              onClick={isCourseOrder(o) ? () => setCourseId(o.id) : undefined}
            >
              <td className="text-slate-400 tabular-nums">{o.no}</td>
              {showDate && <td className="whitespace-nowrap tabular-nums">{fmtDate(o.createdAt)}</td>}
              <td>
                <div className="font-medium text-slate-800">
                  {loc(o.title)}
                  <span className="text-slate-400">{tr(orderQtySuffix(o, 'uz'), orderQtySuffix(o, 'ru'))}</span>
                  {canEditCourse(o, role) && (
                    <button
                      type="button"
                      title={tr('Tahrirlash', 'Изменить')}
                      aria-label={tr('Tahrirlash', 'Изменить')}
                      onClick={(e) => {
                        e.stopPropagation()
                        setEditId(o.id)
                      }}
                      className="ml-1 inline-grid size-6 cursor-pointer place-items-center rounded-md align-middle text-slate-400 hover:bg-sky-soft hover:text-brand-600"
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">{categoryLabel(tr, o.category)}</div>
                {o.note && (
                  <div className="mt-0.5 flex items-start gap-1 text-xs text-amber-700">
                    <MapPin size={11} className="mt-0.5 shrink-0" />
                    <span className="min-w-0 break-words">{o.note}</span>
                  </div>
                )}
              </td>
              <td>
                <OrderStatusBadge status={o.status} />
                {o.stopped && (
                  <div className="mt-1">
                    <StoppedBadge order={o} />
                  </div>
                )}
              </td>
              <td className="text-right whitespace-nowrap tabular-nums">
                {fmtSum(o.total)}
                {o.billing === 'stay' ? (
                  <div className="text-[11px] text-slate-400">{tr('chiqishda', 'при выписке')}</div>
                ) : (
                  !o.paid && o.status !== 'cancelled' && <div className="text-[11px] text-amber-600">{tr("to'lanmagan", 'не оплачено')}</div>
                )}
              </td>
              <td>
                <ResultCell o={o} onOpenCourse={() => setCourseId(o.id)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <CourseModal
        order={orders.find((o) => o.id === courseId)}
        onClose={() => setCourseId(undefined)}
        onEdit={() => {
          setEditId(courseId)
          setCourseId(undefined)
        }}
      />
      {editing && <CourseEditModal key={editing.id} order={editing} onClose={() => setEditId(undefined)} />}
    </div>
  )
}

export interface LabFlag {
  order: Order
  param: LabParam
  value: string
  flag: 'low' | 'high' | 'abnormal'
}

/** Bemorning oxirgi bajarilgan tahlillaridan me'yordan chetga chiqqan ko'rsatkichlar. */
export function latestLabFlags(db: Db, patient: Patient, limitOrders = 4): LabFlag[] {
  const age = ageYears(patient.birthDate)
  const done = db.orders
    .filter((o) => o.patientId === patient.id && (o.category === 'lab' || o.category === 'ifa') && o.status === 'done' && o.lab)
    .sort((a, b) => (b.doneAt ?? b.createdAt).localeCompare(a.doneAt ?? a.createdAt))
    .slice(0, limitOrders)
  const out: LabFlag[] = []
  for (const o of done) {
    const svc = db.services.find((s) => s.id === o.serviceId)
    const test = svc?.labTestId ? db.labTests.find((t) => t.id === svc.labTestId) : undefined
    if (!test || !o.lab) continue
    for (const p of test.params) {
      const v = o.lab.values[p.id]
      if (!v) continue
      const f = flagValue(p, v, patient.sex, age)
      if (f === 'low' || f === 'high' || f === 'abnormal') out.push({ order: o, param: p, value: v, flag: f })
    }
  }
  return out
}

export function LabFlagList({ flags }: { flags: LabFlag[] }) {
  const tr = useTr()
  const ln = useLabNames()
  if (!flags.length)
    return (
      <div className="flex items-center gap-2 py-2 text-sm text-slate-400">
        <FlaskConical size={15} /> {tr("Me'yordan chetga chiqish yo'q", 'Отклонений нет')}
      </div>
    )
  return (
    <ul className="divide-y divide-slate-100">
      {flags.slice(0, 10).map((f) => (
        <li key={`${f.order.id}.${f.param.id}`} className="flex items-center justify-between gap-2 py-1.5 text-sm">
          <span className="min-w-0">
            <span className="block truncate text-slate-700">{ln.name(f.param)}</span>
            <span className="block text-[11px] text-slate-400">
              {fmtDate(f.order.doneAt ?? f.order.createdAt)} · {tr("me'yor", 'норма')}: {f.param.normText || '—'}
            </span>
          </span>
          <Badge tone={f.flag === 'low' ? 'blue' : 'red'}>
            {f.value} {f.param.unit} {f.flag === 'high' ? '↑' : f.flag === 'low' ? '↓' : '!'}
          </Badge>
        </li>
      ))}
    </ul>
  )
}
