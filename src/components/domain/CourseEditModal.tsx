import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { AreaNote } from '@/components/domain/AreaNote'
import { Stepper } from '@/components/domain/ServicePicker'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { editOrder } from '@/data/actions'
import { useDb } from '@/data/db'
import { editCourse, isCourseOrder } from '@/domain/clinic'
import { nowISO } from '@/domain/dates'
import { fmtMoney, fmtSum } from '@/domain/format'
import type { EditOrderInput } from '@/domain/inputs'
import { categoryLabel } from '@/domain/labels'
import type { Order } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'

/**
 * Fizio / massaj kursini tahrirlash (vrach): seanslar soni, birlik, soha; muolaja turi — faqat hali seans o'tmagan bo'lsa.
 * To'langan kursda faqat soha o'zgaradi. Qoida va yangi summa — `editCourse` (server ham shu bilan tekshiradi).
 */
export function CourseEditModal({ order: o, onClose }: { order: Order; onClose: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [serviceId, setServiceId] = useState(o.serviceId)
  const [qty, setQty] = useState(o.qty)
  const [units, setUnits] = useState(o.units ?? 1)
  const [note, setNote] = useState(o.note ?? '')
  const [busy, run] = useBusy()

  const held = o.sessions?.length ?? 0
  const moneyLocked = o.paid
  const services = db.services.filter((s) => isCourseOrder(s) && (s.active || s.id === o.serviceId))
  const service = services.find((s) => s.id === serviceId)
  const perUnit = serviceId === o.serviceId ? o.units !== undefined : !!service?.perUnit

  const input: EditOrderInput = {
    ...(serviceId !== o.serviceId && { serviceId }),
    ...(qty !== o.qty && { qty }),
    ...(perUnit && units !== (o.units ?? 1) && { units }),
    ...(note.trim() !== (o.note ?? '') && { note: note.trim() }),
  }
  const changed = Object.keys(input).length > 0
  const result = editCourse(db.services, o, input, nowISO())
  const next = 'order' in result ? result.order : undefined
  const problem =
    'problem' in result
      ? {
          closed: tr("Yo'llanma bekor qilingan", 'Направление отменено'),
          stopped: tr('Kurs tugatilgan', 'Курс уже завершён'),
          paid: tr("Kurs uchun to'lov qilingan — faqat sohani o'zgartirish mumkin", 'Курс оплачен — можно изменить только область'),
          sessions: tr(`${held} ta seans o'tib bo'lgan — seanslar soni bundan kam bo'lmaydi, muolaja turi ham o'zgarmaydi`, `Уже проведено ${held} — сеансов не может быть меньше, вид процедуры не меняется`),
          service: tr('Bu muolajani tanlab bo‘lmaydi', 'Эту процедуру выбрать нельзя'),
        }[result.problem]
      : undefined

  // xato bo'lsa — oyna ochiq qoladi
  const save = () =>
    void run(async () => {
      await editOrder(o.id, input)
      toast(tr("O'zgartirildi", 'Изменено'))
      onClose()
    })

  return (
    <Modal
      open
      onClose={onClose}
      icon={Pencil}
      title={tr('Kursni tahrirlash', 'Изменить курс')}
      subtitle={`${loc(o.title)} · №${o.no}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" loading={busy} disabled={!changed || !next} onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {moneyLocked ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
            {tr("Bu kurs uchun to'lov qilingan — faqat sohani o'zgartirish mumkin.", 'Курс уже оплачен — можно изменить только область.')}
          </div>
        ) : (
          <>
            <Field
              label={tr('Muolaja', 'Процедура')}
              hint={held ? tr("Seans o'tgan — muolaja turi o'zgarmaydi. Boshqasi kerak bo'lsa: bu kursni tugatib, yangi yo'llanma bering", 'Сеансы уже были — вид не меняется. Нужен другой: завершите этот курс и выдайте новое направление') : undefined}
            >
              <select className="input" value={serviceId} disabled={held > 0} onChange={(e) => setServiceId(e.target.value)}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {categoryLabel(tr, s.category)}: {loc(s.name)} — {fmtMoney(s.price)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              <Field group label={tr('Seanslar soni', 'Количество сеансов')} hint={held ? tr(`${held} tasi o'tgan`, `проведено: ${held}`) : undefined}>
                <Stepper value={qty} min={Math.max(1, held)} max={Math.max(100, o.qty)} onChange={setQty} suffix={tr('seans', 'сеанс.')} />
              </Field>
              {perUnit && (
                <Field group label={tr('Bir seansdagi birlik', 'Единиц за сеанс')}>
                  <Stepper value={units} max={Math.max(10, o.units ?? 1)} onChange={setUnits} suffix={tr('birlik', 'ед.')} />
                </Field>
              )}
            </div>
            {held > 0 && input.units !== undefined && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
                {tr(`Diqqat: o'tgan ${held} ta seans ham yangi birlik bo'yicha hisoblanadi.`, `Внимание: уже проведённые сеансы (${held}) тоже пересчитаются по новым единицам.`)}
              </div>
            )}
          </>
        )}
        <Field group label={tr('Soha', 'Область')}>
          <AreaNote value={note} onChange={setNote} areas open onOpen={() => undefined} />
        </Field>
        {problem ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{problem}</div>
        ) : (
          !moneyLocked &&
          next && (
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-sky-soft/60 px-4 py-3">
              <span className="text-sm text-slate-600">{tr('Summa', 'Сумма')}</span>
              <span className="tabular-nums">
                {next.total !== o.total && <span className="mr-2 text-sm text-slate-400 line-through">{fmtMoney(o.total)}</span>}
                <b className="text-lg text-brand-900">{fmtSum(next.total)}</b>
              </span>
              {next.status === 'done' && o.status !== 'done' && (
                <span className="w-full text-[13px] text-amber-700">{tr("Rejadagi seanslarning hammasi o'tgan bo'ladi — kurs yakunlanadi.", 'Все сеансы плана уже проведены — курс завершится.')}</span>
              )}
            </div>
          )
        )}
      </div>
    </Modal>
  )
}
