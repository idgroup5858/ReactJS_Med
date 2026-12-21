import { Activity, BedDouble, ChartColumn, FlaskConical, Megaphone, Stethoscope, Syringe, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { addDays, diffDays, todayISO } from '@/domain/dates'
import { fmtDateLong } from '@/domain/format'
import { useLang, useTr } from '@/i18n'
import { PRESETS, presetLabel, presetPeriod, type Preset } from './reports/period'
import { DoctorsSection, ExecSection, InpatientSection, NursesSection, RevenueSection, ServicesSection, SourcesSection } from './reports/Sections'
import type { Period } from './reports/stats'

type Section = 'revenue' | 'doctors' | 'services' | 'inpatient' | 'nurses' | 'exec' | 'sources'

export default function ReportsPage() {
  const tr = useTr()
  const lang = useLang()
  const today = todayISO()
  const [preset, setPreset] = useState<Preset>('30d')
  const [custom, setCustom] = useState<Period>({ from: addDays(today, -6), to: today })
  const [section, setSection] = useState<Section>('revenue')
  const period = useMemo(() => presetPeriod(preset, today, custom), [preset, today, custom])
  const days = diffDays(period.from, period.to) + 1

  const sections = [
    { id: 'revenue' as const, label: tr('Tushum', 'Выручка'), icon: Wallet },
    { id: 'doctors' as const, label: tr('Vrachlar', 'Врачи'), icon: Stethoscope },
    { id: 'services' as const, label: tr('Xizmatlar', 'Услуги'), icon: FlaskConical },
    { id: 'inpatient' as const, label: tr('Statsionar', 'Стационар'), icon: BedDouble },
    { id: 'nurses' as const, label: tr('Hamshira vazifalari', 'Задачи медсестёр'), icon: Syringe },
    { id: 'exec' as const, label: tr('Lab / diagnostika', 'Лаб. / диагностика'), icon: Activity },
    { id: 'sources' as const, label: tr('Manbalar', 'Источники'), icon: Megaphone },
  ]

  const periodText =
    period.from === period.to ? fmtDateLong(period.from, lang, true) : `${fmtDateLong(period.from, lang)} — ${fmtDateLong(period.to, lang)} · ${days} ${tr('kun', 'дн.')}`

  return (
    <div>
      <PageHeader icon={ChartColumn} title={tr('Hisobotlar', 'Отчёты')} subtitle={periodText} />

      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <Tabs size="sm" items={PRESETS.map((p) => ({ id: p, label: presetLabel(tr, p) }))} value={preset} onChange={setPreset} />
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-500">
            <input
              type="date"
              className="input input-sm w-40"
              value={custom.from}
              max={today}
              onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))}
            />
            —
            <input
              type="date"
              className="input input-sm w-40"
              value={custom.to}
              max={today}
              onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))}
            />
          </div>
        )}
        <div className="ml-auto text-xs text-slate-400">{tr(
            "Pul — to'lov sanasi bo'yicha; qabul va yo'llanmalar — yozilgan sanasi bo'yicha; manbalar — ro'yxatga olingan sanasi bo'yicha",
            'Деньги — по дате оплаты; приёмы и направления — по дате записи; источники — по дате регистрации',
          )}</div>
      </div>

      <Tabs className="mb-5" items={sections} value={section} onChange={setSection} />

      {section === 'revenue' && <RevenueSection period={period} />}
      {section === 'doctors' && <DoctorsSection period={period} />}
      {section === 'services' && <ServicesSection period={period} />}
      {section === 'inpatient' && <InpatientSection period={period} />}
      {section === 'nurses' && <NursesSection period={period} />}
      {section === 'exec' && <ExecSection period={period} />}
      {section === 'sources' && <SourcesSection period={period} />}
    </div>
  )
}
