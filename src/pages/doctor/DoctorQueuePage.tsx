import { BedDouble, CalendarDays, CheckCircle2, Clock, Eye, Gift, Hourglass, Play, RotateCcw, Stethoscope, Users, Wallet } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useState } from 'react'
import { useMe } from '@/app/session'
import { VisitPaymentBadge, VisitStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState, PageHeader, StatTile } from '@/components/ui/misc'
import { cx } from '@/components/ui/cx'
import { startVisit } from '@/data/actions'
import { useDb } from '@/data/db'
import { addDays, ageYears, todayISO } from '@/domain/dates'
import { fmtDateLong, fmtTime, patientName } from '@/domain/format'
import { ageLabel } from '@/domain/labels'
import type { ID, Visit } from '@/domain/types'
import { useLang, useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'

export default function DoctorQueuePage() {
  const tr = useTr()
  const loc = useLoc()
  const lang = useLang()
  const me = useMe()
  const db = useDb()
  const navigate = useNavigate()
  const [date, setDate] = useState(todayISO())
  const isToday = date === todayISO()
  const [busy, run] = useBusy()
  // qaysi bemorda "boshlash" bosilgan — spinner o'sha tugmada
  const [startingId, setStartingId] = useState<ID>()

  const visits = db.visits.filter((v) => v.doctorId === me.id && v.date === date && v.status !== 'cancelled').sort((a, b) => a.queueNo - b.queueNo)
  const waiting = visits.filter((v) => v.status === 'waiting')
  const inProgress = visits.filter((v) => v.status === 'in_progress')
  const done = visits.filter((v) => v.status === 'done')
  const freeFollowUps = visits.filter((v) => v.followUp && v.payment === 'free')
  const myInpatients = db.stays.filter((s) => s.status === 'active' && s.doctorId === me.id).length
  const next = waiting.find((v) => v.payment !== 'unpaid')
  const highlight = inProgress[0] ?? next

  /** Kutayotgan qabul — server boshlagach (javob qo'llangach) qabul sahifasiga; jarayondagisi — darhol. */
  const begin = (v: Visit) =>
    run(async () => {
      setStartingId(v.id)
      if (v.status === 'waiting') await startVisit(v.id)
      navigate(`/doctor/visit/${v.id}`)
    })

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Stethoscope}
        title={tr('Qabul navbati', 'Очередь приёма')}
        subtitle={`${me.fullName}${me.specialty ? ` · ${loc(me.specialty)}` : ''}${me.cabinet ? ` · ${tr(`${me.cabinet}-xona`, `каб. ${me.cabinet}`)}` : ''}`}
        actions={
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setDate(addDays(date, -1))}>
              ‹
            </Button>
            <label className="relative">
              <CalendarDays size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-brand-500" />
              <input type="date" className="input input-sm w-40 pl-8" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
            </label>
            <Button size="sm" variant="ghost" onClick={() => setDate(addDays(date, 1))}>
              ›
            </Button>
            {!isToday && (
              <Button size="sm" variant="soft" icon={RotateCcw} onClick={() => setDate(todayISO())}>
                {tr('Bugun', 'Сегодня')}
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={tr('Navbatda', 'В очереди')} value={waiting.length} hint={inProgress.length ? tr(`${inProgress.length} ta qabulda`, `${inProgress.length} на приёме`) : undefined} icon={Hourglass} />
        <StatTile label={tr('Qabul qilindi', 'Принято')} value={done.length} hint={tr(`jami ${visits.length} ta`, `всего ${visits.length}`)} icon={CheckCircle2} accent="aqua" />
        <StatTile
          label={tr('Statsionardagi bemorlarim', 'Мои стационарные')}
          value={myInpatients}
          icon={BedDouble}
          accent="navy"
          hint={
            <button type="button" className="cursor-pointer font-medium text-brand-600 hover:underline" onClick={() => navigate('/doctor/inpatients')}>
              {tr("Ko'rish →", 'Открыть →')}
            </button>
          }
        />
        <StatTile label={tr("Bepul qayta ko'riklar", 'Бесплатные повторные')} value={freeFollowUps.length} hint={tr(`${db.settings.freeFollowUpDays} kun ichida`, `в течение ${db.settings.freeFollowUpDays} дн.`)} icon={Gift} accent="amber" />
      </div>

      <Card>
        <CardHeader
          band
          icon={Users}
          title={fmtDateLong(date, lang, true)}
          subtitle={tr('Bemorlar navbat raqami bo‘yicha', 'Пациенты по номеру очереди')}
          actions={
            next &&
            isToday &&
            !inProgress.length && (
              <Button variant="primary" icon={Play} loading={busy && startingId === next.id} disabled={busy} onClick={() => void begin(next)}>
                {tr(`Keyingi: №${next.queueNo}`, `Следующий: №${next.queueNo}`)}
              </Button>
            )
          }
        />
        <CardBody className="p-0">
          {!visits.length ? (
            <EmptyState icon={Users} title={tr("Bu kunda bemor yo'q", 'Нет пациентов на эту дату')} text={tr('Qabulxona bemorni sizga yo‘naltirganda shu yerda paydo bo‘ladi', 'Пациенты появятся здесь после направления из регистратуры')} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {visits.map((v) => {
                const p = db.patients.find((x) => x.id === v.patientId)
                const isHi = highlight?.id === v.id
                const unpaid = v.payment === 'unpaid'
                return (
                  <li key={v.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3.5 transition sm:gap-x-4 sm:px-5', isHi ? 'bg-sky-soft/70' : 'hover:bg-slate-50/70', v.status === 'done' && 'opacity-75')}>
                    <div
                      className={cx(
                        'relative grid size-11 shrink-0 place-items-center rounded-2xl text-lg font-bold tabular-nums sm:size-12',
                        isHi ? 'bg-brand-100 text-brand-700 ring-2 ring-brand-400' : v.status === 'done' ? 'bg-slate-100 text-slate-400' : 'bg-sky-soft text-brand-700',
                      )}
                    >
                      {v.queueNo}
                      {isHi && v.status === 'in_progress' && <span className="pulse-ring absolute -top-0.5 -right-0.5 size-3 rounded-full bg-aqua-400" />}
                    </div>
                    <div className="min-w-0 flex-1 basis-56">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="min-w-0 font-semibold text-brand-950">{p ? patientName(p) : '—'}</span>
                        {p && (
                          <span className="text-xs text-slate-500">
                            {ageLabel(tr, ageYears(p.birthDate))} · №{p.cardNo}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400 tabular-nums">
                          <Clock size={12} /> {fmtTime(v.createdAt)}
                        </span>
                        <VisitStatusBadge status={v.status} />
                        <VisitPaymentBadge visit={v} />
                        {v.followUp && <Badge tone="aqua">{tr("Qayta ko'rik", 'Повторный')}</Badge>}
                        {v.intent === 'inpatient' && (
                          <Badge tone="violet" icon={BedDouble}>
                            {tr('Statsionar uchun', 'Для стационара')}
                          </Badge>
                        )}
                        {v.stayId && <Badge tone="navy">{tr('Yotqizilgan', 'Госпитализирован')}</Badge>}
                        {p?.allergies && <Badge tone="red">{tr('Allergiya', 'Аллергия')}</Badge>}
                      </div>
                    </div>
                    {/* telefonda — ism ostida, to'liq kenglikda (raqam kengligicha chekinib) */}
                    <div className="flex w-full shrink-0 flex-col items-stretch gap-1 pl-14 sm:w-auto sm:items-end sm:pl-0 [&>button]:justify-center">
                      {v.status === 'waiting' ? (
                        unpaid ? (
                          <>
                            <Button size="sm" variant="secondary" icon={Wallet} disabled>
                              {tr("To'lov kutilmoqda", 'Ожидает оплаты')}
                            </Button>
                            <span className="text-[11px] text-amber-600">{tr("Bemor avval kassada to'lashi kerak", 'Сначала оплата в кассе')}</span>
                          </>
                        ) : (
                          <Button size="sm" variant={isHi ? 'primary' : 'secondary'} icon={Play} loading={busy && startingId === v.id} disabled={busy} onClick={() => void begin(v)}>
                            {tr('Qabulni boshlash', 'Начать приём')}
                          </Button>
                        )
                      ) : v.status === 'in_progress' ? (
                        <Button size="sm" variant="primary" icon={Play} disabled={busy} onClick={() => void begin(v)}>
                          {tr('Davom ettirish', 'Продолжить')}
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" icon={Eye} onClick={() => navigate(`/doctor/visit/${v.id}`)}>
                          {tr("Ko'rish", 'Открыть')}
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
