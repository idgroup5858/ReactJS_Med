import { AlertTriangle, BedDouble, ChevronRight, Clock, MapPin, Radio, UserRound, Users, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useMe } from '@/app/session'
import { useNow } from '@/app/useNow'
import { mainDiagnosis, diagnosisText } from '@/components/domain/diagnosis'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { Tabs } from '@/components/ui/Tabs'
import { Avatar, EmptyState, PageHeader, Progress, SearchInput, StatTile } from '@/components/ui/misc'
import { cx } from '@/components/ui/cx'
import { useDb } from '@/data/db'
import { stayDays, stayLocation, taskStats, tasksForDate } from '@/domain/clinic'
import { ageYears, todayISO } from '@/domain/dates'
import { fmtTime, norm, patientName, shortName } from '@/domain/format'
import { ageLabel } from '@/domain/labels'
import type { NurseTask } from '@/domain/clinic'
import { useTr } from '@/i18n'
import { locationText } from '@/pages/nurse/taskUi'

type Scope = 'mine' | 'all'

export default function MyInpatientsPage() {
  const tr = useTr()
  const me = useMe()
  const db = useDb()
  const now = useNow(30_000)
  const [scope, setScope] = useState<Scope>('mine')
  const [q, setQ] = useState('')
  const today = todayISO()

  const active = db.stays.filter((s) => s.status === 'active')
  const mineCount = active.filter((s) => s.doctorId === me.id).length
  const tasks = tasksForDate(db, today, now)
  const byStay = new Map<string, NurseTask[]>()
  for (const t of tasks) byStay.set(t.stay.id, [...(byStay.get(t.stay.id) ?? []), t])

  const rxIdsByStay = new Map<string, Set<string>>()
  for (const rx of db.prescriptions) if (rx.stayId) rxIdsByStay.set(rx.stayId, (rxIdsByStay.get(rx.stayId) ?? new Set()).add(rx.id))

  const list = active
    .filter((s) => scope === 'all' || s.doctorId === me.id)
    .map((s) => ({ stay: s, patient: db.patients.find((p) => p.id === s.patientId), loc: stayLocation(db, s) }))
    .filter((x) => !q || norm(`${patientName(x.patient)} ${x.patient?.cardNo ?? ''} ${x.loc.room?.number ?? ''}`).includes(norm(q)))
    .sort((a, b) => (a.loc.floorNumber ?? 0) - (b.loc.floorNumber ?? 0) || (a.loc.room?.number ?? '').localeCompare(b.loc.room?.number ?? '', undefined, { numeric: true }))

  const scopeTasks = list.flatMap((x) => byStay.get(x.stay.id) ?? [])
  const total = taskStats(scopeTasks)

  return (
    <div className="space-y-5">
      <PageHeader
        icon={BedDouble}
        title={tr('Statsionar bemorlarim', 'Мои стационарные пациенты')}
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-flex size-2">
              <span className="pulse-ring absolute inset-0 rounded-full bg-aqua-400" />
              <span className="relative size-2 rounded-full bg-aqua-500" />
            </span>
            {tr('Jonli: hamshira belgilashi darhol shu yerda ko‘rinadi', 'В реальном времени: отметки медсестёр видны сразу')}
          </span>
        }
        actions={
          <Tabs<Scope>
            value={scope}
            onChange={setScope}
            items={[
              { id: 'mine', label: tr('Meniki', 'Мои'), icon: UserRound, count: mineCount },
              { id: 'all', label: tr('Barchasi', 'Все'), icon: Users, count: active.length },
            ]}
          />
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={tr('Bemorlar', 'Пациенты')} value={list.length} icon={BedDouble} />
        <StatTile label={tr('Bugungi vazifalar', 'Задачи на сегодня')} value={`${total.done}/${total.total}`} hint={tr(`${total.pending} ta kutilmoqda`, `${total.pending} ожидают`)} icon={Clock} accent="aqua" />
        <StatTile label={tr("Vaqti o'tgan", 'Просрочено')} value={total.overdue} icon={AlertTriangle} accent={total.overdue ? 'red' : 'navy'} />
        <StatTile label={tr('Rad etilgan', 'Отказы')} value={total.refused} icon={XCircle} accent="amber" />
      </div>

      <SearchInput value={q} onChange={setQ} placeholder={tr('Bemor, karta raqami yoki palata...', 'Пациент, № карты или палата...')} className="max-w-md" />

      {!list.length ? (
        <Card>
          <EmptyState icon={BedDouble} title={tr("Statsionarda bemor yo'q", 'Нет пациентов в стационаре')} />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map(({ stay, patient, loc }) => {
            const st = byStay.get(stay.id) ?? []
            const s = taskStats(st)
            const rxIds = rxIdsByStay.get(stay.id)
            const lastMark = rxIds ? db.taskMarks.filter((m) => rxIds.has(m.prescriptionId)).sort((a, b) => b.at.localeCompare(a.at))[0] : undefined
            const nurse = lastMark ? db.staff.find((x) => x.id === lastMark.nurseId) : undefined
            const d = mainDiagnosis(stay.admissionDiagnosis)
            const doctor = db.staff.find((x) => x.id === stay.doctorId)
            const nextTask = st.find((t) => !t.mark && !t.overdue)
            return (
              <Link key={stay.id} to={`/stays/${stay.id}`} className="group">
                <Card className={cx('h-full p-4 transition group-hover:shadow-pop', s.overdue > 0 && 'ring-1 ring-rose-200')}>
                  <div className="flex items-start gap-3">
                    <Avatar name={patient ? `${patient.lastName} ${patient.firstName}` : '?'} size={42} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-brand-950 group-hover:text-brand-600">{patientName(patient)}</div>
                      <div className="text-xs text-slate-500">
                        {patient ? ageLabel(tr, ageYears(patient.birthDate)) : ''} · {tr(`K/T №${stay.no}`, `И/Б №${stay.no}`)}
                        {scope === 'all' && doctor && ` · ${shortName(doctor.fullName)}`}
                      </div>
                    </div>
                    <div className="shrink-0 rounded-xl bg-brand-100 px-2.5 py-1 text-center text-brand-700">
                      <div className="text-base leading-none font-bold tabular-nums">{stayDays(stay)}</div>
                      <div className="text-[10px] opacity-90">{tr('kun', 'день')}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 text-[13px] text-slate-600">
                    <MapPin size={14} className="text-brand-500" /> {locationText(tr, loc.floorNumber, loc.room?.number, loc.bed)}
                    {stay.emergency && <Badge tone="red">{tr('Shoshilinch', 'Экстренно')}</Badge>}
                  </div>
                  <div className="mt-1 line-clamp-2 min-h-[2.5em] text-[13px] text-slate-500">{d ? diagnosisText(d) : tr('Tashxis kiritilmagan', 'Диагноз не указан')}</div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-slate-500">{tr('Bugungi tayinlovlar', 'Назначения сегодня')}</span>
                      <span className="font-semibold text-brand-800 tabular-nums">
                        {s.done}/{s.total}
                      </span>
                    </div>
                    <Progress value={s.done + s.refused + s.skipped} max={Math.max(1, s.total)} />
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {s.overdue > 0 && (
                        <Badge tone="red" icon={AlertTriangle}>
                          {tr(`${s.overdue} ta kechikkan`, `${s.overdue} просрочено`)}
                        </Badge>
                      )}
                      {s.refused > 0 && <Badge tone="amber">{tr(`${s.refused} rad etildi`, `${s.refused} отказ`)}</Badge>}
                      {nextTask && (
                        <Badge tone="blue" icon={Clock}>
                          {nextTask.time} · {nextTask.rx.drug}
                        </Badge>
                      )}
                      {!s.total && <Badge tone="gray">{tr('Bugun tayinlov yo‘q', 'Сегодня нет назначений')}</Badge>}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Radio size={13} className={lastMark ? 'text-aqua-500' : 'text-slate-300'} />
                      {lastMark
                        ? tr(`Oxirgi belgi: ${fmtTime(lastMark.at)} · ${shortName(nurse?.fullName)}`, `Последняя отметка: ${fmtTime(lastMark.at)} · ${shortName(nurse?.fullName)}`)
                        : tr('Hali belgi yo‘q', 'Отметок пока нет')}
                    </span>
                    <ChevronRight size={15} className="text-slate-300 group-hover:text-brand-500" />
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
