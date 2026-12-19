import { BarChart3, History, Microscope, Package } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { useMe } from '@/app/session'
import { PageHeader } from '@/components/ui/misc'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { lowStockCount } from '@/domain/stock'
import { useTr } from '@/i18n'
import { EquipmentView } from './EquipmentView'
import { ItemsView } from './ItemsView'
import { MovesView } from './MovesView'
import { ReportView } from './ReportView'

type Tab = 'items' | 'moves' | 'equipment' | 'report'

/**
 * Sklad: sarf materiallari qoldig'i, kirim-chiqim jurnali, apparatlar va oylik hisobot.
 * Admin va katta hamshira — to'liq (narx, kirim, chiqim); laborant — faqat qoldiq miqdori va apparatlar.
 */
export default function StockPage() {
  const tr = useTr()
  const db = useDb()
  const me = useMe()
  const manage = me.role === 'admin' || me.role === 'head_nurse'
  const tabs: Tab[] = manage ? ['items', 'moves', 'equipment', 'report'] : ['items', 'equipment']
  const [params, setParams] = useSearchParams()
  const param = params.get('tab') as Tab | null
  const tab: Tab = param && tabs.includes(param) ? param : 'items'
  const setTab = (id: Tab) => setParams(id === 'items' ? {} : { tab: id }, { replace: true })
  const low = lowStockCount(db)

  const all: Record<Tab, TabItem<Tab>> = {
    items: { id: 'items', label: tr('Qoldiq', 'Остатки'), icon: Package, count: low || undefined },
    moves: { id: 'moves', label: tr('Kirim-chiqim', 'Приход-расход'), icon: History },
    equipment: { id: 'equipment', label: tr('Apparatlar', 'Аппараты'), icon: Microscope },
    report: { id: 'report', label: tr('Oylik hisobot', 'Отчёт за месяц'), icon: BarChart3 },
  }

  return (
    <div>
      <PageHeader
        icon={Package}
        title={tr('Sklad', 'Склад')}
        subtitle={tr('Sarf materiallari va apparatlar', 'Расходные материалы и аппараты')}
        actions={<Tabs items={tabs.map((t) => all[t])} value={tab} onChange={setTab} />}
      />
      {tab === 'items' && <ItemsView manage={manage} />}
      {tab === 'moves' && <MovesView />}
      {tab === 'equipment' && <EquipmentView manage={manage} />}
      {tab === 'report' && <ReportView />}
    </div>
  )
}
