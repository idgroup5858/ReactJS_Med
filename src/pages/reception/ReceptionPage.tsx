import {
  BedDouble,
  CheckCircle2,
  ClipboardList,
  ClipboardPlus,
  DoorOpen,
  Hospital,
  ListChecks,
  Stethoscope,
  UserRoundCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useMe } from '@/app/session'
import { PatientFormModal } from '@/components/domain/PatientFormModal'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { PatientPicker } from '@/components/domain/PatientPicker'
import { itemsTotal, ServicePicker } from '@/components/domain/ServicePicker'
import { PhotoBackdrop, PhotoCardText } from '@/components/domain/StaffPhoto'
import { VisitPaymentBadge, VisitStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, PageHeader, SectionTitle, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { createOrders, createVisit, type OrderItemInput } from '@/data/actions'
import { useDb } from '@/data/db'
import { consultPrice, followUpInfo, occupancyStats, stayLocation, unpaidItems } from '@/domain/clinic'
import { todayISO } from '@/domain/dates'
import type { FollowUp } from '@/domain/followUps'
import { fmtMoney, fmtSum, fmtTime, patientName, shortName } from '@/domain/format'
import type { Order, Patient, Visit } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { showError, useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'
import { FollowUpReminder } from './followUpsUi'
import { ReadyResults } from './readyResultsUi'

type Intent = NonNullable<Visit['intent']>

/** Qabul yozildi, xizmatlar saqlanmadi — qayta yuborilganda shu qabul ham hisobga olinadi (ikkinchi marta yozilmaydi). */
interface VisitOnly {
  patientId: string
  visit: Visit
}

/** Qabul uchun kassada to'lanadigan summa (qayta ko'rik bepul yoki to'langan bo'lsa — 0). */
const visitDue = (v: Visit | undefined) => (v?.payment === 'unpaid' ? v.price : 0)

export default function ReceptionPage() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const today = todayISO()

  const patientId = params.get('patient')
  const patient = patientId ? db.patients.find((p) => p.id === patientId) : undefined

  const [formOpen, setFormOpen] = useState(false)
  const [formQuery, setFormQuery] = useState('')
  const [intent, setIntent] = useState<Intent>('ambulatory')
  // "Qayta ko'riklar" sahifasidan "Qabulga yozish": `?patient=…&doctor=…` — vrach oldindan tanlangan
  const [doctorId, setDoctorId] = useState<string | null>(() => params.get('doctor'))
  const [withServices, setWithServices] = useState(false)
  const [items, setItems] = useState<OrderItemInput[]>([])
  const [partial, setPartial] = useState<VisitOnly | null>(null)
  // qidiruv maydoni qayta ochiladi (kursor o'zi tushadi) — keyingi bemor uchun
  const [pickerKey, setPickerKey] = useState(0)
  const [queueFilter, setQueueFilter] = useState<string>('all')
  const [busy, run] = useBusy()
  const autoCashier = db.settings.autoCashier !== false

  const selectPatient = (p: Patient | null) => {
    setDoctorId(null)
    setItems([])
    setWithServices(false)
    setIntent('ambulatory')
    setPartial(null)
    const next = new URLSearchParams(params)
    if (p) next.set('patient', p.id)
    else next.delete('patient')
    next.delete('doctor')
    setParams(next, { replace: true })
  }

  /** Qayta ko'rik eslatmasidan: bemor va o'sha vrach tanlanadi (bepulmi — odatdagidek hisoblanadi). */
  const registerFollowUp = (f: FollowUp) => {
    if (!f.patient) return
    selectPatient(f.patient)
    setDoctorId(f.visit.doctorId)
  }

  const doctors = db.staff.filter((s) => s.role === 'doctor' && s.active)
  const todayVisits = useMemo(
    () => db.visits.filter((v) => v.date === today && v.status !== 'cancelled').sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [db.visits, today],
  )
  const unpaid = unpaidItems(db)
  const unpaidSum = unpaid.reduce((s, i) => s + i.amount, 0)
  const occ = occupancyStats(db)
  const waiting = todayVisits.filter((v) => v.status === 'waiting').length

  const activeStay = patient ? db.stays.find((s) => s.patientId === patient.id && s.status === 'active') : undefined
  const stayLoc = activeStay ? stayLocation(db, activeStay) : undefined

  const selectedDoctor = doctors.find((d) => d.id === doctorId)
  const fu = patient && selectedDoctor ? followUpInfo(db, patient.id, selectedDoctor.id, today) : undefined
  const doctorPrice = selectedDoctor ? (fu?.free ? 0 : consultPrice(db, selectedDoctor)) : 0
  const servicesTotal = withServices ? itemsTotal(db.services, items) : 0
  // statsionar bemorning xizmatlari chiqishda hisoblanadi
  const payNow = doctorPrice + (activeStay ? 0 : servicesTotal)
  const canSubmit = !!patient && (!!selectedDoctor || (withServices && items.length > 0))

  /**
   * Ro'yxatga olindi: to'lov bo'lsa va sozlamada yoqiq bo'lsa — kassa shu bemor bilan ochiladi (to'langach qabulxonaga
   * qaytadi); aks holda forma tozalanadi va kursor qidiruvga tushadi — keyingi bemor.
   */
  const finish = (patientId: string, visit: Visit | undefined, orders: Order[]) => {
    const toPay = visitDue(visit) + orders.filter((o) => o.billing === 'prepaid').reduce((s, o) => s + o.total, 0)
    const queue = visit ? tr(` · navbat №${visit.queueNo}`, ` · очередь №${visit.queueNo}`) : ''
    window.scrollTo({ top: 0 })
    if (toPay > 0 && autoCashier) {
      toast(tr(`Ro'yxatga olindi${queue}`, `Записано${queue}`))
      navigate(`/cashier?patient=${encodeURIComponent(patientId)}&from=reception`)
      return
    }
    toast(
      toPay > 0
        ? tr(`Ro'yxatga olindi${queue} · kassada ${fmtMoney(toPay)}`, `Записано${queue} · в кассу ${fmtMoney(toPay)}`)
        : tr(`Ro'yxatga olindi${queue} · to'lov yo'q`, `Записано${queue} · без оплаты`),
    )
    selectPatient(null)
    setPickerKey((k) => k + 1)
  }

  const submit = () => {
    if (!patient || !canSubmit) return
    void run(async () => {
      let visit: Visit | undefined
      let orders: Order[] = []
      if (selectedDoctor) {
        visit = await createVisit({ patientId: patient.id, doctorId: selectedDoctor.id, by: me.id, intent })
        // qabul yozildi: xizmatlarda xato bo'lsa, qayta bosilganda qabul ikkinchi marta yozilmasin
        setDoctorId(null)
      }
      if (withServices && items.length) {
        try {
          orders = await createOrders({ patientId: patient.id, items, by: me.id, stayId: activeStay?.id })
        } catch (error) {
          if (!visit) throw error
          // qabul yozildi, xizmatlar — yo'q: tanlangan xizmatlar joyida qoladi (qayta bosilsa — faqat ular yoziladi,
          // qabul ikkinchi marta emas; kassaga o'tishda summasi qo'shiladi)
          setPartial({ patientId: patient.id, visit })
          showError(error, tr('Qabul yozildi, lekin xizmatlar saqlanmadi — qayta bosing', 'Приём записан, но услуги не сохранены — нажмите ещё раз'))
          return
        }
      }
      // qisman natijadan keyin xizmatlar qayta yuborildi: avval yozilgan qabul ham hisobga olinadi
      finish(patient.id, visit ?? (partial?.patientId === patient.id ? partial.visit : undefined), orders)
    })
  }

  const queueTabs = [
    { id: 'all', label: tr('Hammasi', 'Все'), count: todayVisits.length },
    ...doctors.map((d) => ({ id: d.id, label: shortName(d.fullName), count: todayVisits.filter((v) => v.doctorId === d.id).length })),
  ]
  const queueRows = queueFilter === 'all' ? todayVisits : todayVisits.filter((v) => v.doctorId === queueFilter)

  return (
    <div className="space-y-5">
      <PageHeader
        icon={ClipboardPlus}
        title={tr('Qabulxona', 'Регистратура')}
        subtitle={tr("Bemorni ro'yxatga olish, vrach qabuliga yozish va xizmatlarga yo'llash", 'Регистрация пациента, запись к врачу и направление на услуги')}
        actions={
          <Button variant="secondary" icon={Wallet} onClick={() => navigate('/cashier')}>
            {tr('Kassa', 'Касса')}
            {unpaid.length > 0 && <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[11px] text-white">{unpaid.length}</span>}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={tr('Bugungi qabullar', 'Приёмов сегодня')} value={todayVisits.length} icon={Users} hint={tr(`${todayVisits.filter((v) => v.status === 'done').length} ta yakunlangan`, `завершено: ${todayVisits.filter((v) => v.status === 'done').length}`)} />
        <StatTile label={tr('Navbatda kutmoqda', 'Ожидают в очереди')} value={waiting} icon={ListChecks} accent="aqua" />
        <StatTile label={tr("Kassada to'lov kutilmoqda", 'Ожидает оплаты в кассе')} value={fmtMoney(unpaidSum)} hint={tr(`${unpaid.length} ta to'lov`, `позиций: ${unpaid.length}`)} icon={Wallet} accent="navy" />
        <StatTile label={tr("Statsionar: band / jami o'rin", 'Стационар: занято / всего')} value={`${occ.occupied} / ${occ.total}`} hint={tr(`${occ.free} ta bo'sh o'rin`, `свободно: ${occ.free}`)} icon={BedDouble} />
      </div>

      {/* qayta ko'rik: ertaga keladiganlar (bir kun oldin) va bugun hali kelmaganlar */}
      <FollowUpReminder onRegister={registerFollowUp} />

      {/* bugun tayyor bo'lgan natijalar — chop etib berish uchun */}
      <ReadyResults />

      {/* bemor tanlash */}
      <Card className="relative overflow-visible">
        <div className="absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-brand-gradient" />
        <div className="p-5">
          <SectionTitle>{tr('1. Bemorni toping yoki ro‘yxatga oling', '1. Найдите или зарегистрируйте пациента')}</SectionTitle>
          <PatientPicker
            key={pickerKey}
            autoFocus={!patient}
            onSelect={(p) => selectPatient(p)}
            onCreate={(q) => {
              setFormQuery(q)
              setFormOpen(true)
            }}
          />
        </div>
      </Card>

      {patient && (
        <Card>
          <div className="border-b border-slate-100 p-5">
            <PatientHeader
              patient={patient}
              actions={
                <Button size="sm" variant="ghost" icon={X} onClick={() => selectPatient(null)}>
                  {tr('Boshqa bemor', 'Другой пациент')}
                </Button>
              }
            />
            {activeStay && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-sky-soft px-3 py-2 text-[13px] text-brand-800">
                <Hospital size={16} />
                {tr('Bemor hozir statsionarda', 'Пациент сейчас в стационаре')}:{' '}
                <b>
                  {stayLoc?.floorNumber}-{tr('qavat', 'этаж')}, {stayLoc?.room?.number}-{tr('palata', 'палата')}, {stayLoc?.bed}-{tr("o'rin", 'койка')}
                </b>
                · {tr("xizmatlar chiqishda hisoblanadi, yo'llanma ulushi — davolovchi vrachga", 'услуги оплачиваются при выписке, доля за направление — лечащему врачу')}
                <Link to={`/stays/${activeStay.id}`} className="ml-auto font-semibold text-brand-600 hover:underline">
                  {tr('Kartani ochish', 'Открыть карту')} →
                </Link>
              </div>
            )}
          </div>

          <div className="space-y-6 p-5">
            {/* yo'nalish */}
            <div>
              <SectionTitle>{tr("2. Yo'nalish", '2. Направление')}</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { id: 'ambulatory', icon: DoorOpen, title: tr('Ambulator', 'Амбулаторно'), text: tr("Ko'rik, tekshiruv va uyda davolanish", 'Осмотр, обследование и лечение на дому') },
                    { id: 'inpatient', icon: BedDouble, title: tr('Statsionar (yotqizish uchun)', 'Стационар (на госпитализацию)'), text: tr('Vrach ko‘rigidan keyin palataga yotqiziladi', 'После осмотра врача — госпитализация в палату') },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setIntent(o.id)}
                    className={cx(
                      'flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition',
                      intent === o.id ? 'border-brand-500 bg-brand-50/70 shadow-card' : 'border-slate-200 bg-white hover:border-brand-200',
                    )}
                  >
                    <div className={cx('grid size-11 shrink-0 place-items-center rounded-xl', intent === o.id ? 'bg-brand-100 text-brand-600' : 'bg-slate-100 text-slate-500')}>
                      <o.icon size={21} />
                    </div>
                    <div>
                      <div className="font-semibold text-brand-950">{o.title}</div>
                      <div className="text-xs text-slate-500">{o.text}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* vrach */}
            <div>
              <SectionTitle>{tr('3. Vrach qabuliga yozish', '3. Запись на приём к врачу')}</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {doctors.map((d) => {
                  const info = followUpInfo(db, patient.id, d.id, today)
                  const price = info.free ? 0 : consultPrice(db, d)
                  const queue = todayVisits.filter((v) => v.doctorId === d.id && (v.status === 'waiting' || v.status === 'in_progress')).length
                  const on = doctorId === d.id
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDoctorId(on ? null : d.id)}
                      className={cx(
                        'relative flex min-h-[6.5rem] cursor-pointer overflow-hidden rounded-2xl border-2 p-3 text-left transition',
                        on ? 'border-brand-500 bg-brand-50/70 shadow-card' : 'border-slate-200 bg-white hover:border-brand-200 hover:shadow-card',
                      )}
                    >
                      <PhotoBackdrop photo={d.photo} />
                      {on && <CheckCircle2 size={22} className="absolute top-2 right-2 z-10 rounded-full bg-white text-brand-500" />}
                      <PhotoCardText photo={d.photo}>
                        <div className="truncate pr-6 text-[15px] font-semibold text-brand-950">{shortName(d.fullName)}</div>
                        <div className="truncate text-xs text-slate-500">
                          {loc(d.specialty)}
                          {d.cabinet && ` · ${tr('kabinet', 'каб.')} ${d.cabinet}`}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Badge tone={queue > 3 ? 'amber' : 'blue'}>
                            {tr('Navbatda', 'В очереди')}: {queue}
                          </Badge>
                          {info.free ? (
                            <Badge tone="violet" className="max-w-full rounded-xl! whitespace-normal!">
                              {tr(`Qayta ko'rik — bepul (${info.daysSince} kun oldin)`, `Повторный — бесплатно (${info.daysSince} дн. назад)`)}
                            </Badge>
                          ) : (
                            <span className="text-[13px] font-semibold text-brand-800 tabular-nums">{fmtSum(price)}</span>
                          )}
                        </div>
                      </PhotoCardText>
                    </button>
                  )
                })}
              </div>
              {fu && !fu.free && fu.lastPaid && (
                <div className="mt-2 text-xs text-slate-500">
                  {tr(
                    `Oxirgi pullik qabul ${fu.daysSince} kun oldin bo'lgan — bepul qayta ko'rik muddati (${db.settings.freeFollowUpDays} kun) tugagan.`,
                    `Последний платный приём был ${fu.daysSince} дн. назад — срок бесплатного повторного (${db.settings.freeFollowUpDays} дн.) истёк.`,
                  )}
                </div>
              )}
            </div>

            {/* xizmatlar */}
            <div>
              <SectionTitle
                action={
                  <Button size="sm" variant={withServices ? 'ghost' : 'soft'} icon={withServices ? X : ClipboardList} onClick={() => setWithServices((v) => !v)}>
                    {withServices ? tr('Yopish', 'Скрыть') : tr("Xizmat qo'shish", 'Добавить услуги')}
                  </Button>
                }
              >
                {tr("4. Xizmatlarga yo'llash (vrachsiz ham mumkin)", '4. Направление на услуги (можно без врача)')}
              </SectionTitle>
              {withServices ? (
                <ServicePicker value={items} onChange={setItems} />
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-3 text-[13px] text-slate-500">
                  {tr('Laboratoriya, UZI, EKG, fizioterapiya, massaj — bemor to‘g‘ridan-to‘g‘ri kelgan bo‘lsa', 'Лаборатория, УЗИ, ЭКГ, физиотерапия, массаж — если пациент пришёл напрямую')}
                </div>
              )}
            </div>

            {/* yakun */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-sky-soft p-4">
              <div className="min-w-0 flex-1 space-y-0.5 text-[13px] text-slate-600">
                {selectedDoctor && (
                  <div>
                    {tr("Vrach ko'rigi", 'Приём врача')}: <b className="text-brand-900">{shortName(selectedDoctor.fullName)}</b> —{' '}
                    {fu?.free ? tr('bepul', 'бесплатно') : fmtSum(doctorPrice)}
                  </div>
                )}
                {withServices && items.length > 0 && (
                  <div>
                    {tr('Xizmatlar', 'Услуги')}: {items.length} — {fmtSum(servicesTotal)}
                    {activeStay && <span className="ml-1 text-brand-700">({tr('statsionar hisobiga', 'в счёт стационара')})</span>}
                  </div>
                )}
                {!selectedDoctor && !(withServices && items.length) && <div>{tr('Vrach yoki xizmat tanlang', 'Выберите врача или услуги')}</div>}
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">{tr("Kassada to'lanadi", 'К оплате в кассе')}</div>
                <div className="text-2xl font-bold text-brand-900 tabular-nums">{fmtSum(payNow)}</div>
              </div>
              <Button variant="primary" size="lg" icon={UserRoundCheck} disabled={!canSubmit} loading={busy} onClick={submit}>
                {tr("Ro'yxatga olish", 'Записать')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* bugungi navbat */}
      <Card>
        <CardHeader icon={Stethoscope} title={tr('Bugungi navbat', 'Очередь на сегодня')} subtitle={tr('Barcha vrachlar bo‘yicha', 'По всем врачам')} band />
        <div className="border-b border-slate-100 px-5 py-3">
          <Tabs items={queueTabs} value={queueFilter} onChange={setQueueFilter} size="sm" />
        </div>
        {queueRows.length === 0 ? (
          <EmptyState icon={Users} title={tr('Bugun hali qabul yo‘q', 'Сегодня ещё нет приёмов')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-14">№</th>
                  <th>{tr('Bemor', 'Пациент')}</th>
                  <th>{tr('Vrach', 'Врач')}</th>
                  <th>{tr('Vaqt', 'Время')}</th>
                  <th>{tr("Yo'nalish", 'Направление')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                </tr>
              </thead>
              <tbody>
                {queueRows.map((v) => {
                  const p = db.patients.find((x) => x.id === v.patientId)
                  const d = db.staff.find((x) => x.id === v.doctorId)
                  return (
                    <tr key={v.id}>
                      <td>
                        <span className="grid size-8 place-items-center rounded-lg bg-brand-50 font-bold text-brand-700 tabular-nums">{v.queueNo}</span>
                      </td>
                      <td>
                        {p ? (
                          <Link to={`/patients/${p.id}`} className="font-medium text-slate-800 hover:text-brand-600">
                            {patientName(p)}
                          </Link>
                        ) : (
                          '—'
                        )}
                        <div className="text-xs text-slate-400">№ {p?.cardNo}</div>
                      </td>
                      <td>
                        <div className="text-slate-700">{shortName(d?.fullName)}</div>
                        <div className="text-xs text-slate-400">{loc(d?.specialty)}</div>
                      </td>
                      <td className="text-slate-600 tabular-nums">{fmtTime(v.createdAt)}</td>
                      <td>{v.intent === 'inpatient' ? <Badge tone="navy" icon={BedDouble}>{tr('Statsionar', 'Стационар')}</Badge> : <Badge tone="gray">{tr('Ambulator', 'Амбулаторно')}</Badge>}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          <VisitStatusBadge status={v.status} />
                          <VisitPaymentBadge visit={v} />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <PatientFormModal open={formOpen} onClose={() => setFormOpen(false)} initialQuery={formQuery} onSaved={(p) => selectPatient(p)} />
    </div>
  )
}
