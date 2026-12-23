import { BedDouble, CheckCircle2, ClipboardCheck, Clock, Hourglass, ListChecks, RotateCcw, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useMe } from '@/app/session'
import { OrderStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, PageHeader, SearchInput, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { addSession, undoSession } from '@/data/actions'
import { useDb } from '@/data/db'
import { queueCategories } from '@/domain/categories'
import { ageYears, dateOf, todayISO } from '@/domain/dates'
import { fmtDate, fmtTime, norm, patientName, staffName } from '@/domain/format'
import { ageLabel, categoryLabel, sexLabel } from '@/domain/labels'
import type { Db, ID, Order } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { queueSort, stayPlace } from '@/pages/lab/labUtil'

type View = 'queue' | 'today' | 'unpaid'
/** Serverga ketayotgan amal: qaysi yo'llanmada — belgilash yoki oxirgi belgini bekor qilish. */
type SessionAct = 'mark' | 'undo'

/**
 * Xizmatlar navbati — admin qo'shgan toifalar (masalan, "Hamshira xizmatlari") yo'llanmalari.
 * Toifaga biriktirilgan rol xodimi bajaradi: bir martalik — "Bajarildi", kurs — har seans alohida.
 */
export default function ProceduresPage() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const today = todayISO()
  const cats = queueCategories(db, me.role)
  const [cat, setCat] = useState<string>('all')
  const [view, setView] = useState<View>('queue')
  const [q, setQ] = useState('')
  const [busy, run] = useBusy()
  // spinner — bosilgan tugmada; so'rov davomida boshqa tugmalar o'chiq
  const [pending, setPending] = useState<{ id: ID; act: SessionAct }>()
  const pendingOf = (o: Order) => (busy && pending?.id === o.id ? pending.act : undefined)

  const ids = cats.filter((c) => cat === 'all' || c.id === cat).map((c) => c.id)
  const mine = db.orders.filter((o) => ids.includes(o.category) && o.status !== 'cancelled')
  const queue = mine.filter((o) => o.status === 'queued' || o.status === 'in_progress')
  const unpaid = mine.filter((o) => o.status === 'unpaid')
  const doneToday = (o: Order) => (o.sessions ?? []).filter((s) => dateOf(s.at) === today).length
  const todayList = mine
    .flatMap((o) => (o.sessions ?? []).map((s, i) => ({ o, s, n: i + 1 })))
    .filter((x) => dateOf(x.s.at) === today)
    .sort((a, b) => b.s.at.localeCompare(a.s.at))

  const needle = norm(q)
  const match = (o: Order) => {
    if (!needle) return true
    const p = db.patients.find((x) => x.id === o.patientId)
    return norm(`${p ? patientName(p) : ''} ${p?.cardNo ?? ''} ${o.title.uz} ${o.title.ru} ${o.no}`).includes(needle)
  }

  const mark = async (o: Order) => {
    if (o.qty > 1 && doneToday(o) > 0) {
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
      toast(o.qty <= 1 ? tr('Bajarildi', 'Выполнено') : n >= o.qty ? tr('Kurs yakunlandi', 'Курс завершён') : tr(`${n}-seans belgilandi`, `Отмечен ${n}-й сеанс`))
    })
  }

  const undo = async (o: Order) => {
    const last = o.sessions?.[o.sessions.length - 1]
    if (!last) return
    const count = o.sessions?.length ?? 0
    const ok = await confirmDialog(
      o.qty > 1 ? tr('Oxirgi seans bekor qilinsinmi?', 'Отменить последний сеанс?') : tr('Belgi bekor qilinsinmi?', 'Отменить отметку?'),
      `${loc(o.title)} — ${fmtDate(last.at)} ${fmtTime(last.at)}, ${staffName(db.staff.find((s) => s.id === last.staffId))}`,
      tr('Bekor qilish', 'Отменить'),
      true,
    )
    if (!ok) return
    await run(async () => {
      setPending({ id: o.id, act: 'undo' })
      await undoSession(o.id, count)
    })
  }

  const title = tr('Xizmatlar navbati', 'Очередь услуг')

  if (cats.length === 0)
    return (
      <div className="space-y-5">
        <PageHeader icon={ClipboardCheck} title={title} />
        <Card>
          <EmptyState
            icon={ClipboardCheck}
            title={tr('Sizga biriktirilgan xizmat toifasi yo‘q', 'Нет назначенных вам категорий услуг')}
            text={me.role === 'admin' ? tr("Preyskurant → «Toifa qo'shish» orqali yangi toifa yarating", 'Создайте категорию: Прейскурант → «Добавить категорию»') : undefined}
          />
        </Card>
      </div>
    )

  const activeList = queue.filter(match).sort(queueSort)
  const unpaidList = unpaid.filter(match).sort(queueSort)
  const todayShown = todayList.filter((x) => match(x.o))

  return (
    <div className="space-y-5">
      <PageHeader
        icon={ClipboardCheck}
        title={title}
        subtitle={[
          // toifa bitta bo'lsa tanlov (tab) chiqmaydi — nomi shu yerda
          cats.length === 1 && loc(cats[0].name),
          me.role === 'admin' ? tr("To'langan va statsionar bemorlarning yo'llanmalari", 'Оплаченные направления и направления стационарных пациентов') : me.fullName,
          me.role !== 'admin' && me.specialty && loc(me.specialty),
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          cats.length > 1 && (
            <Tabs<string>
              size="sm"
              value={cat}
              onChange={setCat}
              items={[{ id: 'all', label: tr('Hammasi', 'Все') }, ...cats.map((c) => ({ id: c.id, label: loc(c.name) }))]}
            />
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={tr('Navbatda', 'В очереди')} value={queue.length} icon={Hourglass} />
        <StatTile label={tr('Bugun bajarildi', 'Выполнено сегодня')} value={todayList.length} icon={CheckCircle2} accent="aqua" />
        <StatTile label={tr("To'lov kutilmoqda", 'Ожидают оплаты')} value={unpaid.length} icon={Wallet} accent="amber" />
        <StatTile label={tr('Statsionar bemorlar', 'Стационарные')} value={queue.filter((o) => o.stayId).length} hint={tr('navbatdagi yo‘llanmalar', 'направлений в очереди')} icon={BedDouble} accent="navy" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs<View>
          value={view}
          onChange={setView}
          items={[
            { id: 'queue', label: tr('Navbat', 'Очередь'), icon: ListChecks, count: queue.length },
            { id: 'today', label: tr('Bugun bajarilgan', 'Выполнено сегодня'), icon: Clock, count: todayList.length },
            { id: 'unpaid', label: tr("To'lov kutilmoqda", 'Ожидают оплаты'), icon: Wallet, count: unpaid.length },
          ]}
        />
        <div className="flex-1" />
        <SearchInput className="w-full sm:w-72" value={q} onChange={setQ} placeholder={tr('Bemor, karta №, xizmat…', 'Пациент, № карты, услуга…')} />
      </div>

      {view === 'queue' &&
        (activeList.length ? (
          <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {activeList.map((o) => (
              <OrderCard
                key={o.id}
                db={db}
                order={o}
                todayCount={doneToday(o)}
                showCategory={cats.length > 1}
                busy={busy}
                pending={pendingOf(o)}
                onMark={() => void mark(o)}
                onUndo={() => void undo(o)}
              />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={ListChecks}
              title={tr("Navbat bo'sh", 'Очередь пуста')}
              text={tr("Kassada to'langan yoki statsionar bemorlarning yo'llanmalari shu yerda paydo bo'ladi", 'Здесь появятся оплаченные направления и направления стационарных пациентов')}
            />
          </Card>
        ))}

      {view === 'unpaid' &&
        (unpaidList.length ? (
          <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {unpaidList.map((o) => (
              <OrderCard key={o.id} db={db} order={o} todayCount={0} showCategory={cats.length > 1} />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState icon={Wallet} title={tr("To'lov kutayotgan yo'llanma yo'q", 'Нет направлений, ожидающих оплаты')} />
          </Card>
        ))}

      {view === 'today' && (
        <Card className="overflow-hidden">
          <CardHeader band icon={Clock} title={tr('Bugun bajarilgan', 'Выполнено сегодня')} subtitle={tr(`${todayList.length} ta`, `${todayList.length} шт.`)} />
          {todayShown.length ? (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Vaqt', 'Время')}</th>
                    <th>{tr('Bemor', 'Пациент')}</th>
                    <th>{tr('Xizmat', 'Услуга')}</th>
                    <th className="text-center">{tr('Seans', 'Сеанс')}</th>
                    <th>{tr('Bajardi', 'Выполнил')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {todayShown.map(({ o, s, n }) => {
                    const p = db.patients.find((x) => x.id === o.patientId)
                    return (
                      <tr key={`${o.id}-${n}`}>
                        <td className="font-semibold text-brand-900 tabular-nums">{fmtTime(s.at)}</td>
                        <td>
                          <div className="font-medium text-slate-800">{p ? patientName(p) : '—'}</div>
                          {p && <div className="text-xs text-slate-500">№{p.cardNo}</div>}
                        </td>
                        <td>
                          {loc(o.title)}
                          {cats.length > 1 && <div className="text-xs text-slate-400">{categoryLabel(tr, o.category)}</div>}
                        </td>
                        <td className="text-center tabular-nums">{o.qty > 1 ? `${n} / ${o.qty}` : '—'}</td>
                        <td className="text-slate-600">{staffName(db.staff.find((x) => x.id === s.staffId))}</td>
                        <td className="text-right">
                          {n === o.sessions?.length && (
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
            <EmptyState icon={Clock} title={tr('Bugun hali hech narsa bajarilmagan', 'Сегодня ещё ничего не выполнено')} />
          )}
        </Card>
      )}
    </div>
  )
}

/**
 * Bitta yo'llanma kartasi. `onMark` bo'lmasa — faqat ko'rish uchun (to'lov kutilmoqda).
 * `busy` — biror amal serverga ketmoqda (tugmalar o'chiq), `pending` — shu kartadagi amal (spinner).
 */
function OrderCard({
  db,
  order: o,
  todayCount,
  showCategory,
  busy,
  pending,
  onMark,
  onUndo,
}: {
  db: Db
  order: Order
  todayCount: number
  showCategory: boolean
  busy?: boolean
  pending?: SessionAct
  onMark?: () => void
  onUndo?: () => void
}) {
  const tr = useTr()
  const loc = useLoc()
  const p = db.patients.find((x) => x.id === o.patientId)
  const sessions = o.sessions ?? []
  const today = todayISO()
  const place = stayPlace(db, o, tr)
  const by = db.staff.find((s) => s.id === o.orderedBy)
  const course = o.qty > 1

  return (
    <Card className={cx('flex flex-col overflow-hidden', o.status === 'in_progress' && 'ring-1 ring-brand-200')}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-slate-100 bg-sky-soft/60 px-4 py-3">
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
          <OrderStatusBadge status={o.status} />
        </div>
      </div>

      <div className="flex-1 space-y-3 px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 tabular-nums">№{o.no}</span>
            <span className="font-medium text-slate-800">{loc(o.title)}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {showCategory && <Badge tone="blue">{categoryLabel(tr, o.category)}</Badge>}
            {place && (
              <Badge tone="violet" icon={BedDouble}>
                {place}
              </Badge>
            )}
            {o.billing === 'stay' && !place && <Badge tone="violet">{tr('Statsionar', 'Стационар')}</Badge>}
          </div>
          {o.note && <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">{o.note}</div>}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock size={12} /> {fmtDate(o.createdAt)} {fmtTime(o.createdAt)}
            </span>
            <span>{by?.role === 'doctor' ? tr(`Yo'llagan: ${staffName(by)}`, `Направил: ${staffName(by)}`) : tr('Qabulxonadan', 'Из регистратуры')}</span>
          </div>
        </div>

        {course && (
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
                return (
                  <span
                    key={i}
                    title={s ? `${fmtDate(s.at)} ${fmtTime(s.at)}` : undefined}
                    className={cx(
                      'grid size-6 place-items-center rounded-md text-[10.5px] font-semibold tabular-nums',
                      s ? cx('bg-brand-500 text-white', dateOf(s.at) === today && 'ring-2 ring-brand-200') : 'bg-slate-100 text-slate-400',
                    )}
                  >
                    {i + 1}
                  </span>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
        {onMark ? (
          <>
            <Button variant="primary" size="sm" icon={CheckCircle2} loading={pending === 'mark'} disabled={busy} onClick={onMark} className="flex-1">
              {course ? tr(`${sessions.length + 1}-seans o'tkazildi`, `Сеанс ${sessions.length + 1} проведён`) : tr('Bajarildi', 'Выполнено')}
            </Button>
            {sessions.length > 0 && onUndo && (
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
            {course && todayCount > 0 && (
              <Badge tone="aqua" icon={CheckCircle2}>
                {tr('Bugun bor', 'Сегодня был')}
              </Badge>
            )}
          </>
        ) : (
          <span className="text-xs text-amber-600">{tr("Avval kassada to'lanadi", 'Сначала оплата в кассе')}</span>
        )}
      </div>
    </Card>
  )
}
