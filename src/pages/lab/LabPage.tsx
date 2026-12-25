import { FlaskConical } from 'lucide-react'
import { useMe } from '@/app/session'
import { useDb } from '@/data/db'
import type { ServiceCategory } from '@/domain/types'
import { useTr } from '@/i18n'
import { ExecutorQueue } from './ExecutorQueue'
import { labPrintPath, labSheetOrders } from './labUtil'

const CATEGORIES: ServiceCategory[] = ['lab', 'ifa']

export default function LabPage() {
  const tr = useTr()
  const me = useMe()
  const db = useDb()
  return (
    <ExecutorQueue
      categories={CATEGORIES}
      icon={FlaskConical}
      title={tr('Laboratoriya', 'Лаборатория')}
      subtitle={me.role === 'lab' ? me.fullName : tr('Klinik, biokimyoviy va IFA tahlillari', 'Клинические, биохимические и ИФА анализы')}
      startLabel={tr('Namuna olindi', 'Взят образец')}
      resultLabel={tr('Natija kiritish', 'Ввести результат')}
      openPath={(o) => `/lab/${o.id}`}
      // bitta tahlil — guruhdoshlari bilan bitta varaqda; "Hammasini chop etish" — bemorning barcha tayyorlari
      printPath={(orders) => labPrintPath(orders.length === 1 ? labSheetOrders(db, orders[0]) : orders)}
      periodFilter
    />
  )
}
