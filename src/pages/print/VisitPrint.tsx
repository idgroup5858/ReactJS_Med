import type { ReactNode } from 'react'
import { useParams } from 'react-router'
import { diagnosisText } from '@/components/domain/diagnosis'
import { PrintPage, SignLine } from '@/components/print/PrintPage'
import { useDb } from '@/data/db'
import { ageYears } from '@/domain/dates'
import { fmtDate, fmtPhone, fmtTime, patientName, shortName } from '@/domain/format'
import { ageLabel, categoryLabel, diagnosisKindLabel, sexLabel, vitalsText } from '@/domain/labels'
import { useLoc, useTr } from '@/i18n'
import { rxLine } from '@/pages/doctor/rx'

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-3 break-inside-avoid">
      <div className="mb-0.5 text-[12px] font-bold tracking-wide text-brand-900 uppercase">{title}</div>
      <div className="text-[12.5px] leading-relaxed whitespace-pre-line">{children}</div>
    </div>
  )
}

/** Vrach ko'rigi xulosasi (bemorga beriladi). */
export default function VisitPrint() {
  const { id } = useParams()
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const visit = db.visits.find((v) => v.id === id)

  if (!visit) {
    return (
      <PrintPage title={tr("Ko'rik topilmadi", 'Приём не найден')}>
        <div className="py-10 text-center text-slate-500">{id}</div>
      </PrintPage>
    )
  }

  const patient = db.patients.find((p) => p.id === visit.patientId)
  const doctor = db.staff.find((s) => s.id === visit.doctorId)
  const rx = db.prescriptions.filter((r) => r.visitId === visit.id && !r.stayId && r.status === 'active')
  const orders = db.orders.filter((o) => o.visitId === visit.id && o.status !== 'cancelled')
  const vt = vitalsText(tr, visit.vitals)

  return (
    <PrintPage
      title={tr("Vrach ko'rigi xulosasi", 'Консультативное заключение')}
      subtitle={`${fmtDate(visit.date)}${visit.startedAt ? `, ${fmtTime(visit.startedAt)}` : ''}${doctor?.specialty ? ` · ${loc(doctor.specialty)}` : ''}`}
      footer={
        <div className="flex flex-wrap justify-between gap-6">
          <SignLine label={tr('Vrach', 'Врач')} name={shortName(doctor?.fullName)} />
          <div className="grid size-24 place-items-center rounded-full border-2 border-dashed border-slate-300 text-[10px] text-slate-400">{tr('M.O.', 'М.П.')}</div>
        </div>
      }
    >
      <table className="w-full text-[12.5px]">
        <tbody>
          <tr>
            <td className="w-40 py-0.5 text-slate-500">{tr('F.I.Sh.', 'Ф.И.О.')}:</td>
            <td className="py-0.5 font-semibold">{patientName(patient)}</td>
            <td className="w-32 py-0.5 text-slate-500">{tr('Karta №', 'Карта №')}:</td>
            <td className="py-0.5">{patient?.cardNo}</td>
          </tr>
          <tr>
            <td className="py-0.5 text-slate-500">{tr("Tug'ilgan sanasi", 'Дата рождения')}:</td>
            <td className="py-0.5">
              {fmtDate(patient?.birthDate)} ({patient ? ageLabel(tr, ageYears(patient.birthDate, visit.date)) : ''}), {patient ? sexLabel(tr, patient.sex) : ''}
            </td>
            <td className="py-0.5 text-slate-500">{tr('Telefon', 'Телефон')}:</td>
            <td className="py-0.5">{patient ? fmtPhone(patient.phone) : ''}</td>
          </tr>
          <tr>
            <td className="py-0.5 text-slate-500">{tr('Manzil', 'Адрес')}:</td>
            <td className="py-0.5" colSpan={3}>
              {patient?.address}
            </td>
          </tr>
        </tbody>
      </table>
      {patient?.allergies && (
        <div className="mt-2 rounded border border-rose-300 px-2 py-1 text-[12px] text-rose-700">
          {tr('Allergiya', 'Аллергия')}: {patient.allergies}
        </div>
      )}

      {visit.complaints && <Block title={tr('Shikoyatlar', 'Жалобы')}>{visit.complaints}</Block>}
      {visit.anamnesis && <Block title={tr('Kasallik anamnezi', 'Анамнез заболевания')}>{visit.anamnesis}</Block>}
      {(visit.examination || vt) && (
        <Block title={tr("Ob'ektiv ko'rik", 'Объективный статус')}>
          {vt && <div className="font-medium">{vt}</div>}
          {visit.examination}
        </Block>
      )}
      {visit.diagnoses.length > 0 && (
        <Block title={tr('Tashxis', 'Диагноз')}>
          {visit.diagnoses.map((d, i) => (
            <div key={i}>
              <span className="text-slate-500">{diagnosisKindLabel(tr, d.kind)}:</span> <b>{diagnosisText(d)}</b>
            </div>
          ))}
        </Block>
      )}
      {orders.length > 0 && (
        <Block title={tr("Tekshiruvlarga yo'llanma", 'Направления на обследования')}>
          {orders.map((o, i) => (
            <div key={o.id}>
              {i + 1}. {loc(o.title)} <span className="text-slate-500">({categoryLabel(tr, o.category)})</span>
              {o.note && <span> — {o.note}</span>}
            </div>
          ))}
        </Block>
      )}
      {rx.length > 0 && (
        <Block title={tr('Davolash', 'Лечение')}>
          {rx.map((r, i) => (
            <div key={r.id}>
              {i + 1}. {rxLine(tr, r)}
              {r.note ? ` (${r.note})` : ''}
            </div>
          ))}
        </Block>
      )}
      {visit.recommendations && <Block title={tr('Tavsiyalar', 'Рекомендации')}>{visit.recommendations}</Block>}
      {visit.nextVisitDate && (
        <Block title={tr("Qayta ko'rik", 'Повторный приём')}>
          {fmtDate(visit.nextVisitDate)}
          <span className="text-slate-500">
            {' '}
            — {tr(`${db.settings.freeFollowUpDays} kun ichida bepul`, `бесплатно в течение ${db.settings.freeFollowUpDays} дней`)}
          </span>
        </Block>
      )}
    </PrintPage>
  )
}
