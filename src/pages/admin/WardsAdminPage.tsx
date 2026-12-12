import { BedDouble, Building2, DoorOpen, Layers } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { occupancyStats } from '@/domain/clinic'
import { useTr } from '@/i18n'
import { FloorsTab } from './wards/FloorsTab'
import { RoomTypesTab } from './wards/RoomTypesTab'
import { RoomsTab } from './wards/RoomsTab'

type Tab = 'floors' | 'types' | 'rooms'

/** Admin: qavatlar, palata turlari (narxlar) va palatalar. */
export default function WardsAdminPage() {
  const tr = useTr()
  const db = useDb()
  const [tab, setTab] = useState<Tab>('rooms')
  const occ = occupancyStats(db)

  return (
    <div>
      <PageHeader
        icon={Building2}
        title={tr('Qavat va palatalar', 'Этажи и палаты')}
        subtitle={tr(
          `${db.floors.length} qavat · ${db.rooms.filter((r) => r.active).length} palata · ${occ.total} o'rin (${occ.occupied} band)`,
          `${db.floors.length} этаж(а) · ${db.rooms.filter((r) => r.active).length} палат · ${occ.total} коек (${occ.occupied} занято)`,
        )}
      />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'floors', label: tr('Qavatlar', 'Этажи'), icon: Layers, count: db.floors.length },
          { id: 'types', label: tr('Palata turlari', 'Типы палат'), icon: BedDouble, count: db.roomTypes.length },
          { id: 'rooms', label: tr('Palatalar', 'Палаты'), icon: DoorOpen, count: db.rooms.length },
        ]}
      />
      {tab === 'floors' && <FloorsTab db={db} />}
      {tab === 'types' && <RoomTypesTab db={db} />}
      {tab === 'rooms' && <RoomsTab db={db} />}
    </div>
  )
}
