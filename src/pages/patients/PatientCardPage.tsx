import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BedDouble,
  BookOpenText,
  ClipboardPlus,
  FileText,
  FlaskConical,
  History,
  LogIn,
  LogOut,
  Pencil,
  Pill,
  Printer,
  Receipt,
  Stethoscope,
  UserX,
  Wallet,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMe } from '@/app/session'
import { mainDiagnosis, useDxText } from '@/components/domain/diagnosis'
import { PatientFormModal } from '@/components/domain/PatientFormModal'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { ResultActions } from '@/components/domain/ResultView'
import { VisitActions } from '@/components/domain/VisitView'
import { OrderStatusBadge, VisitPaymentBadge, VisitStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, InfoRow, PageHeader, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { rxEndDate, stayBill, stayLocation, unpaidItems } from '@/domain/clinic'
import { todayISO } from '@/domain/dates'
import { fmtDate, fmtDateTime, fmtMoney, shortName } from '@/domain/format'
import { categoryLabel, outcomeLabel, patientSourceLabel, paymentMethodText, routeShort } from '@/domain/labels'
import type { Diagnosis, ISODateTime } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useOrderLabel } from '@/pages/reception/billing'

type Tab = 'timeline' | 'visits' | 'orders' | 'stays' | 'rx' | 'payments'

function PrintLink({ href, children, title }: { href: string; children?: ReactNode; title?: string }) {
  return (
    // rel="opener" — yangi tab'ga sessiya (sessionStorage) o'tsin
    <a
      href={href}
      target="_blank"
      rel="opener"
      title={title}
      className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
      onClick={(e) => e.stopPropagation()}
    >
      <Printer size={14} />
      {children}
    </a>
  )
}

function DxChips({ list, max = 3 }: { list: Diagnosis[] | undefined; max?: number }) {
  const dxText = useDxText()
  if (!list?.length) return <span className="text-slate-400">—</span>
  return (
    <div className="flex flex-wrap gap-1">
      {list.slice(0, max).map((d, i) => (
        <span key={i} className={cx('inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px]', d.kind === 'main' ? 'bg-brand-50 text-brand-800' : 'bg-slate-100 text-slate-600')}>
          {d.code && <b className="tabular-nums">{d.code}</b>}
          <span className="truncate">{dxText(d)}</span>
        </span>
      ))}
      {list.length > max && <span className="text-xs text-slate-400">+{list.length - max}</span>}
    </div>
  )
}

export default function PatientCardPage() {
  const { id } = useParams()
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const navigate = useNavigate()
  const orderLabel = useOrderLabel()
  const dxText = useDxText()
  const dxLine = (d: Diagnosis) => (d.code ? `${d.code} — ${dxText(d)}` : dxText(d))
  const [tab, setTab] = useState<Tab>('timeline')
  const [editOpen, setEditOpen] = useState(false)

  const patient = db.patients.find((p) => p.id === id)
  if (!patient) {
    return (
      <Card>
        <EmptyState
          icon={UserX}
          title={tr('Bemor topilmadi', 'Пациент не найден')}
          action={
            <Button variant="secondary" onClick={() => navigate('/patients')}>
              {tr("Bemorlar ro'yxati", 'Список пациентов')}
            </Button>
          }
        />
      </Card>
    )
  }

  const isDoctor = me.role === 'doctor'
  const isFront = me.role === 'reception' || me.role === 'admin'
  const canOpenVisit = me.role === 'doctor' || me.role === 'admin'

  const visits = db.visits.filter((v) => v.patientId === patient.id && v.status !== 'cancelled').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const orders = db.orders.filter((o) => o.patientId === patient.id && o.status !== 'cancelled').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const stays = db.stays.filter((s) => s.patientId === patient.id).sort((a, b) => b.admittedAt.localeCompare(a.admittedAt))
  const rxList = db.prescriptions.filter((r) => r.patientId === patient.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const payments = db.payments.filter((p) => p.patientId === patient.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const unpaid = unpaidItems(db).filter((i) => i.patientId === patient.id)
  const activeStay = stays.find((s) => s.status === 'active')
  const paidTotal = payments.reduce((s, p) => s + p.amount, 0)
  const today = todayISO()
  const activeRx = rxList.filter((r) => r.status === 'active' && rxEndDate(r) >= today)

  // barcha tashxislar (takrorlanmas, eng yangisi birinchi)
  const dxSeen = new Set<string>()
  const allDx: Diagnosis[] = []
  for (const list of [...visits.map((v) => v.diagnoses), ...stays.map((s) => s.finalDiagnosis ?? s.admissionDiagnosis)])
    for (const d of list ?? []) {
      const key = (d.code ?? d.text).toLowerCase()
      if (dxSeen.has(key)) continue
      dxSeen.add(key)
      allDx.push(d)
    }

  // ─────────── xronologiya ───────────
  interface Ev {
    key: string
    at: ISODateTime
    icon: LucideIcon
    tone: string
    title: ReactNode
    sub?: ReactNode
    side?: ReactNode
  }
  const events: Ev[] = []
  for (const v of visits) {
    const d = db.staff.find((s) => s.id === v.doctorId)
    events.push({
      key: `v${v.id}`,
      at: v.createdAt,
      icon: Stethoscope,
      tone: 'bg-brand-100 text-brand-700',
      title: (
        <>
          {tr("Vrach ko'rigi", 'Приём врача')} — {shortName(d?.fullName)} <span className="font-normal text-slate-500">· {loc(d?.specialty)}</span>
        </>
      ),
      sub: v.diagnoses.length ? <DxChips list={v.diagnoses} /> : v.complaints,
      side: (
        <>
          <VisitStatusBadge status={v.status} />
          <VisitActions visit={v} />
        </>
      ),
    })
  }
  for (const o of orders) {
    events.push({
      key: `o${o.id}`,
      at: o.createdAt,
      icon: o.category === 'physio' || o.category === 'massage' ? Activity : FlaskConical,
      tone: 'bg-sky-soft text-brand-600',
      title: orderLabel(o),
      sub: (
        <>
          {categoryLabel(tr, o.category)}
          {o.stayId && ` · ${tr('statsionar hisobiga', 'в счёт стационара')}`}
        </>
      ),
      side: (
        <>
          <OrderStatusBadge status={o.status} />
          <ResultActions order={o} />
        </>
      ),
    })
  }
  for (const s of stays) {
    events.push({
      key: `si${s.id}`,
      at: s.admittedAt,
      icon: LogIn,
      tone: 'bg-brand-200/60 text-brand-800',
      title: tr(`Statsionarga yotqizildi (tarix № ${s.no})`, `Госпитализирован (история № ${s.no})`),
      sub: <DxChips list={s.admissionDiagnosis} />,
      side: (
        <Link to={`/stays/${s.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
          {tr('Karta', 'Карта')} →
        </Link>
      ),
    })
    if (s.dischargedAt)
      events.push({
        key: `so${s.id}`,
        at: s.dischargedAt,
        icon: LogOut,
        tone: 'bg-aqua-100 text-aqua-700',
        title: tr('Statsionardan chiqarildi', 'Выписан из стационара'),
        sub: s.outcome ? outcomeLabel(tr, s.outcome) : undefined,
        side: s.settled ? <Badge tone="aqua">{tr("Hisob to'langan", 'Счёт оплачен')}</Badge> : !isDoctor ? <Badge tone="amber">{tr('Hisob-kitob kutilmoqda', 'Ожидает расчёта')}</Badge> : undefined,
      })
  }
  if (!isDoctor)
    for (const p of payments)
      events.push({
        key: `p${p.id}`,
        at: p.createdAt,
        icon: Wallet,
        tone: 'bg-slate-100 text-slate-500',
        title: tr(`To'lov · chek № ${p.no}`, `Оплата · чек № ${p.no}`),
        sub: `${paymentMethodText(tr, p)} · ${fmtMoney(p.amount)}${p.discount ? ` · ${tr("chegirma", "скидка")} −${fmtMoney(p.discount.amount)}` : ""}`,
        side: <PrintLink href={p.stayId ? `/print/stay-bill/${p.stayId}` : `/print/receipt/${p.id}`}>{tr('Chek', 'Чек')}</PrintLink>,
      })
  events.sort((a, b) => b.at.localeCompare(a.at))

  const tabs = [
    { id: 'timeline' as const, label: tr('Xronologiya', 'Хронология'), icon: History, count: events.length },
    { id: 'visits' as const, label: tr('Qabullar', 'Приёмы'), icon: Stethoscope, count: visits.length },
    { id: 'orders' as const, label: tr('Tahlil va tekshiruvlar', 'Анализы и обследования'), icon: FlaskConical, count: orders.length },
    { id: 'stays' as const, label: tr('Statsionar', 'Стационар'), icon: BedDouble, count: stays.length },
    { id: 'rx' as const, label: tr('Retseptlar', 'Назначения'), icon: Pill, count: rxList.length },
    ...(isDoctor ? [] : [{ id: 'payments' as const, label: tr("To'lovlar", 'Оплаты'), icon: Receipt, count: payments.length }]),
  ]

  // ambulator retseptlar — qabul bo'yicha guruh
  const rxGroups = new Map<string, typeof rxList>()
  for (const r of rxList) {
    const key = r.stayId ? `stay:${r.stayId}` : r.visitId ? `visit:${r.visitId}` : `rx:${r.id}`
    rxGroups.set(key, [...(rxGroups.get(key) ?? []), r])
  }

  return (
    <div className="space-y-5">
      <PageHeader
        className="mb-0"
        icon={BookOpenText}
        title={tr('Elektron kasallik tarixi', 'Электронная история болезни')}
        subtitle={tr(
          `Karta № ${patient.cardNo} · barcha qabullar, tashxislar, tahlil natijalari va statsionar davrlari`,
          `Карта № ${patient.cardNo} · все приёмы, диагнозы, результаты анализов и госпитализации`,
        )}
        actions={
          <Button variant="secondary" icon={Printer} onClick={() => window.open(`/print/history/${patient.id}`, '_blank')}>
            {tr('Kasallik tarixini chop etish', 'Печать истории болезни')}
          </Button>
        }
      />
      <Card className="relative">
        <div className="absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-brand-gradient" />
        <div className="p-5">
          <PatientHeader
            patient={patient}
            link={false}
            actions={
              <>
                {activeStay && (
                  <Button variant="secondary" icon={BedDouble} onClick={() => navigate(`/stays/${activeStay.id}`)}>
                    {tr('Statsionar kartasi', 'Карта стационара')}
                  </Button>
                )}
                {isFront && (
                  <>
                    <Button variant="ghost" icon={Pencil} onClick={() => setEditOpen(true)}>
                      {tr('Tahrirlash', 'Изменить')}
                    </Button>
                    {unpaid.length > 0 && (
                      <Button variant="secondary" icon={Wallet} onClick={() => navigate(`/cashier?patient=${patient.id}`)}>
                        {tr(`Kassa · ${fmtMoney(unpaid.reduce((s, i) => s + i.amount, 0))}`, `Касса · ${fmtMoney(unpaid.reduce((s, i) => s + i.amount, 0))}`)}
                      </Button>
                    )}
                    <Button variant="primary" icon={ClipboardPlus} onClick={() => navigate(`/reception?patient=${patient.id}`)}>
                      {tr('Qabulga yozish', 'Записать на приём')}
                    </Button>
                  </>
                )}
              </>
            }
          />
          {activeStay && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-sky-soft px-3 py-2 text-[13px] text-brand-800">
              <BedDouble size={16} />
              {(() => {
                const l = stayLocation(db, activeStay)
                return tr(
                  `Hozir statsionarda: ${l.floorNumber}-qavat, ${l.room?.number}-palata, ${l.bed}-o'rin · ${fmtDate(activeStay.admittedAt)} dan`,
                  `Сейчас в стационаре: ${l.floorNumber} этаж, палата ${l.room?.number}, койка ${l.bed} · с ${fmtDate(activeStay.admittedAt)}`,
                )
              })()}
            </div>
          )}
        </div>
        <div className="grid gap-x-8 border-t border-slate-100 px-5 py-3 sm:grid-cols-2 lg:grid-cols-5">
          <InfoRow label={tr('Manzil', 'Адрес')}>{patient.address || '—'}</InfoRow>
          <InfoRow label={tr('Ish joyi', 'Место работы')}>{patient.workplace || '—'}</InfoRow>
          <InfoRow label={tr("Ro'yxatga olingan", 'Зарегистрирован')}>{fmtDate(patient.createdAt)}</InfoRow>
          <InfoRow label={tr('Qayerdan bilib keldi', 'Откуда узнал')}>
            {patient.source ? [patientSourceLabel(tr, patient.source), patient.sourceNote].filter(Boolean).join(' — ') : '—'}
          </InfoRow>
          <InfoRow label={tr('Izoh', 'Примечание')}>{patient.note || '—'}</InfoRow>
        </div>
        {allDx.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-5 py-3">
            <span className="mr-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{tr('Tashxislar', 'Диагнозы')}:</span>
            {allDx.slice(0, 8).map((d, i) => (
              <Badge key={i} tone={i === 0 ? 'blue' : 'gray'}>
                {dxLine(d)}
              </Badge>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={tr('Qabullar', 'Приёмы')} value={visits.length} hint={visits[0] ? tr(`oxirgisi ${fmtDate(visits[0].date)}`, `последний ${fmtDate(visits[0].date)}`) : undefined} icon={Stethoscope} />
        <StatTile label={tr('Tahlil va tekshiruvlar', 'Анализы и обследования')} value={orders.length} hint={tr(`${orders.filter((o) => o.status === 'done').length} ta tayyor`, `готово: ${orders.filter((o) => o.status === 'done').length}`)} icon={FlaskConical} accent="aqua" />
        <StatTile label={tr('Statsionar', 'Стационар')} value={stays.length} hint={activeStay ? tr('hozir yotibdi', 'сейчас в стационаре') : undefined} icon={BedDouble} accent="navy" />
        {isDoctor ? (
          <StatTile label={tr('Faol tayinlovlar', 'Активные назначения')} value={activeRx.length} icon={Pill} accent="amber" />
        ) : (
          <StatTile
            label={tr("To'langan jami", 'Оплачено всего')}
            value={fmtMoney(paidTotal)}
            hint={unpaid.length ? tr(`kutilmoqda: ${fmtMoney(unpaid.reduce((s, i) => s + i.amount, 0))}`, `ожидает: ${fmtMoney(unpaid.reduce((s, i) => s + i.amount, 0))}`) : undefined}
            icon={Wallet}
            accent="amber"
          />
        )}
      </div>

      <Tabs items={tabs} value={tab} onChange={setTab} />

      <Card className="overflow-hidden">
        {tab === 'timeline' &&
          (events.length === 0 ? (
            <EmptyState icon={History} title={tr("Hali ma'lumot yo'q", 'Пока нет данных')} />
          ) : (
            <ol className="relative p-5">
              {events.map((e, i) => (
                <li key={e.key} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < events.length - 1 && <span className="absolute top-9 bottom-0 left-[17px] w-px bg-slate-200" />}
                  <div className={cx('z-[1] grid size-9 shrink-0 place-items-center rounded-xl', e.tone)}>
                    <e.icon size={17} />
                  </div>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold text-slate-800">{e.title}</div>
                        {e.sub && <div className="mt-0.5 text-[13px] text-slate-500">{e.sub}</div>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">{e.side}</div>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400 tabular-nums">{fmtDateTime(e.at)}</div>
                  </div>
                </li>
              ))}
            </ol>
          ))}

        {tab === 'visits' &&
          (visits.length === 0 ? (
            <EmptyState icon={Stethoscope} title={tr("Qabullar yo'q", 'Нет приёмов')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Sana', 'Дата')}</th>
                    <th>{tr('Vrach', 'Врач')}</th>
                    <th>{tr('Tashxis', 'Диагноз')}</th>
                    <th>{tr('Holat', 'Статус')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visits.map((v) => {
                    const d = db.staff.find((s) => s.id === v.doctorId)
                    return (
                      <tr key={v.id}>
                        <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">
                          {fmtDate(v.date)}
                          <div className="text-xs text-slate-400">
                            {tr('navbat', 'очередь')} №{v.queueNo}
                          </div>
                        </td>
                        <td>
                          <div className="text-slate-800">{shortName(d?.fullName)}</div>
                          <div className="text-xs text-slate-400">{loc(d?.specialty)}</div>
                        </td>
                        <td className="max-w-[360px]">
                          <DxChips list={v.diagnoses} />
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            <VisitStatusBadge status={v.status} />
                            {!isDoctor && <VisitPaymentBadge visit={v} />}
                            {v.followUp && <Badge tone="violet">{tr("Qayta ko'rik", 'Повторный')}</Badge>}
                          </div>
                        </td>
                        <td>
                          <div className="flex justify-end gap-1">
                            {canOpenVisit && (
                              <Link to={`/doctor/visit/${v.id}`} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                                <FileText size={14} /> {tr('Ochish', 'Открыть')}
                              </Link>
                            )}
                            <VisitActions visit={v} />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {tab === 'orders' &&
          (orders.length === 0 ? (
            <EmptyState icon={FlaskConical} title={tr("Yo'llanmalar yo'q", 'Нет направлений')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>№</th>
                    <th>{tr('Sana', 'Дата')}</th>
                    <th>{tr('Xizmat', 'Услуга')}</th>
                    <th>{tr("Yo'llagan", 'Направил')}</th>
                    <th>{tr('Holat', 'Статус')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => {
                    const by = db.staff.find((s) => s.id === o.orderedBy)
                    const course = o.category === 'physio' || o.category === 'massage'
                    return (
                      <tr key={o.id}>
                        <td className="font-semibold text-brand-800 tabular-nums">{o.no}</td>
                        <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">{fmtDate(o.createdAt)}</td>
                        <td>
                          <div className="font-medium text-slate-800">{orderLabel(o)}</div>
                          <div className="text-xs text-slate-400">
                            {categoryLabel(tr, o.category)}
                            {o.stayId && ` · ${tr('statsionar', 'стационар')}`}
                          </div>
                        </td>
                        <td className="text-[13px] text-slate-600">{shortName(by?.fullName)}</td>
                        <td>
                          <div className="flex flex-wrap items-center gap-1">
                            <OrderStatusBadge status={o.status} />
                            {course && (
                              <Badge tone="gray">
                                {tr('seans', 'сеанс')} {o.sessions?.length ?? 0}/{o.qty}
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <ResultActions order={o} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {tab === 'stays' &&
          (stays.length === 0 ? (
            <EmptyState icon={BedDouble} title={tr('Statsionarda yotmagan', 'Не госпитализировался')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Tarix №', '№ истории')}</th>
                    <th>{tr('Muddat', 'Период')}</th>
                    <th>{tr('Vrach', 'Врач')}</th>
                    <th>{tr('Tashxis', 'Диагноз')}</th>
                    <th>{tr('Natija', 'Исход')}</th>
                    {!isDoctor && <th className="text-right">{tr('Hisob', 'Счёт')}</th>}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {stays.map((s) => {
                    const d = db.staff.find((x) => x.id === s.doctorId)
                    const bill = stayBill(db, s)
                    const dx = mainDiagnosis(s.finalDiagnosis?.length ? s.finalDiagnosis : s.admissionDiagnosis)
                    return (
                      <tr key={s.id}>
                        <td className="font-semibold text-brand-800 tabular-nums">№ {s.no}</td>
                        <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">
                          {fmtDate(s.admittedAt)} — {s.dischargedAt ? fmtDate(s.dischargedAt) : tr('hozir', 'сейчас')}
                          <div className="text-xs text-slate-400">{tr(`${bill.days} kun`, `${bill.days} дн.`)}</div>
                        </td>
                        <td className="text-[13px] text-slate-700">{shortName(d?.fullName)}</td>
                        <td className="max-w-[300px] truncate text-[13px] text-slate-700">{dx ? dxLine(dx) : '—'}</td>
                        <td>
                          {s.status === 'active' ? (
                            <Badge tone="blue" icon={BedDouble}>
                              {tr('Yotibdi', 'В стационаре')}
                            </Badge>
                          ) : (
                            <span className="text-[13px] text-slate-600">{s.outcome ? outcomeLabel(tr, s.outcome) : '—'}</span>
                          )}
                        </td>
                        {!isDoctor && (
                          <td className="text-right whitespace-nowrap">
                            <div className="font-semibold text-brand-900 tabular-nums">{fmtMoney(bill.total)}</div>
                            {s.status === 'discharged' &&
                              (s.settled ? <Badge tone="aqua">{tr("To'langan", 'Оплачен')}</Badge> : <Badge tone="amber">{tr('Kutilmoqda', 'Ожидает')}</Badge>)}
                          </td>
                        )}
                        <td>
                          <div className="flex justify-end gap-1">
                            <Link to={`/stays/${s.id}`} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                              <FileText size={14} /> {tr('Karta', 'Карта')}
                            </Link>
                            <PrintLink href={`/print/stay-card/${s.id}`} title={tr('Statsionar karta (003-shakl)', 'Карта стационарного больного (ф. 003)')} />
                            {!isDoctor && s.settled && <PrintLink href={`/print/stay-bill/${s.id}`}>{tr('Hisob', 'Счёт')}</PrintLink>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {tab === 'rx' &&
          (rxList.length === 0 ? (
            <EmptyState icon={Pill} title={tr("Tayinlovlar yo'q", 'Нет назначений')} />
          ) : (
            <div className="divide-y divide-slate-100">
              {[...rxGroups.entries()].map(([key, list]) => {
                const first = list[0]
                const d = db.staff.find((s) => s.id === first.doctorId)
                const isStay = key.startsWith('stay:')
                const visitId = key.startsWith('visit:') ? key.slice(6) : undefined
                return (
                  <div key={key} className="p-5">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge tone={isStay ? 'navy' : 'blue'} icon={isStay ? BedDouble : Stethoscope}>
                        {isStay ? tr('Statsionar', 'Стационар') : tr('Ambulator', 'Амбулаторно')}
                      </Badge>
                      <span className="text-[13px] text-slate-600">
                        {fmtDate(first.createdAt)} · {shortName(d?.fullName)}
                      </span>
                      <div className="flex-1" />
                      {visitId && <PrintLink href={`/print/recipe/${visitId}`}>{tr('Retsept', 'Рецепт')}</PrintLink>}
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      {list.map((r) => {
                        const over = r.status === 'stopped' || rxEndDate(r) < today
                        return (
                          <div key={r.id} className={cx('rounded-xl border px-3 py-2', over ? 'border-slate-200 bg-slate-50/70' : 'border-brand-100 bg-brand-50/40')}>
                            <div className="flex items-center gap-2">
                              <Pill size={15} className={over ? 'text-slate-400' : 'text-brand-500'} />
                              <span className="font-semibold text-slate-800">{r.drug}</span>
                              <span className="text-[13px] text-slate-600">{r.dose}</span>
                              <div className="flex-1" />
                              {r.status === 'stopped' ? (
                                <Badge tone="gray">{tr("To'xtatilgan", 'Отменено')}</Badge>
                              ) : over ? (
                                <Badge tone="aqua">{tr('Tugagan', 'Завершено')}</Badge>
                              ) : (
                                <Badge tone="blue">{tr('Faol', 'Активно')}</Badge>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              {routeShort(tr, r.route)} · {r.times.join(', ')} · {tr(`${r.days} kun`, `${r.days} дн.`)} ({fmtDate(r.startDate)} — {fmtDate(rxEndDate(r))})
                              {r.note && ` · ${r.note}`}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}

        {tab === 'payments' &&
          !isDoctor &&
          (payments.length === 0 ? (
            <EmptyState icon={Receipt} title={tr("To'lovlar yo'q", 'Нет оплат')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Chek', 'Чек')}</th>
                    <th>{tr('Sana', 'Дата')}</th>
                    <th>{tr('Tarkibi', 'Состав')}</th>
                    <th>{tr('Usul', 'Способ')}</th>
                    <th className="text-right">{tr('Summa', 'Сумма')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="font-semibold text-brand-800 tabular-nums">№ {p.no}</td>
                      <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">{fmtDateTime(p.createdAt)}</td>
                      <td className="max-w-[420px]">
                        {p.stayId && (
                          <Badge tone="navy" icon={BedDouble} className="mb-1">
                            {tr('Statsionar yakuniy hisob', 'Итоговый расчёт стационара')}
                          </Badge>
                        )}
                        <div className="truncate text-[13px] text-slate-600">{p.lines.map((l) => loc(l.title)).join('; ')}</div>
                      </td>
                      <td className="text-[13px] text-slate-700">{paymentMethodText(tr, p)}</td>
                      <td className="text-right tabular-nums">
                        <div className="font-semibold text-brand-900">{fmtMoney(p.amount)}</div>
                        {p.discount && (
                          <div className="text-[11.5px] whitespace-nowrap text-amber-700" title={p.discount.reason}>
                            {tr("chegirma", "скидка")} −{fmtMoney(p.discount.amount)}
                          </div>
                        )}
                      </td>
                      <td className="text-right">
                        <PrintLink href={p.stayId ? `/print/stay-bill/${p.stayId}` : `/print/receipt/${p.id}`}>{tr('Chek', 'Чек')}</PrintLink>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="text-right font-semibold text-slate-600">
                      {tr('Jami', 'Итого')}
                    </td>
                    <td className="text-right font-bold text-brand-900 tabular-nums">{fmtMoney(paidTotal)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}
      </Card>

      {isFront && <PatientFormModal open={editOpen} onClose={() => setEditOpen(false)} patient={patient} />}
    </div>
  )
}
