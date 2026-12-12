import { BedDouble, BookOpenText, CalendarDays, UserPlus, Users, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useMe } from '@/app/session'
import { PatientFormModal } from '@/components/domain/PatientFormModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Avatar, EmptyState, PageHeader, SearchInput } from '@/components/ui/misc'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { Tabs } from '@/components/ui/Tabs'
import { useDb } from '@/data/db'
import { unpaidItems } from '@/domain/clinic'
import { ageYears, todayISO } from '@/domain/dates'
import { fmtDate, fmtPhone, norm, patientName } from '@/domain/format'
import { ageLabel, sexLabel } from '@/domain/labels'
import type { ID, ISODate } from '@/domain/types'
import { useTr } from '@/i18n'

type Filter = 'all' | 'inpatient' | 'today' | 'unpaid'

export default function PatientsPage() {
  const tr = useTr()
  const db = useDb()
  const me = useMe()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [formOpen, setFormOpen] = useState(false)
  const canCreate = me.role === 'reception' || me.role === 'admin'
  const today = todayISO()

  const meta = useMemo(() => {
    const inpatient = new Set(db.stays.filter((s) => s.status === 'active').map((s) => s.patientId))
    const unpaid = new Set(unpaidItems(db).map((i) => i.patientId))
    const lastVisit = new Map<ID, ISODate>()
    for (const v of db.visits) {
      if (v.status === 'cancelled') continue
      const prev = lastVisit.get(v.patientId)
      if (!prev || v.date > prev) lastVisit.set(v.patientId, v.date)
    }
    const todaySet = new Set(db.visits.filter((v) => v.date === today && v.status !== 'cancelled').map((v) => v.patientId))
    for (const o of db.orders) if (o.createdAt.startsWith(today) && o.status !== 'cancelled') todaySet.add(o.patientId)
    return { inpatient, unpaid, lastVisit, today: todaySet }
  }, [db, today])

  const nq = norm(q)
  const digits = q.replace(/\D/g, '')
  const rows = db.patients
    .filter((p) => {
      if (filter === 'inpatient' && !meta.inpatient.has(p.id)) return false
      if (filter === 'today' && !meta.today.has(p.id)) return false
      if (filter === 'unpaid' && !meta.unpaid.has(p.id)) return false
      if (!nq) return true
      return norm(patientName(p)).includes(nq) || (digits.length > 0 && (String(p.cardNo).includes(digits) || p.phone.replace(/\D/g, '').includes(digits)))
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const { page, setPage, pages, pageItems, total } = usePagination(rows, 20)

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Users}
        title={tr('Bemorlar', 'Пациенты')}
        subtitle={tr(`Jami ro'yxatda: ${db.patients.length}`, `Всего в базе: ${db.patients.length}`)}
        actions={
          canCreate && (
            <Button variant="primary" icon={UserPlus} onClick={() => setFormOpen(true)}>
              {tr('Yangi bemor', 'Новый пациент')}
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          items={[
            { id: 'all', label: tr('Hammasi', 'Все'), count: db.patients.length },
            { id: 'today', label: tr('Bugun kelganlar', 'Сегодня'), icon: CalendarDays, count: meta.today.size },
            { id: 'inpatient', label: tr('Statsionarda', 'В стационаре'), icon: BedDouble, count: meta.inpatient.size },
            ...(me.role === 'doctor' ? [] : [{ id: 'unpaid' as const, label: tr("To'lov kutilmoqda", 'Ожидают оплаты'), icon: Wallet, count: meta.unpaid.size }]),
          ]}
          value={filter}
          onChange={setFilter}
        />
        <div className="flex-1" />
        <SearchInput value={q} onChange={setQ} autoFocus placeholder={tr('Ism, karta raqami yoki telefon…', 'ФИО, номер карты или телефон…')} className="w-full sm:w-80" />
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={tr('Bemor topilmadi', 'Пациенты не найдены')}
            text={q ? tr("Qidiruv so'zini o'zgartirib ko'ring", 'Попробуйте изменить запрос') : undefined}
            action={
              canCreate && q ? (
                <Button variant="primary" icon={UserPlus} onClick={() => setFormOpen(true)}>
                  {tr("Ro'yxatga olish", 'Зарегистрировать')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Karta №', '№ карты')}</th>
                    <th>{tr('Bemor', 'Пациент')}</th>
                    <th>{tr("Tug'ilgan sana", 'Дата рождения')}</th>
                    <th>{tr('Telefon', 'Телефон')}</th>
                    <th>{tr('Oxirgi qabul', 'Последний приём')}</th>
                    <th>{tr('Holat', 'Статус')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((p) => {
                    const last = meta.lastVisit.get(p.id)
                    return (
                      <tr key={p.id} onClick={() => navigate(`/patients/${p.id}`)} className="cursor-pointer">
                        <td className="font-semibold text-brand-800 tabular-nums">{p.cardNo}</td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={`${p.lastName} ${p.firstName}`} size={32} />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-slate-800">{patientName(p)}</div>
                              <div className="text-xs text-slate-400">{p.address}</div>
                            </div>
                          </div>
                        </td>
                        <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">
                          {fmtDate(p.birthDate)}
                          <div className="text-xs text-slate-400">
                            {ageLabel(tr, ageYears(p.birthDate))} · {sexLabel(tr, p.sex)}
                          </div>
                        </td>
                        <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">{fmtPhone(p.phone)}</td>
                        <td className="text-[13px] text-slate-600 tabular-nums">{last ? fmtDate(last) : '—'}</td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            {meta.inpatient.has(p.id) && (
                              <Badge tone="navy" icon={BedDouble}>
                                {tr('Statsionarda', 'В стационаре')}
                              </Badge>
                            )}
                            {me.role !== 'doctor' && meta.unpaid.has(p.id) && <Badge tone="amber">{tr("To'lov kutilmoqda", 'Ожидает оплаты')}</Badge>}
                            {p.allergies && <Badge tone="red">{tr('Allergiya', 'Аллергия')}</Badge>}
                          </div>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                            <BookOpenText size={14} />
                            {tr('Kasallik tarixi', 'История болезни')}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} total={total} onChange={setPage} className="border-t border-slate-100" />
          </>
        )}
      </Card>

      {canCreate && <PatientFormModal open={formOpen} onClose={() => setFormOpen(false)} initialQuery={q} onSaved={(p) => navigate(`/patients/${p.id}`)} />}
    </div>
  )
}
