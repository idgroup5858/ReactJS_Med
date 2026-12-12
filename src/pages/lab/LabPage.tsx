import { FlaskConical } from 'lucide-react'
import { useMe } from '@/app/session'
import type { ServiceCategory } from '@/domain/types'
import { useTr } from '@/i18n'
import { ExecutorQueue } from './ExecutorQueue'

const CATEGORIES: ServiceCategory[] = ['lab', 'ifa']

export default function LabPage() {
  const tr = useTr()
  const me = useMe()
  return (
    <ExecutorQueue
      categories={CATEGORIES}
      icon={FlaskConical}
      title={tr('Laboratoriya', 'Лаборатория')}
      subtitle={me.role === 'lab' ? me.fullName : tr('Klinik, biokimyoviy va IFA tahlillari', 'Клинические, биохимические и ИФА анализы')}
      startLabel={tr('Namuna olindi', 'Взят образец')}
      resultLabel={tr('Natija kiritish', 'Ввести результат')}
      openPath={(o) => `/lab/${o.id}`}
      printPath={(orders) => `/print/lab/${orders[0].id}${orders.length > 1 ? `?ids=${orders.map((o) => o.id).join(',')}` : ''}`}
    />
  )
}
