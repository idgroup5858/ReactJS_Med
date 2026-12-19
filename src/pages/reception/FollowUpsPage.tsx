import { CalendarCheck, CalendarClock, CalendarDays, CalendarX2, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useToday } from '@/app/useNow'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { addDays } from '@/domain/dates'
import { followUpBoard, MISSED_DAYS, UPCOMING_DAYS, type FollowUp } from '@/domain/followUps'
import { fmtDate } from '@/domain/format'
import { useTr } from '@/i18n'
import { FollowUpTable, type FollowUpTab } from './followUpsUi'

const TABS: FollowUpTab[] = ['tomorrow', 'today', 'upcoming', 'missed']

/** Qabulxona: vrach belgilagan qayta ko'riklar — ertaga (bir kun oldin eslatish), bugun, kelgusi, o'tkazib yuborilgan. */
export default function FollowUpsPage() {
  const tr = useTr()
  const db = useDb()
  const navigate = useNavigate()
  const today = useToday()
  const board = useMemo(() => followUpBoard(db, today), [db, today])
  const [params, setParams] = useSearchParams()
  const param = params.get('tab') as FollowUpTab | null
  const tab: FollowUpTab = param && TABS.includes(param) ? param : 'tomorrow'
  const setTab = (id: FollowUpTab) => setParams({ tab: id }, { replace: true })

  const register = (f: FollowUp) => navigate(`/reception?patient=${encodeURIComponent(f.visit.patientId)}&doctor=${encodeURIComponent(f.visit.doctorId)}`)

  const views: Record<FollowUpTab, { rows: FollowUp[]; label: string; count: number; icon: LucideIcon; title: string; subtitle: string; empty: string }> = {
    tomorrow: {
      rows: board.tomorrow,
      label: tr('Ertaga', 'Завтра'),
      count: board.tomorrow.length,
      icon: CalendarClock,
      title: `${tr('Ertaga', 'Завтра')} — ${fmtDate(addDays(today, 1))}`,
      subtitle: tr("Bugun qo'ng'iroq qilib, ertangi qayta ko'rikni eslating", 'Позвоните сегодня и напомните о завтрашнем приёме'),
      empty: tr("Ertaga qayta ko'rik yo'q", 'На завтра повторных нет'),
    },
    today: {
      rows: [...board.todayPending, ...board.todayCame],
      label: tr('Bugun', 'Сегодня'),
      count: board.todayPending.length,
      icon: CalendarCheck,
      title: `${tr('Bugun', 'Сегодня')} — ${fmtDate(today)}`,
      subtitle: tr(`Kutilmoqda: ${board.todayPending.length} · keldi: ${board.todayCame.length}`, `Ожидается: ${board.todayPending.length} · пришли: ${board.todayCame.length}`),
      empty: tr("Bugun qayta ko'rik yo'q", 'На сегодня повторных нет'),
    },
    upcoming: {
      rows: board.upcoming,
      label: tr('Kelgusi', 'Предстоящие'),
      count: board.upcoming.length,
      icon: CalendarDays,
      title: tr(`Kelgusi ${UPCOMING_DAYS} kun`, `Следующие ${UPCOMING_DAYS} дн.`),
      subtitle: tr('Ertadan keyingi kunlar', 'После завтрашнего дня'),
      empty: tr("Kelgusi kunlarda qayta ko'rik yo'q", 'Предстоящих повторных нет'),
    },
    missed: {
      rows: board.missed,
      label: tr("O'tkazib yuborilgan", 'Пропущенные'),
      count: board.missed.length,
      icon: CalendarX2,
      title: tr("O'tkazib yuborilgan", 'Пропущенные'),
      subtitle: tr(`Oxirgi ${MISSED_DAYS} kun ichida belgilangan, lekin kelmagan`, `Назначены за последние ${MISSED_DAYS} дн., но не пришли`),
      empty: tr("O'tkazib yuborilgan qayta ko'rik yo'q", 'Пропущенных повторных нет'),
    },
  }
  const view = views[tab]

  return (
    <div className="space-y-5">
      <PageHeader
        icon={CalendarClock}
        title={tr("Qayta ko'riklar", 'Повторные приёмы')}
        subtitle={tr("Vrach belgilagan qayta ko'rik sanalari — bemorlarga bir kun oldin eslating", 'Даты повторных приёмов, назначенные врачом — напомните пациентам за день')}
      />

      <Tabs items={TABS.map((id) => ({ id, label: views[id].label, icon: views[id].icon, count: views[id].count }))} value={tab} onChange={setTab} />

      <Card>
        <CardHeader icon={view.icon} title={view.title} subtitle={view.subtitle} band />
        {view.rows.length === 0 ? <EmptyState icon={view.icon} title={view.empty} /> : <FollowUpTable rows={view.rows} tab={tab} today={today} onRegister={register} />}
      </Card>
    </div>
  )
}
