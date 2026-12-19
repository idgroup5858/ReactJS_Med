import { Pencil, ScanFace, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNow } from '@/app/useNow'
import { useMe } from '@/app/session'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { openShift } from '@/domain/clinic'
import { fmtDate, fmtPhone } from '@/domain/format'
import { nursesOf } from '@/domain/nurseControl'
import type { Staff } from '@/domain/types'
import { useTr } from '@/i18n'
import { StaffModal } from '../admin/staff/StaffModal'
import { ShiftStatus } from './shiftUi'

/** Hamshiralar ro'yxati: qo'shish, tahrirlash, nofaol qilish va parolni tiklash (StaffModal — faqat hamshira roli). */
export function NursesView() {
  const tr = useTr()
  const db = useDb()
  const me = useMe()
  const now = useNow(60_000)
  const nurses = useMemo(() => nursesOf(db), [db])
  // undefined — yopiq, null — yangi hamshira
  const [editing, setEditing] = useState<Staff | null>()
  const lastShift = (id: string) => db.shifts.filter((s) => s.nurseId === id).reduce<string | undefined>((max, s) => (!max || s.openedAt > max ? s.openedAt : max), undefined)

  return (
    <>
      <Card>
        <CardHeader
          icon={Users}
          title={tr('Hamshiralar', 'Медсёстры')}
          subtitle={tr("Nofaol hamshira tizimga kira olmaydi. Parolni tiklash — tahrirlashda yangi parol kiriting", 'Неактивная медсестра не может войти. Сброс пароля — введите новый пароль при редактировании')}
          actions={
            <Button size="sm" variant="primary" icon={UserPlus} onClick={() => setEditing(null)}>
              {tr("Hamshira qo'shish", 'Добавить медсестру')}
            </Button>
          }
          band
        />
        {nurses.length === 0 ? (
          <EmptyState icon={Users} title={tr("Hamshiralar yo'q", 'Медсёстер нет')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('F.I.Sh.', 'Ф.И.О.')}</th>
                  <th>{tr('Login', 'Логин')}</th>
                  <th>{tr('Telefon', 'Телефон')}</th>
                  <th>{tr('Smena', 'Смена')}</th>
                  <th>{tr('Holat', 'Статус')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {nurses.map((n) => {
                  const shift = openShift(db, n.id)
                  const last = lastShift(n.id)
                  return (
                    <tr key={n.id} className={cx(!n.active && 'opacity-60')}>
                      <td className="font-semibold whitespace-nowrap text-brand-950">
                        {n.fullName}
                        {n.faceId && <ScanFace size={14} className="ml-1.5 inline text-brand-500" aria-label="FaceID" />}
                      </td>
                      <td className="font-mono text-[13px] text-slate-600">{n.login}</td>
                      <td className="text-[13px] whitespace-nowrap text-slate-600">{fmtPhone(n.phone)}</td>
                      <td className="text-[13px] whitespace-nowrap text-slate-600">
                        {shift ? <ShiftStatus shift={shift} now={now} /> : last ? tr(`oxirgisi ${fmtDate(last)}`, `последняя ${fmtDate(last)}`) : <span className="text-slate-300">—</span>}
                      </td>
                      <td>{n.active ? <Badge tone="aqua">{tr('Faol', 'Активна')}</Badge> : <Badge tone="gray">{tr('Nofaol', 'Неактивна')}</Badge>}</td>
                      <td className="text-right">
                        <Button size="xs" variant="soft" icon={Pencil} onClick={() => setEditing(n)}>
                          {tr('Tahrirlash', 'Изменить')}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {editing !== undefined && <StaffModal open onClose={() => setEditing(undefined)} staff={editing ?? undefined} meId={me.id} defaultRole="nurse" nurseOnly />}
    </>
  )
}
