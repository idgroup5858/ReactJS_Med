import { Activity, CheckCircle2, CircleStop, Hand, MapPin, Pencil, RotateCcw } from 'lucide-react'
import { useMe } from '@/app/session'
import { canEditCourse, canReopenCourse, canStopCourse, useCourseActions } from '@/components/domain/courseActions'
import { OrderStatusBadge } from '@/components/domain/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { InfoRow, Progress, SectionTitle } from '@/components/ui/misc'
import { Modal } from '@/components/ui/Modal'
import { useDb } from '@/data/db'
import { orderQtySuffix } from '@/domain/clinic'
import { dateOf, todayISO } from '@/domain/dates'
import { fmtDate, fmtDateTime, fmtTime, staffName } from '@/domain/format'
import { categoryLabel } from '@/domain/labels'
import type { Order } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'

/** Fizioterapiya / massaj kursining borishi — yo'llagan vrach uchun (seansni fizioterapevt belgilaydi). */

const heldToday = (o: Order) => !!o.sessions?.some((s) => dateOf(s.at) === todayISO())

function TodayBadge() {
  const tr = useTr()
  return (
    <Badge tone="aqua" icon={CheckCircle2}>
      {tr('Bugun bor', 'Сегодня был')}
    </Badge>
  )
}

/** Kurs muddatidan oldin tugatilgan (rejada nechta seans bo'lgani bilan). */
export function StoppedBadge({ order: o }: { order: Order }) {
  const tr = useTr()
  if (!o.stopped) return null
  return <Badge tone="gray">{tr(`Tugatilgan · reja ${o.stopped.qty}`, `Завершён досрочно · план ${o.stopped.qty}`)}</Badge>
}

/** Jadval katagi: seanslar soni, chiziq va oxirgi seans sanasi. Bosilsa — `onOpen` (to'liq ma'lumot oynasi). */
export function CourseProgress({ order: o, onOpen }: { order: Order; onOpen: () => void }) {
  const tr = useTr()
  const sessions = o.sessions ?? []
  const last = sessions[sessions.length - 1]
  return (
    <button type="button" onClick={onOpen} title={tr("Seanslarni ko'rish", 'Посмотреть сеансы')} className="block w-full max-w-48 min-w-36 cursor-pointer text-left">
      <span className="flex items-center justify-between gap-2 text-xs font-semibold whitespace-nowrap text-brand-700 tabular-nums">
        {sessions.length}/{o.qty} {tr('seans', 'сеанс.')}
        {heldToday(o) && <TodayBadge />}
      </span>
      <Progress value={sessions.length} max={o.qty} className="mt-1 h-1.5" />
      <span className="mt-1 block text-[11px] text-slate-500 tabular-nums">
        {last ? tr(`Oxirgi: ${fmtDate(last.at)}`, `Последний: ${fmtDate(last.at)}`) : tr("Hali seans bo'lmagan", 'Сеансов ещё не было')}
      </span>
    </button>
  )
}

/** Kurs haqida to'liq ma'lumot: holati, o'tgan / qolgan seanslar, kim o'tkazgani; tahrirlash va tugatish tugmalari. */
export function CourseModal({ order: o, onClose, onEdit }: { order: Order | undefined; onClose: () => void; onEdit: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const { role } = useMe()
  const { busy, stop, resume } = useCourseActions()
  if (!o) return null
  const sessions = o.sessions ?? []
  const left = Math.max(0, o.qty - sessions.length)
  const today = todayISO()

  return (
    <Modal
      open
      onClose={onClose}
      icon={o.category === 'massage' ? Hand : Activity}
      title={
        <>
          {loc(o.title)}
          <span className="font-normal text-slate-500">{tr(orderQtySuffix(o, 'uz'), orderQtySuffix(o, 'ru'))}</span>
        </>
      }
      subtitle={`${categoryLabel(tr, o.category)} · №${o.no}`}
      footer={
        <>
          {canStopCourse(o, role) && (
            <Button variant="ghost" icon={CircleStop} loading={busy} onClick={() => void stop(o)} className="mr-auto text-rose-600">
              {tr('Kursni tugatish', 'Завершить курс')}
            </Button>
          )}
          {canReopenCourse(db, o, role) && (
            <Button variant="ghost" icon={RotateCcw} loading={busy} onClick={() => void resume(o)} className="mr-auto">
              {tr('Davom ettirish', 'Продолжить курс')}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {tr('Yopish', 'Закрыть')}
          </Button>
          {canEditCourse(o, role) && (
            <Button variant="primary" icon={Pencil} onClick={onEdit}>
              {tr('Tahrirlash', 'Изменить')}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <OrderStatusBadge status={o.status} />
          <StoppedBadge order={o} />
          {heldToday(o) && <TodayBadge />}
        </div>

        {o.note && (
          <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[13px] text-amber-900">
            <MapPin size={14} className="mt-0.5 shrink-0 text-amber-600" />
            <span className="min-w-0 break-words">
              <span className="font-semibold">{tr('Soha', 'Область')}:</span> {o.note}
            </span>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
            <span className="font-semibold text-brand-900 tabular-nums">
              {tr(`O'tkazildi: ${sessions.length} / ${o.qty}`, `Проведено: ${sessions.length} / ${o.qty}`)}
            </span>
            {o.status !== 'cancelled' && left > 0 && <span className="text-slate-500 tabular-nums">{tr(`Qoldi: ${left}`, `Осталось: ${left}`)}</span>}
          </div>
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: o.qty }, (_, i) => {
              const s = sessions[i]
              return (
                <span
                  key={i}
                  title={s && fmtDateTime(s.at)}
                  className={cx(
                    'grid size-7 place-items-center rounded-md text-[11px] font-semibold tabular-nums',
                    s ? cx('bg-brand-500 text-white', dateOf(s.at) === today && 'ring-2 ring-brand-200') : 'bg-slate-100 text-slate-400',
                  )}
                >
                  {i + 1}
                </span>
              )
            })}
          </div>
        </div>

        <div>
          <SectionTitle>{tr("O'tkazilgan seanslar", 'Проведённые сеансы')}</SectionTitle>
          {sessions.length ? (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>№</th>
                    <th>{tr('Sana', 'Дата')}</th>
                    <th>{tr('Vaqt', 'Время')}</th>
                    <th>{tr("O'tkazdi", 'Провёл')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s, i) => (
                    <tr key={i}>
                      <td className="text-slate-400 tabular-nums">{i + 1}</td>
                      <td className="whitespace-nowrap tabular-nums">{fmtDate(s.at)}</td>
                      <td className="tabular-nums">{fmtTime(s.at)}</td>
                      <td className="text-slate-700">{staffName(db.staff.find((x) => x.id === s.staffId))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-3 text-sm text-slate-400">{tr("Hali seans bo'lmagan", 'Сеансов ещё не было')}</div>
          )}
        </div>

        <div className="border-t border-slate-100 pt-2">
          <InfoRow label={tr('Tayinlangan', 'Назначен')}>{fmtDateTime(o.createdAt)}</InfoRow>
          <InfoRow label={tr('Boshlangan', 'Начат')}>{fmtDateTime(o.startedAt)}</InfoRow>
          <InfoRow label={tr('Tugagan', 'Завершён')}>{fmtDateTime(o.doneAt)}</InfoRow>
          {o.stopped && (
            <InfoRow label={tr('Muddatidan oldin tugatdi', 'Завершил досрочно')}>
              {staffName(db.staff.find((x) => x.id === o.stopped?.by))} · {fmtDateTime(o.stopped.at)}
            </InfoRow>
          )}
        </div>
      </div>
    </Modal>
  )
}
