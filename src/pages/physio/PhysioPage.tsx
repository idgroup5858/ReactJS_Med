import { Activity, BedDouble, CalendarCheck2, CheckCircle2, CircleStop, Clock, Hand, Hourglass, ListChecks, MapPin, RotateCcw, Timer, Waves } from 'lucide-react'
import { useState } from 'react'
import { useMe } from '@/app/session'
import { canReopenCourse, useCourseActions } from '@/components/domain/courseActions'
import { StoppedBadge } from '@/components/domain/CourseView'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, PageHeader, SearchInput, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { addSession, undoSession } from '@/data/actions'
import { useDb } from '@/data/db'
import { isCourseOrder } from '@/domain/clinic'
import { ageYears, dateOf, todayISO } from '@/domain/dates'
import { fmtDate, fmtTime, norm, patientName, staffName } from '@/domain/format'
import { ageLabel, sexLabel } from '@/domain/labels'
import type { Db, ID, Order } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { massageMinutes, stayPlace } from '@/pages/lab/labUtil'

type Kind = 'all' | 'physio' | 'massage'
type View = 'active' | 'today' | 'done'
/** Serverga ketayotgan amal: qaysi kursda — seans belgilash yoki oxirgisini bekor qilish. */
type SessionAct = 'mark' | 'undo'

export default function PhysioPage() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const today = todayISO()
  const isMasseur = me.role === 'physio' && !!me.specialty && /massa|масса/i.test(`${me.specialty.uz} ${me.specialty.ru}`)
  const [kind, setKind] = useState<Kind>(me.role === 'admin' ? 'all' : isMasseur ? 'massage' : 'physio')
  const [view, setView] = useState<View>('active')
  const [q, setQ] = useState('')
  const [busy, run] = useBusy()
  const course = useCourseActions()
  // spinner — bosilgan tugmada; so'rov davomida boshqa tugmalar o'chiq
  const [pending, setPending] = useState<{ id: ID; act: SessionAct }>()
  const pendingOf = (o: Order) => (busy && pending?.id === o.id ? pending.act : undefined)

  const mine = db.orders.filter((o) => isCourseOrder(o) && (kind === 'all' || o.category === kind))
  const courses = mine.filter((o) => o.status !== 'cancelled' && o.status !== 'unpaid')
  const active = courses.filter((o) => o.status === 'queued' || o.status === 'in_progress')
  const doneToday = (o: Order) => (o.sessions ?? []).filter((s) => dateOf(s.at) === today).length
  const todaySessions = courses
    .flatMap((o) => (o.sessions ?? []).map((s, i) => ({ o, s, n: i + 1 })))
    .filter((x) => dateOf(x.s.at) === today)
    .sort((a, b) => b.s.at.localeCompare(a.s.at))
  const waitingToday = active.filter((o) => doneToday(o) === 0)
  const month = today.slice(0, 7)
  // seans o'tmasdan tugatilgan kurs — bekor qilingan, lekin shu yerda ko'rinadi (xato bosilgan bo'lsa qayta ochiladi)
  const endOf = (o: Order) => o.doneAt ?? o.stopped?.at ?? ''
  const finished = mine.filter((o) => o.status === 'done' || (o.status === 'cancelled' && o.stopped)).sort((a, b) => endOf(b).localeCompare(endOf(a)))
  const finishedMonth = finished.filter((o) => o.status === 'done' && o.doneAt?.startsWith(month))

  const needle = norm(q)
  const match = (o: Order) => {
    if (!needle) return true
    const p = db.patients.find((x) => x.id === o.patientId)
    return norm(`${p ? patientName(p) : ''} ${p?.cardNo ?? ''} ${o.title.uz} ${o.title.ru} ${o.no} ${o.note ?? ''}`).includes(needle)
  }
  // bugun hali seans bo'lmaganlar oldinda, keyin eski buyurtmalar
  const activeList = active.filter(match).sort((a, b) => doneToday(a) - doneToday(b) || a.createdAt.localeCompare(b.createdAt))

  const markSession = async (o: Order) => {
    if (doneToday(o) > 0) {
      const ok = await confirmDialog(
        tr('Bugun seans allaqachon belgilangan', 'Сегодня сеанс уже отмечен'),
        tr("Shu bemorga bugun yana bitta seans qo'shilsinmi?", 'Добавить ещё один сеанс этому пациенту сегодня?'),
        tr("Ha, qo'shish", 'Да, добавить'),
      )
      if (!ok) return
    }
    const n = (o.sessions?.length ?? 0) + 1
    await run(async () => {
      setPending({ id: o.id, act: 'mark' })
      await addSession(o.id, me.id)
      toast(n >= o.qty ? tr('Kurs yakunlandi', 'Курс завершён') : tr(`${n}-seans belgilandi`, `Отмечен ${n}-й сеанс`))
    })
  }

  const undo = async (o: Order) => {
    const last = o.sessions?.[o.sessions.length - 1]
    if (!last) return
    const count = o.sessions?.length ?? 0
    const ok = await confirmDialog(
      tr("Oxirgi seans bekor qilinsinmi?", 'Отменить последний сеанс?'),
      `${fmtDate(last.at)} ${fmtTime(last.at)} — ${staffName(db.staff.find((s) => s.id === last.staffId))}`,
      tr('Bekor qilish', 'Отменить'),
      true,
    )
    if (!ok) return
    await run(async () => {
      setPending({ id: o.id, act: 'undo' })
      await undoSession(o.id, count)
    })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Waves}
        title={tr('Fizioterapiya va massaj', 'Физиотерапия и массаж')}
        subtitle={me.role === 'physio' ? `${me.fullName}${me.specialty ? ` · ${loc(me.specialty)}` : ''}` : tr('Muolaja kurslari va seanslar', 'Курсы процедур и сеансы')}
        actions={
          <Tabs<Kind>
            size="sm"
            value={kind}
            onChange={setKind}
            items={[
              { id: 'all', label: tr('Hammasi', 'Все') },
              { id: 'physio', label: tr('Fizioterapiya', 'Физиотерапия'), icon: Activity },
              { id: 'massage', label: tr('Massaj', 'Массаж'), icon: Hand },
            ]}
          />
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={tr('Faol kurslar', 'Активные курсы')} value={active.length} hint={tr(`${active.filter((o) => o.stayId).length} tasi statsionar`, `из них стационар: ${active.filter((o) => o.stayId).length}`)} icon={ListChecks} />
        <StatTile label={tr("Bugun o'tkazildi", 'Проведено сегодня')} value={todaySessions.length} hint={tr('seans', 'сеансов')} icon={CheckCircle2} accent="aqua" />
        <StatTile label={tr('Bugun kutilmoqda', 'Ожидают сегодня')} value={waitingToday.length} hint={tr('bugun seansi yo‘q kurslar', 'курсы без сеанса сегодня')} icon={Hourglass} accent="amber" />
        <StatTile label={tr('Shu oy yakunlandi', 'Завершено в этом месяце')} value={finishedMonth.length} hint={tr('kurs', 'курсов')} icon={CalendarCheck2} accent="navy" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs<View>
          value={view}
          onChange={setView}
          items={[
            { id: 'active', label: tr('Faol kurslar', 'Активные курсы'), icon: ListChecks, count: active.length },
            { id: 'today', label: tr('Bugungi seanslar', 'Сеансы сегодня'), icon: Clock, count: todaySessions.length },
            { id: 'done', label: tr('Yakunlangan', 'Завершённые'), icon: CheckCircle2 },
          ]}
        />
        <div className="flex-1" />
        <SearchInput className="w-full sm:w-72" value={q} onChange={setQ} placeholder={tr('Bemor, karta №, muolaja…', 'Пациент, № карты, процедура…')} />
      </div>

      {view === 'active' &&
        (activeList.length ? (
          <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {activeList.map((o) => (
              <CourseCard
                key={o.id}
                db={db}
                order={o}
                todayCount={doneToday(o)}
                busy={busy || course.busy}
                pending={pendingOf(o)}
                onMark={() => void markSession(o)}
                onUndo={() => void undo(o)}
                onStop={() => void course.stop(o)}
              />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState icon={ListChecks} title={tr("Faol kurs yo'q", 'Нет активных курсов')} text={tr("Vrach tayinlagan va to'langan (yoki statsionar) kurslar shu yerda chiqadi", 'Здесь появятся назначенные врачом оплаченные или стационарные курсы')} />
          </Card>
        ))}

      {view === 'today' && (
        <Card className="overflow-hidden">
          <CardHeader band icon={Clock} title={tr('Bugungi seanslar', 'Сеансы сегодня')} subtitle={tr(`${todaySessions.length} ta seans`, `${todaySessions.length} сеансов`)} />
          {todaySessions.filter((x) => match(x.o)).length ? (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Vaqt', 'Время')}</th>
                    <th>{tr('Bemor', 'Пациент')}</th>
                    <th>{tr('Muolaja', 'Процедура')}</th>
                    <th className="text-center">{tr('Seans', 'Сеанс')}</th>
                    <th>{tr("O'tkazdi", 'Провёл')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {todaySessions
                    .filter((x) => match(x.o))
                    .map(({ o, s, n }) => {
                      const p = db.patients.find((x) => x.id === o.patientId)
                      const isLast = n === o.sessions?.length && !o.stopped
                      return (
                        <tr key={`${o.id}-${n}`}>
                          <td className="font-semibold text-brand-900 tabular-nums">{fmtTime(s.at)}</td>
                          <td>
                            <div className="font-medium text-slate-800">{p ? patientName(p) : '—'}</div>
                            {p && <div className="text-xs text-slate-500">№{p.cardNo}</div>}
                          </td>
                          <td>
                            {loc(o.title)}
                            {o.units && (
                              <span className="ml-1 text-xs text-slate-500">
                                · {o.units} {tr('birlik', 'ед.')}
                              </span>
                            )}
                            <AreaLine note={o.note} />
                          </td>
                          <td className="text-center tabular-nums">
                            {n} / {o.qty}
                          </td>
                          <td className="text-slate-600">{staffName(db.staff.find((x) => x.id === s.staffId))}</td>
                          <td className="text-right">
                            {isLast && (
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={RotateCcw}
                                title={tr('Bekor qilish', 'Отменить')}
                                loading={pendingOf(o) === 'undo'}
                                disabled={busy}
                                onClick={() => void undo(o)}
                              />
                            )}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Clock} title={tr("Bugun hali seans o'tkazilmagan", 'Сегодня сеансов ещё не было')} />
          )}
        </Card>
      )}

      {view === 'done' && (
        <Card className="overflow-hidden">
          <CardHeader band icon={CheckCircle2} title={tr('Yakunlangan kurslar', 'Завершённые курсы')} subtitle={tr(`jami ${finished.length} ta`, `всего ${finished.length}`)} />
          {finished.filter(match).length ? (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Yakunlandi', 'Завершён')}</th>
                    <th>{tr('Bemor', 'Пациент')}</th>
                    <th>{tr('Muolaja', 'Процедура')}</th>
                    <th className="text-center">{tr('Seanslar', 'Сеансы')}</th>
                    <th>{tr('Boshlangan', 'Начат')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {finished
                    .filter(match)
                    .slice(0, 100)
                    .map((o) => {
                      const p = db.patients.find((x) => x.id === o.patientId)
                      return (
                        <tr key={o.id}>
                          <td className="tabular-nums">{fmtDate(endOf(o))}</td>
                          <td className="font-medium text-slate-800">{p ? patientName(p) : '—'}</td>
                          <td>
                            {loc(o.title)}
                            {o.units && (
                              <span className="ml-1 text-xs text-slate-500">
                                · {o.units} {tr('birlik', 'ед.')}
                              </span>
                            )}
                            <AreaLine note={o.note} />
                          </td>
                          <td className="text-center tabular-nums">
                            {o.sessions?.length ?? 0} / {o.stopped?.qty ?? o.qty}
                            <div>
                              <StoppedBadge order={o} />
                            </div>
                          </td>
                          <td className="text-slate-500 tabular-nums">{fmtDate(o.startedAt ?? o.createdAt)}</td>
                          <td className="text-right">
                            {canReopenCourse(db, o, me.role) && (
                              <Button size="xs" variant="ghost" icon={RotateCcw} disabled={course.busy} onClick={() => void course.resume(o)}>
                                {tr('Davom ettirish', 'Продолжить')}
                              </Button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={CheckCircle2} title={tr("Yakunlangan kurs yo'q", 'Нет завершённых курсов')} />
          )}
        </Card>
      )}
    </div>
  )
}

/** Jadvalda: vrach ko'rsatgan muolaja sohasi (izoh). */
function AreaLine({ note }: { note?: string }) {
  if (!note) return null
  return (
    <div className="mt-0.5 flex items-start gap-1 text-xs text-amber-700">
      <MapPin size={11} className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{note}</span>
    </div>
  )
}

/** `busy` — biror amal serverga ketmoqda (tugmalar o'chiq), `pending` — shu kartadagi amal (spinner). */
function CourseCard({
  db,
  order: o,
  todayCount,
  busy,
  pending,
  onMark,
  onUndo,
  onStop,
}: {
  db: Db
  order: Order
  todayCount: number
  busy: boolean
  pending?: SessionAct
  onMark: () => void
  onUndo: () => void
  onStop: () => void
}) {
  const tr = useTr()
  const loc = useLoc()
  const p = db.patients.find((x) => x.id === o.patientId)
  const sessions = o.sessions ?? []
  const today = todayISO()
  const place = stayPlace(db, o, tr)
  // yotgan bemorning kursini vrach tugatadi; chiqib ketgan / ambulator bemornikini — shu yerda ham
  const stay = o.stayId ? db.stays.find((x) => x.id === o.stayId) : undefined
  const discharged = stay?.status === 'discharged'
  const minutes = o.category === 'massage' ? massageMinutes(db, o.units) : undefined
  const doctor = db.staff.find((s) => s.id === o.orderedBy)
  const last = sessions[sessions.length - 1]

  return (
    <Card className={cx('flex flex-col overflow-hidden', todayCount > 0 && 'opacity-90')}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-slate-100 bg-sky-soft/60 px-4 py-3">
        <div className={cx('grid size-10 shrink-0 place-items-center rounded-xl', o.category === 'massage' ? 'bg-aqua-100 text-aqua-700' : 'bg-brand-100 text-brand-600')}>
          {o.category === 'massage' ? <Hand size={19} /> : <Activity size={19} />}
        </div>
        {/* ism to'liq ko'rinadi (kesilmaydi); joy yetmasa holat belgisi pastki qatorga tushadi */}
        <div className="min-w-0 flex-auto basis-40">
          <div className="leading-snug font-semibold break-words text-brand-950">{p ? patientName(p) : '—'}</div>
          {p && (
            <div className="text-xs text-slate-500">
              №{p.cardNo} · {ageLabel(tr, ageYears(p.birthDate))} · {sexLabel(tr, p.sex)}
            </div>
          )}
        </div>
        <div className="ml-auto shrink-0">
          {todayCount > 0 ? (
            <Badge tone="aqua" icon={CheckCircle2}>
              {tr('Bugun bor', 'Сегодня был')}
            </Badge>
          ) : (
            <Badge tone="amber" dot>
              {tr('Bugun kutilmoqda', 'Ждёт сегодня')}
            </Badge>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-3 px-4 py-3">
        <div>
          <div className="font-medium text-slate-800">{loc(o.title)}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {o.units && (
              <Badge tone="blue" icon={Timer}>
                {o.units} {tr('birlik', 'ед.')}
                {minutes ? ` · ~${minutes} ${tr('daq', 'мин')}` : ''}
              </Badge>
            )}
            {place && (
              <Badge tone="violet" icon={BedDouble}>
                {place}
              </Badge>
            )}
            {discharged ? (
              <Badge tone="amber" icon={BedDouble}>
                {tr('Statsionardan chiqqan, qatnaydi', 'Выписан, ходит на процедуры')}
              </Badge>
            ) : (
              o.billing === 'stay' && !place && <Badge tone="violet">{tr('Statsionar', 'Стационар')}</Badge>
            )}
          </div>
          {o.note && (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[13px] text-amber-900">
              <MapPin size={14} className="mt-0.5 shrink-0 text-amber-600" />
              <span className="min-w-0 break-words">
                <span className="font-semibold">{tr('Soha', 'Область')}:</span> {o.note}
              </span>
            </div>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <span className="font-semibold text-slate-600">{tr('Seanslar', 'Сеансы')}</span>
            <span className="font-semibold text-brand-900 tabular-nums">
              {sessions.length} / {o.qty}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: o.qty }, (_, i) => {
              const s = sessions[i]
              const isToday = s && dateOf(s.at) === today
              // bugun hali o'tkazilmagan bo'lsa — navbatdagi seans sariq (kutilmoqda)
              const waiting = !s && i === sessions.length && todayCount === 0
              return (
                <span
                  key={i}
                  title={s ? `${fmtDate(s.at)} ${fmtTime(s.at)}` : waiting ? tr('Bugun kutilmoqda', 'Ждёт сегодня') : undefined}
                  className={cx(
                    'grid size-6 place-items-center rounded-md text-[10.5px] font-semibold tabular-nums',
                    s
                      ? cx('bg-brand-500 text-white', isToday && 'ring-2 ring-brand-200')
                      : waiting
                        ? 'bg-amber-400 text-amber-950 ring-2 ring-amber-200'
                        : 'bg-slate-100 text-slate-400',
                  )}
                >
                  {i + 1}
                </span>
              )
            })}
          </div>
          <div className="mt-1.5 text-[11.5px] text-slate-500">
            {last
              ? tr(`Oxirgi: ${fmtDate(last.at)} ${fmtTime(last.at)}`, `Последний: ${fmtDate(last.at)} ${fmtTime(last.at)}`)
              : tr(`Tayinlangan: ${fmtDate(o.createdAt)}`, `Назначен: ${fmtDate(o.createdAt)}`)}
            {doctor?.role === 'doctor' && ` · ${staffName(doctor)}`}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
        <Button variant="primary" size="sm" icon={CheckCircle2} loading={pending === 'mark'} disabled={busy} onClick={onMark} className="flex-1">
          {tr(`${sessions.length + 1}-seans o'tkazildi`, `Сеанс ${sessions.length + 1} проведён`)}
        </Button>
        {sessions.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            icon={RotateCcw}
            title={tr('Oxirgi seansni bekor qilish', 'Отменить последний сеанс')}
            loading={pending === 'undo'}
            disabled={busy}
            onClick={onUndo}
          />
        )}
        {stay?.status !== 'active' && (
          <Button size="sm" variant="ghost" icon={CircleStop} title={tr('Bemor boshqa kelmaydi — kurs tugatiladi', 'Пациент больше не придёт — завершить курс')} disabled={busy} onClick={onStop} className="text-rose-600">
            {tr('Tugatish', 'Завершить')}
          </Button>
        )}
      </div>
    </Card>
  )
}
