import { CalendarDays, History, ShieldCheck, Users } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { useTr } from '@/i18n'
import { DayView } from './DayView'
import { NursesView } from './NursesView'
import { ShiftsView } from './ShiftsView'

type Tab = 'day' | 'shifts' | 'nurses'
const TABS: Tab[] = ['day', 'shifts', 'nurses']

/**
 * Katta hamshira (va admin): hamshiralar ishini nazorat qilish — kim smenada, vazifalar bajarilishi, kechikkanlar,
 * belgilar jurnali (tuzatish / o'chirish), smenalar tarixi va hamshiralar ro'yxati. O'zi smena ochmaydi.
 */
export default function NurseControlPage() {
  const tr = useTr()
  const db = useDb()
  const [params, setParams] = useSearchParams()
  const param = params.get('tab') as Tab | null
  const tab: Tab = param && TABS.includes(param) ? param : 'day'
  const setTab = (id: Tab) => setParams(id === 'day' ? {} : { tab: id }, { replace: true })
  const nurseCount = db.staff.filter((s) => s.role === 'nurse' && s.active).length

  return (
    <div>
      <PageHeader
        icon={ShieldCheck}
        title={tr('Hamshiralar nazorati', 'Контроль медсестёр')}
        subtitle={tr('Smenalar, vazifalar bajarilishi va belgilar — barcha qavatlar', 'Смены, выполнение задач и отметки — все этажи')}
        actions={
          <Tabs
            items={[
              { id: 'day' as const, label: tr('Kun', 'День'), icon: CalendarDays },
              { id: 'shifts' as const, label: tr('Smenalar', 'Смены'), icon: History },
              { id: 'nurses' as const, label: tr('Hamshiralar', 'Медсёстры'), icon: Users, count: nurseCount },
            ]}
            value={tab}
            onChange={setTab}
          />
        }
      />
      {tab === 'day' && <DayView />}
      {tab === 'shifts' && <ShiftsView />}
      {tab === 'nurses' && <NursesView />}
    </div>
  )
}
