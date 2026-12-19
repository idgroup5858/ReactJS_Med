import { BellRing, Phone, UserRoundCheck } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { useToday } from '@/app/useNow'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { useDb } from '@/data/db'
import { addDays, diffDays } from '@/domain/dates'
import { followUpBoard, type FollowUp } from '@/domain/followUps'
import { fmtDate, fmtPhone, patientName, shortName } from '@/domain/format'
import type { ISODate, Visit } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'

function PhoneLink({ phone }: { phone?: string }) {
  if (!phone) return null
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-brand-700 tabular-nums hover:underline">
      <Phone size={13} className="shrink-0" />
      {fmtPhone(phone)}
    </a>
  )
}

function mainDiagnosis(v: Visit): string | undefined {
  const d = v.diagnoses.find((x) => x.kind === 'main') ?? v.diagnoses[0]
  return d ? [d.code, d.text].filter(Boolean).join(' ') : undefined
}

/** Asosiy sahifada guruhda ko'rsatiladigan eng ko'p qator (qolgani — "Qayta ko'riklar" sahifasida). */
const REMINDER_ROWS = 5

function ReminderGroup({ title, rows, empty, more, onRegister }: { title: string; rows: FollowUp[]; empty: string; more: string; onRegister?: (f: FollowUp) => void }) {
  const tr = useTr()
  const loc = useLoc()
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 bg-slate-50/70 px-4 py-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
        {title}
        <Badge tone={rows.length ? 'amber' : 'gray'}>{rows.length}</Badge>
      </div>
      {rows.length === 0 ? (
        <div className="px-4 py-3 text-[13px] text-slate-400">{empty}</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {rows.slice(0, REMINDER_ROWS).map((f) => (
            <div key={f.visit.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Link to={`/patients/${f.visit.patientId}`} className="truncate font-medium text-slate-800 hover:text-brand-600">
                    {patientName(f.patient)}
                  </Link>
                  {f.free && <Badge tone="violet">{tr('Bepul', 'Бесплатно')}</Badge>}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {shortName(f.doctor?.fullName)} · {loc(f.doctor?.specialty)}
                </div>
              </div>
              <PhoneLink phone={f.patient?.phone} />
              {onRegister && f.patient && (
                <Button size="sm" variant="soft" icon={UserRoundCheck} onClick={() => onRegister(f)}>
                  {tr('Yozish', 'Записать')}
                </Button>
              )}
            </div>
          ))}
          {rows.length > REMINDER_ROWS && (
            <Link to={more} className="block px-4 py-2 text-[13px] font-semibold text-brand-600 hover:underline">
              {tr(`yana ${rows.length - REMINDER_ROWS} ta`, `ещё ${rows.length - REMINDER_ROWS}`)} →
            </Link>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Qabulxona bosh sahifasidagi eslatma: ertaga keladiganlar (bir kun oldin qo'ng'iroq qilish uchun) va bugun kelishi
 * kerak bo'lib hali ro'yxatga olinmaganlar. Ikkalasi ham bo'sh bo'lsa — ko'rinmaydi.
 * [onRegister] — bugungi bemorni shu vrachga yozish (forma to'ldiriladi).
 */
export function FollowUpReminder({ onRegister }: { onRegister: (f: FollowUp) => void }) {
  const tr = useTr()
  const db = useDb()
  const today = useToday()
  const board = useMemo(() => followUpBoard(db, today), [db, today])
  if (!board.tomorrow.length && !board.todayPending.length) return null
  return (
    <Card className="overflow-hidden ring-1 ring-amber-200/80">
      <CardHeader
        icon={BellRing}
        title={tr("Qayta ko'rik eslatmasi", 'Напоминание о повторном приёме')}
        subtitle={tr("Vrach belgilagan qayta ko'rik — bemorga qo'ng'iroq qilib eslating", 'Повторный приём, назначенный врачом — позвоните пациенту')}
        actions={
          <Link to="/follow-ups" className="text-[13px] font-semibold whitespace-nowrap text-brand-600 hover:underline">
            {tr('Hammasi', 'Все')} →
          </Link>
        }
      />
      <div className="grid divide-y divide-slate-100 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <ReminderGroup
          title={`${tr('Ertaga', 'Завтра')} · ${fmtDate(addDays(today, 1))}`}
          rows={board.tomorrow}
          empty={tr("Ertaga qayta ko'rik yo'q", 'На завтра повторных нет')}
          more="/follow-ups?tab=tomorrow"
        />
        <ReminderGroup
          title={tr('Bugun — hali kelmagan', 'Сегодня — ещё не пришли')}
          rows={board.todayPending}
          empty={tr('Bugungilar hammasi keldi', 'Все сегодняшние пришли')}
          more="/follow-ups?tab=today"
          onRegister={onRegister}
        />
      </div>
    </Card>
  )
}

export type FollowUpTab = 'tomorrow' | 'today' | 'upcoming' | 'missed'

/** "Qayta ko'riklar" sahifasidagi jadval. [onRegister] — bugungi (kelmagan) va o'tkazib yuborilganlarni qabulga yozish. */
export function FollowUpTable({ rows, tab, today, onRegister }: { rows: FollowUp[]; tab: FollowUpTab; today: ISODate; onRegister: (f: FollowUp) => void }) {
  const tr = useTr()
  const loc = useLoc()
  const status = (f: FollowUp) => {
    if (f.came) return <Badge tone="aqua">{tr(`Keldi · navbat №${f.came.queueNo}`, `Пришёл · очередь №${f.came.queueNo}`)}</Badge>
    if (tab === 'today') return <Badge tone="amber">{tr('Kutilmoqda', 'Ожидается')}</Badge>
    if (tab === 'tomorrow') return <Badge tone="amber">{tr('Ertaga', 'Завтра')}</Badge>
    const n = Math.abs(diffDays(today, f.date))
    return tab === 'missed' ? <Badge tone="red">{tr(`${n} kun o'tdi`, `прошло ${n} дн.`)}</Badge> : <Badge tone="gray">{tr(`${n} kundan keyin`, `через ${n} дн.`)}</Badge>
  }
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>{tr('Sana', 'Дата')}</th>
            <th>{tr('Bemor', 'Пациент')}</th>
            <th>{tr('Telefon', 'Телефон')}</th>
            <th>{tr('Vrach', 'Врач')}</th>
            <th>{tr('Belgilangan qabul', 'Назначено на приёме')}</th>
            <th>{tr('Holat', 'Статус')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => {
            const dx = mainDiagnosis(f.visit)
            return (
              <tr key={f.visit.id}>
                <td className="font-semibold whitespace-nowrap text-brand-800 tabular-nums">{fmtDate(f.date)}</td>
                <td>
                  <Link to={`/patients/${f.visit.patientId}`} className="font-medium text-slate-800 hover:text-brand-600">
                    {patientName(f.patient)}
                  </Link>
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    № {f.patient?.cardNo}
                    {f.free && <Badge tone="violet">{tr('Bepul', 'Бесплатно')}</Badge>}
                  </div>
                </td>
                <td>
                  <PhoneLink phone={f.patient?.phone} />
                </td>
                <td>
                  <div className="text-slate-700">{shortName(f.doctor?.fullName)}</div>
                  <div className="text-xs text-slate-400">{loc(f.doctor?.specialty)}</div>
                </td>
                <td className="max-w-[280px]">
                  <div className="text-slate-600 tabular-nums">{fmtDate(f.visit.date)}</div>
                  {dx && <div className="truncate text-xs text-slate-400">{dx}</div>}
                </td>
                <td>{status(f)}</td>
                <td className="text-right">
                  {!f.came && f.patient && (tab === 'today' || tab === 'missed') && (
                    <Button size="sm" variant="soft" icon={UserRoundCheck} onClick={() => onRegister(f)}>
                      {tr('Qabulga yozish', 'Записать на приём')}
                    </Button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
