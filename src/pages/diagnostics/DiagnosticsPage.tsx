import { ScanLine } from 'lucide-react'
import { useMe } from '@/app/session'
import type { ServiceCategory } from '@/domain/types'
import { useTr } from '@/i18n'
import { ExecutorQueue } from '@/pages/lab/ExecutorQueue'

const CATEGORIES: ServiceCategory[] = ['uzi', 'ekg']

export default function DiagnosticsPage() {
  const tr = useTr()
  const me = useMe()
  return (
    <ExecutorQueue
      categories={CATEGORIES}
      icon={ScanLine}
      title={tr('Diagnostika: UZI va EKG', 'Диагностика: УЗИ и ЭКГ', 'Диагностика: УЗИ ва ЭКГ')}
      subtitle={me.role === 'diagnostics' ? me.fullName : tr('Ultratovush va elektrokardiografiya', 'Ультразвуковая диагностика и электрокардиография')}
      startLabel={tr('Boshlash', 'Начать')}
      resultLabel={tr('Protokol', 'Протокол')}
      openPath={(o) => `/diagnostics/${o.id}`}
      printPath={(orders) => `/print/protocol/${orders[0].id}${orders.length > 1 ? `?ids=${orders.map((o) => o.id).join(',')}` : ''}`}
    />
  )
}
