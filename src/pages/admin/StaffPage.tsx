import { KeyRound, Phone, ScanFace, Stethoscope, UserCog, UserPlus, Users } from 'lucide-react'
import { ActionButton } from '@/components/ui/ActionButton'
import { useMemo, useState } from 'react'
import { useMe } from '@/app/session'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Avatar, EmptyState, PageHeader, SearchInput } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { upsert } from '@/data/actions'
import { useDb } from '@/data/db'
import { consultPrice, referralPercents, referralRange, sharePercent, stayPercent } from '@/domain/clinic'
import { fmtMoney, fmtPhone, norm } from '@/domain/format'
import { roleLabel, ROLES } from '@/domain/labels'
import type { Role, Staff } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { runAction } from '@/lib/action'
import { toast } from '@/lib/swal'
import { Switch } from './shared/Switch'
import { SpecialtiesModal } from './staff/SpecialtiesModal'
import { StaffModal } from './staff/StaffModal'

type TabId = 'all' | Role

const ROLE_TONE: Record<Role, BadgeTone> = {
  admin: 'navy',
  reception: 'blue',
  doctor: 'aqua',
  nurse: 'violet',
  head_nurse: 'violet',
  lab: 'amber',
  diagnostics: 'blue',
  physio: 'gray',
}

export default function StaffPage() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const [tab, setTab] = useState<TabId>('all')
  const [q, setQ] = useState('')
  const [modal, setModal] = useState<{ staff?: Staff; key: number } | null>(null)
  const [specs, setSpecs] = useState(false)

  const tabs = [
    { id: 'all' as TabId, label: tr('Hammasi', 'Все'), count: db.staff.length },
    ...ROLES.map((r) => ({ id: r as TabId, label: roleLabel(tr, r), count: db.staff.filter((s) => s.role === r).length })),
  ].filter((t) => t.id === 'all' || t.count > 0)

  const list = useMemo(() => {
    const nq = norm(q)
    const order = new Map(ROLES.map((r, i) => [r, i]))
    return db.staff
      .filter((s) => tab === 'all' || s.role === tab)
      .filter((s) => !nq || norm(`${s.fullName} ${s.login} ${s.phone} ${s.specialty?.uz ?? ''} ${s.specialty?.ru ?? ''} ${s.cabinet ?? ''}`).includes(nq))
      .sort((a, b) => Number(b.active) - Number(a.active) || order.get(a.role)! - order.get(b.role)! || a.fullName.localeCompare(b.fullName))
  }, [db.staff, tab, q])

  const activeCount = db.staff.filter((s) => s.active).length

  // server o'zini nofaol qilishga ruxsat bermaydi (self_action) — xato bo'lsa oyna chiqadi
  const toggle = (s: Staff, active: boolean) =>
    void runAction(async () => {
      await upsert('staff', { ...s, active })
      toast(active ? tr('Xodim faollashtirildi', 'Сотрудник активирован') : tr('Xodim nofaol qilindi — tizimga kira olmaydi', 'Сотрудник деактивирован — вход закрыт'), active ? 'success' : 'info')
    })

  return (
    <div>
      <PageHeader
        icon={UserCog}
        title={tr('Xodimlar', 'Сотрудники')}
        subtitle={`${activeCount} ${tr('faol', 'активных')} · ${db.staff.length - activeCount} ${tr('nofaol', 'неактивных')}`}
        actions={
          <>
            <Button icon={Stethoscope} onClick={() => setSpecs(true)}>
              {tr('Mutaxassisliklar', 'Специальности')}
            </Button>
            <Button variant="primary" icon={UserPlus} onClick={() => setModal({ key: Date.now() })}>
              {tr("Xodim qo'shish", 'Добавить сотрудника')}
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs items={tabs} value={tab} onChange={setTab} />
        <SearchInput className="w-full sm:ml-auto sm:w-72" value={q} onChange={setQ} placeholder={tr('Ism, login, telefon…', 'Имя, логин, телефон…')} />
      </div>

      <Card className="overflow-hidden">
        {list.length === 0 ? (
          <EmptyState icon={Users} title={tr('Xodim topilmadi', 'Сотрудники не найдены')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Xodim', 'Сотрудник')}</th>
                  <th>{tr('Lavozim', 'Должность')}</th>
                  <th>{tr('Login', 'Логин')}</th>
                  <th>{tr('Telefon', 'Телефон')}</th>
                  <th>{tr('Kabinet', 'Кабинет')}</th>
                  <th className="text-right">{tr("Ko'rik narxi", 'Цена приёма')}</th>
                  <th className="text-right">{tr('Ulush %', 'Доля %')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((s) => {
                  const isMe = s.id === me.id
                  const pct = sharePercent(db, s)
                  return (
                    <tr key={s.id} className={s.active ? undefined : 'opacity-60'}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={s.fullName} size={34} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium text-slate-800">
                              <span className="truncate">{s.fullName}</span>
                              {isMe && <Badge tone="blue">{tr('Siz', 'Вы')}</Badge>}
                              {s.faceId && (
                                <Badge tone="aqua" icon={ScanFace}>
                                  FaceID
                                </Badge>
                              )}
                            </div>
                            {s.specialty && <div className="truncate text-xs text-slate-500">{loc(s.specialty)}</div>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge tone={ROLE_TONE[s.role]}>{roleLabel(tr, s.role)}</Badge>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1 font-mono text-[13px] text-slate-600">
                          <KeyRound size={12} className="text-slate-400" />
                          {s.login}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-slate-600">
                        {s.phone.replace(/\D/g, '').length > 3 ? (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={12} className="text-slate-400" />
                            {fmtPhone(s.phone)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="text-slate-600">{s.cabinet ?? '—'}</td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {s.role === 'doctor' ? (
                          <>
                            <span className="font-medium text-slate-800">{fmtMoney(consultPrice(db, s))}</span>
                            {s.consultPrice == null && <div className="text-[11px] text-slate-400">{tr('standart', 'стандарт')}</div>}
                          </>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {s.role === 'doctor' ? (
                          <>
                            <span className="font-medium text-slate-800">{pct}%</span>
                            <span className="text-slate-500">
                              {' '}
                              · {referralRange(db, referralPercents(db, s))} · {stayPercent(db, s)}%
                            </span>
                            <div className="text-[11px] text-slate-400">{tr("xizmat · yo'llanma · palata", 'услуги · направл. · палата')}</div>
                          </>
                        ) : pct > 0 ? (
                          <>
                            <span className="font-medium text-slate-800">{pct}%</span>
                            {s.sharePercent == null && <div className="text-[11px] text-slate-400">{tr('standart', 'стандарт')}</div>}
                          </>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td>
                        <Switch
                          checked={s.active}
                          disabled={isMe}
                          title={isMe ? tr("O'zingizni nofaol qila olmaysiz", 'Нельзя деактивировать себя') : undefined}
                          onChange={(v) => toggle(s, v)}
                          label={s.active ? tr('Faol', 'Активен') : tr('Nofaol', 'Неактивен')}
                        />
                      </td>
                      <td className="text-right">
                        <ActionButton kind="edit" onClick={() => setModal({ staff: s, key: Date.now() })} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 px-1 text-xs text-slate-400">
        {tr(
          "Xodimlar o'chirilmaydi — tarix (qabullar, to'lovlar, vazifalar) saqlanishi uchun nofaol qilinadi.",
          'Сотрудники не удаляются — деактивируются, чтобы сохранилась история (приёмы, оплаты, задачи).',
        )}
      </p>

      {modal && <StaffModal key={modal.key} open onClose={() => setModal(null)} staff={modal.staff} meId={me.id} defaultRole={tab === 'all' ? undefined : tab} />}
      {specs && <SpecialtiesModal onClose={() => setSpecs(false)} />}
    </div>
  )
}
