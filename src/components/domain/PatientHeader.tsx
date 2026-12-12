import { AlertTriangle, CalendarDays, Droplet, MapPin, Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/misc'
import { cx } from '@/components/ui/cx'
import { ageYears } from '@/domain/dates'
import { fmtDate, fmtPhone, patientName } from '@/domain/format'
import { ageLabel, sexLabel } from '@/domain/labels'
import type { Patient } from '@/domain/types'
import { useTr } from '@/i18n'

/** Bemor haqida qisqa sarlavha (karta raqami, yosh, jins, telefon, qon guruhi, allergiya). */
export function PatientHeader({
  patient,
  actions,
  className,
  link = true,
  compact,
}: {
  patient: Patient
  actions?: ReactNode
  className?: string
  /** ism bosilsa — kasallik tarixiga */
  link?: boolean
  compact?: boolean
}) {
  const tr = useTr()
  const age = ageYears(patient.birthDate)
  const name = patientName(patient)
  return (
    <div className={cx('flex flex-wrap items-center gap-3', className)}>
      <Avatar name={`${patient.lastName} ${patient.firstName}`} size={compact ? 38 : 48} />
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-2">
          {link ? (
            <Link to={`/patients/${patient.id}`} className={cx('min-w-0 font-semibold text-brand-950 hover:text-brand-600', compact ? 'text-[15px]' : 'text-base sm:text-lg')}>
              {name}
            </Link>
          ) : (
            <span className={cx('min-w-0 font-semibold text-brand-950', compact ? 'text-[15px]' : 'text-base sm:text-lg')}>{name}</span>
          )}
          <Badge tone="blue">№ {patient.cardNo}</Badge>
          {patient.allergies && (
            <Badge tone="red" icon={AlertTriangle}>
              {tr('Allergiya', 'Аллергия')}: {patient.allergies}
            </Badge>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-500">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <CalendarDays size={13} /> {fmtDate(patient.birthDate)} · {ageLabel(tr, age)} · {sexLabel(tr, patient.sex)}
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Phone size={13} /> {fmtPhone(patient.phone)}
          </span>
          {(patient.bloodGroup || patient.rh) && (
            <span className="inline-flex items-center gap-1">
              <Droplet size={13} /> {patient.bloodGroup ?? '?'} {patient.rh === '+' ? 'Rh+' : patient.rh === '-' ? 'Rh−' : ''}
            </span>
          )}
          {!compact && patient.address && (
            <span className="inline-flex items-start gap-1">
              <MapPin size={13} className="mt-0.5 shrink-0" /> {patient.address}
            </span>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
