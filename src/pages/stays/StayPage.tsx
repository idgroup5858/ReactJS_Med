import {
  ArrowRightLeft,
  BedDouble,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  DoorOpen,
  FileText,
  FlaskConical,
  ListChecks,
  NotebookPen,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Send,
  Siren,
  Stethoscope,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMe } from '@/app/session'
import { useNow } from '@/app/useNow'
import { AdmitModal } from '@/components/domain/AdmitModal'
import { IcdPicker } from '@/components/domain/IcdPicker'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { diagnosisText } from '@/components/domain/diagnosis'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { RadioGroup } from '@/components/ui/RadioGroup'
import { Tabs } from '@/components/ui/Tabs'
import { EmptyState, InfoRow, Progress, StatTile } from '@/components/ui/misc'
import { cx } from '@/components/ui/cx'
import { addDiary, addStayExam, discharge, editStayNote, removeStayNote } from '@/data/actions'
import { useDb } from '@/data/db'
import { canCancelOrder, isCourseOrder, isOpenCourse, orderQtySuffix, stayBill, stayDays, stayLocation, stopCourse, taskStats, tasksForDate } from '@/domain/clinic'
import { nowISO, todayISO } from '@/domain/dates'
import { fmtDate, fmtDateTime, fmtSum, fmtTime, shortName } from '@/domain/format'
import { OUTCOMES, categoryLabel, diagnosisKindLabel, outcomeLabel, routeDoneLabel, taskStatusLabel, transportLabel } from '@/domain/labels'
import { stayPrepaid } from '@/domain/payments'
import type { Diagnosis, ID, Stay, StayNote, StayOutcome } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { OrderModal, OrdersList } from '@/pages/doctor/orders'
import { locationText, routeIcon } from '@/pages/nurse/taskUi'
import { RxSheet } from './RxSheet'

type Tab = 'sheet' | 'today' | 'exams' | 'diary' | 'orders' | 'bill'

export default function StayPage() {
  const { id } = useParams()
  const db = useDb()
  const tr = useTr()
  const stay = db.stays.find((s) => s.id === id)
  if (!stay) return <EmptyState icon={BedDouble} title={tr('Statsionar kartasi topilmadi', 'Карта стационара не найдена')} />
  return <StayView key={stay.id} stay={stay} />
}

function DiagnosisList({ list }: { list: Diagnosis[] }) {
  const tr = useTr()
  if (!list.length) return <span className="text-slate-400">—</span>
  return (
    <ul className="space-y-0.5 text-right">
      {list.map((d, i) => (
        <li key={i}>
          {d.kind !== 'main' && <span className="text-xs text-slate-400">{diagnosisKindLabel(tr, d.kind)}: </span>}
          <span className={d.kind === 'main' ? 'font-medium text-slate-800' : 'text-slate-600'}>{diagnosisText(d)}</span>
        </li>
      ))}
    </ul>
  )
}

function StayView({ stay }: { stay: Stay }) {
  const tr = useTr()
  const loc = useLoc()
  const me = useMe()
  const db = useDb()
  const now = useNow(30_000)
  const [tab, setTab] = useState<Tab>(me.role === 'nurse' || me.role === 'head_nurse' ? 'today' : me.role === 'reception' ? 'bill' : 'sheet')
  const [moveOpen, setMoveOpen] = useState(false)
  const [dischargeOpen, setDischargeOpen] = useState(false)
  const [orderOpen, setOrderOpen] = useState(false)

  const patient = db.patients.find((p) => p.id === stay.patientId)
  const doctor = db.staff.find((s) => s.id === stay.doctorId)
  const location = stayLocation(db, stay)
  const roomType = location.room ? db.roomTypes.find((t) => t.id === location.room?.roomTypeId) : undefined
  const active = stay.status === 'active'
  const isDoctor = me.role === 'doctor'
  const canEdit = isDoctor && active
  // tekshiruv / xizmatga yo'llash: vrach va qabulxona (qabulxona kiritsa — yo'llanma ulushi davolovchi vrachga)
  const canOrder = active && (isDoctor || me.role === 'reception')
  const today = todayISO()
  const todayTasks = tasksForDate(db, today, now, stay.id)
  const ts = taskStats(todayTasks)
  const orders = db.orders.filter((o) => o.stayId === stay.id).sort((a, b) => b.no - a.no)
  const billTotal = stayBill(db, stay).total
  const prepaid = stayPrepaid(db, stay.id)
  const rxCount = db.prescriptions.filter((r) => r.stayId === stay.id && r.status === 'active').length

  if (!patient) return <EmptyState icon={BedDouble} title={tr('Bemor topilmadi', 'Пациент не найден')} />

  return (
    <div className="space-y-4">
      {!active && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-hero px-5 py-3.5 text-white shadow-pop">
          <DoorOpen size={20} />
          <div className="flex-1">
            <div className="font-semibold">
              {tr(`Bemor ${fmtDateTime(stay.dischargedAt)} da chiqarilgan`, `Пациент выписан ${fmtDateTime(stay.dischargedAt)}`)}
              {stay.outcome && ` · ${outcomeLabel(tr, stay.outcome)}`}
            </div>
            <div className="text-sm opacity-90">
              {stay.settled ? tr("Hisob to'liq yopilgan", 'Счёт полностью оплачен') : tr("Hisob kassada hali yopilmagan", 'Счёт ещё не закрыт в кассе')}
            </div>
          </div>
          <Badge tone={stay.settled ? 'aqua' : 'amber'}>{stay.settled ? tr("To'langan", 'Оплачено') : tr("To'lanmagan", 'Не оплачено')}</Badge>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="h-1 bg-brand-gradient" />
        <CardBody>
          <PatientHeader
            patient={patient}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="ghost" icon={Printer} onClick={() => window.open(`/print/stay-card/${stay.id}`, '_blank')}>
                  {tr('003-shakl', 'Форма 003')}
                </Button>
                {canOrder && (
                  <Button size="sm" variant="secondary" icon={Send} onClick={() => setOrderOpen(true)}>
                    {tr("Yo'llanma berish", 'Направить')}
                  </Button>
                )}
                {canEdit && (
                  <>
                    <Button size="sm" variant="secondary" icon={ArrowRightLeft} onClick={() => setMoveOpen(true)}>
                      {tr("Ko'chirish", 'Перевести')}
                    </Button>
                    <Button size="sm" variant="primary" icon={DoorOpen} onClick={() => setDischargeOpen(true)}>
                      {tr('Chiqarish', 'Выписать')}
                    </Button>
                  </>
                )}
              </div>
            }
          />

          <div className="mt-4 grid gap-x-8 border-t border-slate-100 pt-3 md:grid-cols-3">
            <div>
              <InfoRow label={tr('Kasallik tarixi', 'История болезни')}>
                <b className="text-brand-800">№{stay.no}</b>
              </InfoRow>
              <InfoRow label={tr('Yotqizilgan', 'Поступил')}>{fmtDateTime(stay.admittedAt)}</InfoRow>
              <InfoRow label={tr('Davolovchi vrach', 'Лечащий врач')}>{shortName(doctor?.fullName)}</InfoRow>
            </div>
            <div>
              <InfoRow label={tr('Joyi', 'Место')}>{locationText(tr, location.floorNumber, location.room?.number, location.bed)}</InfoRow>
              <InfoRow label={tr('Palata turi', 'Тип палаты')}>
                {loc(roomType?.name)}
                {stay.withCompanion && <Badge tone="violet" className="ml-1">{tr('qarovchi bilan', 'с сопровожд.')}</Badge>}
              </InfoRow>
              <InfoRow label={tr("O'rin-kun", 'Койко-дни')}>
                <b className="tabular-nums">{stayDays(stay)}</b>
                {stay.dayCare && <Badge tone="violet" className="ml-1">{tr('kunduzgi', 'дневной')}</Badge>}
              </InfoRow>
            </div>
            <div>
              <InfoRow label={tr('Yotqizish', 'Госпитализация')}>
                {stay.emergency ? (
                  <Badge tone="red" icon={Siren}>
                    {tr('shoshilinch', 'экстренно')}
                  </Badge>
                ) : (
                  tr('rejali', 'планово')
                )}{' '}
                · {transportLabel(tr, stay.transport)}
              </InfoRow>
              <InfoRow label={tr('Qabul tashxisi', 'Диагноз при поступлении')}>
                <DiagnosisList list={stay.admissionDiagnosis} />
              </InfoRow>
              {stay.finalDiagnosis && (
                <InfoRow label={tr('Yakuniy tashxis', 'Заключительный диагноз')}>
                  <DiagnosisList list={stay.finalDiagnosis} />
                </InfoRow>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={tr('Faol tayinlovlar', 'Активные назначения')} value={rxCount} icon={ClipboardList} />
        <StatTile label={tr('Bugun bajarildi', 'Выполнено сегодня')} value={`${ts.done}/${ts.total}`} icon={CalendarCheck} accent="aqua" hint={<Progress value={ts.done + ts.refused + ts.skipped} max={Math.max(1, ts.total)} className="mt-1" />} />
        <StatTile label={tr("Vaqti o'tgan", 'Просрочено')} value={ts.overdue} icon={ListChecks} accent={ts.overdue ? 'red' : 'navy'} />
        <StatTile
          label={tr('Joriy hisob', 'Текущий счёт')}
          value={fmtSum(billTotal)}
          hint={prepaid ? tr(`oldindan to'langan: ${fmtSum(prepaid)}`, `предоплата: ${fmtSum(prepaid)}`) : undefined}
          icon={Receipt}
          accent="amber"
        />
      </div>

      <Card>
        <div className="border-b border-slate-100 px-4 py-3">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            items={[
              { id: 'sheet', label: tr('Tayinlovlar varaqasi', 'Лист назначений'), icon: ClipboardList },
              { id: 'today', label: tr('Bugungi vazifalar', 'Задачи на сегодня'), icon: ListChecks, count: ts.pending },
              { id: 'exams', label: tr("Shifokorlar ko'rigi", 'Осмотр врачей'), icon: Stethoscope, count: stay.exams?.length ?? 0 },
              { id: 'diary', label: tr('Kundalik', 'Дневник'), icon: NotebookPen, count: stay.diary.length },
              { id: 'orders', label: tr('Tekshiruvlar', 'Обследования'), icon: FlaskConical, count: orders.length },
              { id: 'bill', label: tr('Hisob', 'Счёт'), icon: Receipt },
            ]}
          />
        </div>
        <CardBody>
          {tab === 'sheet' && <RxSheet stay={stay} canEdit={canEdit} />}
          {tab === 'today' && <TodayTasks stay={stay} />}
          {tab === 'exams' && <Notes key="exams" kind="exams" stay={stay} canEdit={canEdit} />}
          {tab === 'diary' && <Notes key="diary" kind="diary" stay={stay} canEdit={canEdit} />}
          {tab === 'orders' && (
            <div className="space-y-3">
              {canOrder && (
                <div className="flex justify-end">
                  <Button size="sm" variant="primary" icon={Send} onClick={() => setOrderOpen(true)}>
                    {tr("Yo'llanma berish", 'Направить')}
                  </Button>
                </div>
              )}
              <OrdersList orders={orders} showDate />
            </div>
          )}
          {tab === 'bill' && <BillPreview stay={stay} />}
        </CardBody>
      </Card>

      {moveOpen && <AdmitModal open mode="move" onClose={() => setMoveOpen(false)} patientId={stay.patientId} stay={stay} />}
      {dischargeOpen && <DischargeModal stay={stay} onClose={() => setDischargeOpen(false)} onDone={() => setTab('bill')} />}
      {orderOpen && <OrderModal open onClose={() => setOrderOpen(false)} onDone={() => setTab('orders')} patientId={stay.patientId} stayId={stay.id} />}
    </div>
  )
}

function TodayTasks({ stay }: { stay: Stay }) {
  const tr = useTr()
  const db = useDb()
  const now = useNow(30_000)
  const tasks = tasksForDate(db, todayISO(), now, stay.id)
  if (!tasks.length) return <div className="py-10 text-center text-sm text-slate-400">{tr("Bugun vazifa yo'q", 'Сегодня задач нет')}</div>
  return (
    <ul className="divide-y divide-slate-100">
      {tasks.map((t) => {
        const Icon = routeIcon(t.rx.route)
        const nurse = t.mark ? db.staff.find((s) => s.id === t.mark?.nurseId) : undefined
        return (
          <li key={t.key} className={cx('flex flex-wrap items-center gap-3 py-2.5', t.overdue && 'bg-rose-50/50')}>
            <div className={cx('w-14 text-center text-sm font-bold tabular-nums', t.overdue ? 'text-rose-600' : 'text-brand-800')}>{t.time}</div>
            <div className={cx('grid size-9 place-items-center rounded-xl', t.mark?.status === 'done' ? 'bg-brand-500 text-white' : 'bg-sky-soft text-brand-600')}>
              <Icon size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-brand-950">
                {t.rx.drug} <span className="font-normal text-slate-500">{t.rx.dose}</span>
              </div>
              <div className="text-xs text-slate-500">{routeDoneLabel(tr, t.rx.route)}{t.rx.note ? ` · ${t.rx.note}` : ''}</div>
            </div>
            {t.mark ? (
              <div className="text-right">
                <Badge tone={t.mark.status === 'done' ? 'blue' : t.mark.status === 'refused' ? 'red' : 'amber'}>{taskStatusLabel(tr, t.mark.status)}</Badge>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {fmtTime(t.mark.at)} · {shortName(nurse?.fullName)}
                  {t.mark.note && ` · ${t.mark.note}`}
                </div>
              </div>
            ) : t.overdue ? (
              <Badge tone="red">{tr('Kechikmoqda', 'Просрочено')}</Badge>
            ) : (
              <Badge tone="gray">{tr('Kutilmoqda', 'Ожидает')}</Badge>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Sanali vrach yozuvlari: kundalik yoki bo'lim shifokorlarining ko'rigi (tekshirish va davolash rejasi). */
function Notes({ kind, stay, canEdit }: { kind: 'diary' | 'exams'; stay: Stay; canEdit: boolean }) {
  const tr = useTr()
  const me = useMe()
  const db = useDb()
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [busy, run] = useBusy()
  const [editBusy, runEdit] = useBusy()
  const exams = kind === 'exams'
  const entries = [...(stay[kind] ?? [])].sort((a, b) => b.at.localeCompare(a.at))
  const add = () => {
    const value = text.trim()
    if (isBlank(value)) return
    void run(async () => {
      await (exams ? addStayExam(stay.id, value) : addDiary(stay.id, me.id, value))
      // yuborilayotganda matn o'zgartirilgan bo'lsa — yangisi o'chirilmaydi
      setText((cur) => (cur.trim() === value ? '' : cur))
      toast(exams ? tr("Ko'rik yozildi", 'Осмотр записан') : tr("Kundalikka yozildi", 'Запись добавлена'))
    })
  }
  const template = exams ? tr("Shikoyatlari: \nKo'rik: \nTekshirish rejasi: \nDavolash rejasi: ", 'Жалобы: \nОсмотр: \nПлан обследования: \nПлан лечения: ') : tr(
    "Ahvoli: o'rtacha og'irlikda, dinamikasi ijobiy. Shikoyatlari: kamaygan. AQB __/__ mm sim.ust., puls __ /daq, t __ °C. Davolash davom ettirilmoqda.",
    'Состояние средней тяжести, динамика положительная. Жалобы: уменьшились. АД __/__ мм рт.ст., пульс __ уд/мин, t __ °C. Лечение продолжается.',
  )
  /** bo'sh yoki to'ldirilmagan shablon — saqlanmaydi */
  const isBlank = (value: string) => !value.trim() || value.trim() === template.trim()
  const save = () => {
    if (!editing || isBlank(editing.text)) return
    const { id, text: value } = editing
    void runEdit(async () => {
      await editStayNote(stay.id, kind, id, value.trim())
      setEditing(null)
      toast(tr('Saqlandi', 'Сохранено'))
    })
  }
  const remove = async (note: StayNote) => {
    if (!(await confirmDialog(tr("Yozuv o'chirilsinmi?", 'Удалить запись?'), fmtDateTime(note.at), tr("O'chirish", 'Удалить'), true))) return
    await runEdit(async () => {
      await removeStayNote(stay.id, kind, note.id)
      toast(tr("Yozuv o'chirildi", 'Запись удалена'))
    })
  }
  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="rounded-xl bg-sky-soft/60 p-3">
          <textarea className="input min-h-[90px] resize-y py-2" value={text} onChange={(e) => setText(e.target.value)} placeholder={exams ? tr('Ko‘rik, tekshirish va davolash rejasi...', 'Осмотр, план обследования и лечения...') : tr('Bugungi ko‘rik: ahvoli, shikoyatlari, ko‘rsatkichlar...', 'Осмотр сегодня: состояние, жалобы, показатели...')} />
          <div className="mt-2 flex items-center gap-2">
            <Button size="sm" variant="ghost" icon={BookOpen} onClick={() => setText(template)}>
              {tr('Shablon', 'Шаблон')}
            </Button>
            <div className="flex-1" />
            <Button size="sm" variant="primary" icon={Plus} loading={busy} disabled={isBlank(text)} onClick={add}>
              {tr("Qo'shish", 'Добавить')}
            </Button>
          </div>
        </div>
      )}
      {!entries.length ? (
        <div className="py-8 text-center text-sm text-slate-400">{exams ? tr("Ko'rik yozuvlari yo'q", 'Записей осмотра нет') : tr("Kundalik yozuvlari yo'q", 'Записей в дневнике нет')}</div>
      ) : (
        <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5">
          {entries.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute top-1.5 -left-[27px] size-3 rounded-full bg-brand-gradient ring-4 ring-white" />
              <div className="text-xs text-slate-500">
                <b className="text-brand-800 tabular-nums">{fmtDateTime(e.at)}</b> · {shortName(db.staff.find((s) => s.id === e.doctorId)?.fullName)}
                {e.editedAt && <span className="text-slate-400"> · {tr('tahrirlangan', 'изменено')} {fmtDateTime(e.editedAt)}</span>}
                {canEdit && e.doctorId === me.id && editing?.id !== e.id && (
                  <span className="ml-2 inline-flex gap-1 align-middle">
                    <button type="button" disabled={editBusy} className="rounded p-1 text-slate-400 hover:bg-sky-soft hover:text-brand-600" title={tr('Tahrirlash', 'Изменить')} aria-label={tr('Tahrirlash', 'Изменить')} onClick={() => setEditing({ id: e.id, text: e.text })}>
                      <Pencil size={14} />
                    </button>
                    <button type="button" disabled={editBusy} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title={tr("O'chirish", 'Удалить')} aria-label={tr("O'chirish", 'Удалить')} onClick={() => void remove(e)}>
                      <Trash2 size={14} />
                    </button>
                  </span>
                )}
              </div>
              {editing?.id === e.id ? (
                <div className="mt-1">
                  <textarea autoFocus className="input min-h-[110px] resize-y py-2" value={editing.text} onChange={(ev) => setEditing({ id: e.id, text: ev.target.value })} />
                  <div className="mt-2 flex justify-end gap-2">
                    <Button size="sm" variant="ghost" disabled={editBusy} onClick={() => setEditing(null)}>
                      {tr('Bekor qilish', 'Отмена')}
                    </Button>
                    <Button size="sm" variant="primary" loading={editBusy} disabled={isBlank(editing.text) || editing.text.trim() === e.text} onClick={save}>
                      {tr('Saqlash', 'Сохранить')}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-0.5 text-sm whitespace-pre-line text-slate-700">{e.text}</div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function BillPreview({ stay }: { stay: Stay }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const bill = stayBill(db, stay)
  const prepaid = stayPrepaid(db, stay.id)
  const due = bill.total - prepaid
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>{tr('Palata', 'Палата')}</th>
              <th>{tr('Davr', 'Период')}</th>
              <th className="text-right">{tr('Kun', 'Дней')}</th>
              <th className="text-right">{tr('Narx/kun', 'Цена/сут')}</th>
              <th className="text-right">{tr('Summa', 'Сумма')}</th>
            </tr>
          </thead>
          <tbody>
            {bill.roomLines.map((l, i) => {
              const type = db.roomTypes.find((t) => t.id === l.roomTypeId)
              return (
                <tr key={i}>
                  <td>
                    {tr(`${l.roomNumber}-palata`, `Палата ${l.roomNumber}`)} <span className="text-xs text-slate-400">{loc(type?.name)}</span>
                  </td>
                  <td className="tabular-nums">
                    {fmtDate(l.from)} – {fmtDate(l.to)}
                  </td>
                  <td className="text-right tabular-nums">{l.days}</td>
                  <td className="text-right tabular-nums">{fmtSum(l.rate)}</td>
                  <td className="text-right font-medium tabular-nums">{fmtSum(l.amount)}</td>
                </tr>
              )
            })}
            <tr className="bg-sky-soft/60">
              <td colSpan={4} className="font-semibold text-brand-900">
                {tr('Palata (yotoq-joy)', 'Палата (койко-место)')}
              </td>
              <td className="text-right font-semibold tabular-nums">{fmtSum(bill.roomTotal)}</td>
            </tr>
            {bill.groups.map((g) => (
              <tr key={g.category}>
                <td colSpan={2}>
                  {categoryLabel(tr, g.category)}
                  <div className="text-[11px] text-slate-400">{g.orders.map((o) => loc(o.title)).join(', ')}</div>
                </td>
                <td className="text-right tabular-nums">{g.orders.length}</td>
                <td />
                <td className="text-right font-medium tabular-nums">{fmtSum(g.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sky-ramp px-5 py-4 text-white">
        <div className="flex-1">
          <div className="text-sm opacity-90">
            {stay.status === 'active' ? tr(`Bugungi holatga (${bill.days} kun)`, `На сегодня (${bill.days} дн.)`) : tr(`Jami (${bill.days} kun)`, `Итого (${bill.days} дн.)`)}
          </div>
          <div className="text-2xl font-bold tabular-nums">{fmtSum(bill.total)}</div>
          {prepaid > 0 && (
            <div className="text-sm tabular-nums opacity-90">
              {tr("Oldindan to'langan", 'Предоплата')}: {fmtSum(prepaid)}
              {!stay.settled && (
                <>
                  {' · '}
                  {due >= 0 ? tr("to'lashi kerak", 'к оплате') : tr('qaytariladi', 'к возврату')}: <b>{fmtSum(Math.abs(due))}</b>
                </>
              )}
            </div>
          )}
        </div>
        <Button variant="secondary" icon={FileText} onClick={() => window.open(`/print/stay-bill/${stay.id}`, '_blank')}>
          {tr('Hisobni chop etish', 'Печать счёта')}
        </Button>
      </div>
      <div className="text-xs text-slate-400">{tr("To'lov chiqishda kassada bo'limlar bo'yicha qabul qilinadi.", 'Оплата при выписке в кассе — по разделам.')}</div>
    </div>
  )
}

/** Tugallanmagan kurs bo'yicha tanlov: bemor uydan qatnab oladi yoki kurs shu yerda tugatiladi. */
type CourseChoice = 'attend' | 'stop'
type ExamChoice = 'later' | 'cancel'

function DischargeModal({ stay, onClose, onDone }: { stay: Stay; onClose: () => void; onDone: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const [finalDiagnosis, setFinal] = useState<Diagnosis[]>(stay.finalDiagnosis ?? stay.admissionDiagnosis)
  const [outcome, setOutcome] = useState<StayOutcome>('improved')
  const [busy, run] = useBusy()
  const [choice, setChoice] = useState<Record<ID, CourseChoice>>({})
  const courses = db.orders.filter((o) => o.stayId === stay.id && isOpenCourse(o)).sort((a, b) => a.no - b.no)
  // buyurilgan, lekin bajarilmagan tekshiruvlar; ijrochi boshlagani bekor qilinmaydi — faqat ko'rsatiladi
  const [examChoice, setExamChoice] = useState<Record<ID, ExamChoice>>({})
  const exams = db.orders
    .filter((o) => o.stayId === stay.id && !isCourseOrder(o) && (o.status === 'queued' || o.status === 'in_progress'))
    .sort((a, b) => a.no - b.no)
  const dropped = exams.filter((o) => canCancelOrder(o) && examChoice[o.id] === 'cancel')
  const undecidedExams = exams.filter((o) => canCancelOrder(o) && !examChoice[o.id]).length
  const undecided = courses.filter((o) => !choice[o.id]).length
  // tugatiladigan kurslar hisobda darhol qisqargan holda ko'rinadi (serverda ham shu qoida — `stopCourse`)
  const stopped = new Map(courses.filter((o) => choice[o.id] === 'stop').map((o) => [o.id, stopCourse(o, me.id, nowISO())]))
  const billed = new Map(stopped)
  for (const o of dropped) billed.set(o.id, { ...o, status: 'cancelled' })
  const bill = stayBill(billed.size ? { ...db, orders: db.orders.map((o) => billed.get(o.id) ?? o) } : db, stay)
  const prepaid = stayPrepaid(db, stay.id)
  const activeRx = db.prescriptions.filter((r) => r.stayId === stay.id && r.status === 'active').length

  const submit = async () => {
    if (!finalDiagnosis.length) return toast(tr('Yakuniy tashxisni kiriting', 'Укажите заключительный диагноз'), 'warning')
    if (undecided) return toast(tr('Har bir kursni tanlang: qatnab oladimi yoki tugatilsinmi', 'По каждому курсу выберите: будет ходить или завершить'), 'warning')
    if (undecidedExams) return toast(tr('Har bir tekshiruvni tanlang: bekor qilinsinmi yoki keyin qilinadimi', 'По каждому обследованию выберите: отменить или сделать позже'), 'warning')
    const attending = courses.length - stopped.size
    const coursesText = courses.length
      ? tr(`Kurslar: ${stopped.size} tasi tugatiladi, ${attending} tasiga qatnaydi. `, `Курсы: завершить — ${stopped.size}, будет ходить — ${attending}. `)
      : ''
    const examsText = exams.length
      ? tr(`Tekshiruvlar: ${dropped.length} tasi bekor qilinadi, ${exams.length - dropped.length} tasi hisobda qoladi. `, `Обследования: отменить — ${dropped.length}, останется в счёте — ${exams.length - dropped.length}. `)
      : ''
    const ok = await confirmDialog(
      tr('Bemorni chiqarasizmi?', 'Выписать пациента?'),
      coursesText + examsText + tr(`Faol tayinlovlar (${activeRx}) to'xtatiladi. Hisob: ${fmtSum(bill.total)}`, `Активные назначения (${activeRx}) будут отменены. Счёт: ${fmtSum(bill.total)}`),
      tr('Chiqarish', 'Выписать'),
    )
    if (!ok) return
    // oyna faqat muvaffaqiyatda yopiladi (xato bo'lsa — run oyna ko'rsatadi)
    await run(async () => {
      await discharge(stay.id, { finalDiagnosis, outcome, stopOrders: [...stopped.keys()], cancelOrders: dropped.map((o) => o.id) })
      toast(tr('Bemor chiqarildi — hisob kassaga yuborildi', 'Пациент выписан — счёт передан в кассу'))
      onClose()
      onDone()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={DoorOpen}
      title={tr('Statsionardan chiqarish', 'Выписка из стационара')}
      subtitle={tr(`Kasallik tarixi №${stay.no} · ${stayDays(stay)} kun`, `История болезни №${stay.no} · ${stayDays(stay)} дн.`)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={DoorOpen} loading={busy} onClick={submit}>
            {tr('Chiqarish', 'Выписать')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="label">{tr('Yakuniy (klinik) tashxis', 'Заключительный клинический диагноз')}</span>
          <IcdPicker value={finalDiagnosis} onChange={setFinal} />
        </div>
        <Field label={tr('Kasallik natijasi', 'Исход заболевания')} group>
          <RadioGroup<StayOutcome> variant="chips" value={outcome} options={OUTCOMES.map((o) => ({ value: o, label: outcomeLabel(tr, o) }))} onChange={setOutcome} />
        </Field>
        {courses.length > 0 && (
          <div>
            <span className="label">{tr('Tugallanmagan massaj / fizioterapiya', 'Незавершённые массаж / физиотерапия')}</span>
            <ul className="divide-y divide-slate-100 rounded-xl border border-amber-200 bg-amber-50/40">
              {courses.map((o) => {
                const held = o.sessions?.length ?? 0
                const after = stopped.get(o.id)
                const sum = after ? (after.status === 'cancelled' ? 0 : after.total) : o.total
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1 basis-56">
                      <div className="text-sm font-medium text-slate-800">
                        {loc(o.title)}
                        <span className="text-slate-400">{tr(orderQtySuffix(o, 'uz'), orderQtySuffix(o, 'ru'))}</span>
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {tr(`${held}/${o.qty} o'tdi, ${o.qty - held} ta qoldi`, `проведено ${held}/${o.qty}, осталось ${o.qty - held}`)} · {tr('hisobga', 'в счёт')}: <b>{fmtSum(sum)}</b>
                      </div>
                    </div>
                    <RadioGroup<CourseChoice>
                      variant="chips"
                      value={choice[o.id]}
                      options={[
                        { value: 'attend', label: tr('Qatnab oladi', 'Будет ходить') },
                        { value: 'stop', label: tr('Tugatilsin', 'Завершить') },
                      ]}
                      onChange={(v) => setChoice((cur) => ({ ...cur, [o.id]: v }))}
                    />
                  </li>
                )
              })}
            </ul>
            <div className="mt-1.5 text-xs text-slate-500">
              {tr(
                "Qatnab oladi — chiqishda to'liq to'laydi va fizioterapiya ro'yxatida qoladi. Tugatilsin — faqat o'tgan seanslar uchun to'laydi va ro'yxatdan chiqadi.",
                'Будет ходить — при выписке платит полностью и остаётся в списке физиотерапии. Завершить — платит только за проведённые сеансы и уходит из списка.',
              )}
            </div>
          </div>
        )}
        {exams.length > 0 && (
          <div>
            <span className="label">{tr('Buyurilgan, lekin qilinmagan tekshiruvlar', 'Назначенные, но не выполненные обследования')}</span>
            <ul className="divide-y divide-slate-100 rounded-xl border border-amber-200 bg-amber-50/40">
              {exams.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="text-sm font-medium text-slate-800">
                      {loc(o.title)}
                      <span className="text-slate-400">{tr(orderQtySuffix(o, 'uz'), orderQtySuffix(o, 'ru'))}</span>
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {categoryLabel(tr, o.category)}, {fmtDate(o.createdAt)} · {tr('hisobga', 'в счёт')}: <b>{fmtSum(billed.has(o.id) ? 0 : o.total)}</b>
                    </div>
                  </div>
                  {canCancelOrder(o) ? (
                    <RadioGroup<ExamChoice>
                      variant="chips"
                      value={examChoice[o.id]}
                      options={[
                        { value: 'later', label: tr('Keyin qilinadi', 'Сделает позже') },
                        { value: 'cancel', label: tr('Bekor qilinsin', 'Отменить') },
                      ]}
                      onChange={(v) => setExamChoice((cur) => ({ ...cur, [o.id]: v }))}
                    />
                  ) : (
                    <span className="text-xs text-slate-500">{tr('Bajarilmoqda — hisobda qoladi', 'Выполняется — останется в счёте')}</span>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-1.5 text-xs text-slate-500">
              {tr(
                "Keyin qilinadi — chiqishda to'laydi va navbatda qoladi. Bekor qilinsin — puli olinmaydi va navbatdan chiqadi.",
                'Сделает позже — платит при выписке и остаётся в очереди. Отменить — деньги не берутся, из очереди уходит.',
              )}
            </div>
          </div>
        )}
        <div className="grid gap-2 rounded-xl bg-sky-soft/60 p-3 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs text-slate-500">{tr('Palata', 'Палата')}</div>
            <b className="tabular-nums">{fmtSum(bill.roomTotal)}</b>
          </div>
          <div>
            <div className="text-xs text-slate-500">{tr('Muolaja va tekshiruvlar', 'Процедуры и обследования')}</div>
            <b className="tabular-nums">{fmtSum(bill.ordersTotal)}</b>
          </div>
          <div>
            <div className="text-xs text-slate-500">{tr('Jami', 'Итого')}</div>
            <b className="text-brand-800 tabular-nums">{fmtSum(bill.total)}</b>
            {prepaid > 0 && (
              <div className="text-xs text-slate-500 tabular-nums">
                {tr("oldindan to'langan", 'предоплата')}: {fmtSum(prepaid)}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Stethoscope size={14} /> {tr("Chiqargandan keyin 003-shaklni chop etish mumkin.", 'После выписки можно распечатать форму 003.')}{' '}
          <Link to={`/print/stay-card/${stay.id}`} target="_blank" rel="opener" className="text-brand-600 hover:underline">
            003
          </Link>
        </div>
      </div>
    </Modal>
  )
}
