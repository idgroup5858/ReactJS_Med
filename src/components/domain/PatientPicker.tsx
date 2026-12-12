import { Search, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { ageYears } from '@/domain/dates'
import { fmtPhone, norm, patientName } from '@/domain/format'
import { ageLabel } from '@/domain/labels'
import type { Patient } from '@/domain/types'
import { useTr } from '@/i18n'

/** Bemorni qidirish (F.I.O., karta raqami, telefon) va tanlash. */
export function searchPatients(patients: Patient[], q: string, limit = 8): Patient[] {
  const n = norm(q)
  if (!n) return []
  const digits = q.replace(/\D/g, '')
  return patients
    .filter((p) => {
      if (digits.length >= 3 && (String(p.cardNo).includes(digits) || p.phone.replace(/\D/g, '').includes(digits))) return true
      return norm(patientName(p)).includes(n) || norm(`${p.firstName} ${p.lastName}`).includes(n)
    })
    .slice(0, limit)
}

export function PatientPicker({ onSelect, onCreate, autoFocus }: { onSelect: (p: Patient) => void; onCreate?: (query: string) => void; autoFocus?: boolean }) {
  const tr = useTr()
  const db = useDb()
  const [q, setQ] = useState('')
  const results = useMemo(() => searchPatients(db.patients, q), [db.patients, q])
  // yangi bemor oynasi ochilganda ro'yxat yopiladi (matn oynaga o'tadi) — ro'yxatga olingan bemor kartasini yopib turmasin
  const create = () => {
    onCreate?.(q)
    setQ('')
  }

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-brand-400" />
          <input
            className="input h-11 pl-10 text-[15px]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus={autoFocus}
            placeholder={tr('F.I.O., karta raqami yoki telefon...', 'Ф.И.О., номер карты или телефон...')}
          />
        </div>
        {onCreate && (
          <Button variant="primary" size="lg" icon={UserPlus} onClick={create}>
            {tr('Yangi bemor', 'Новый пациент')}
          </Button>
        )}
      </div>
      {q && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop">
          {results.length === 0 ? (
            <div className="flex items-center justify-between gap-3 p-4 text-sm text-slate-500">
              {tr('Bemor topilmadi', 'Пациент не найден')}
              {onCreate && (
                <Button size="sm" variant="soft" icon={UserPlus} onClick={create}>
                  {tr("Ro'yxatga olish", 'Зарегистрировать')}
                </Button>
              )}
            </div>
          ) : (
            results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelect(p)
                  setQ('')
                }}
                className="flex w-full cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-brand-50"
              >
                <Avatar name={`${p.lastName} ${p.firstName}`} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-slate-800">{patientName(p)}</div>
                  <div className="text-xs text-slate-500">
                    № {p.cardNo} · {ageLabel(tr, ageYears(p.birthDate))} · {fmtPhone(p.phone)}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
