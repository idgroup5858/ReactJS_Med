import { useParams } from 'react-router'
import { mainDiagnosis, diagnosisText } from '@/components/domain/diagnosis'
import { PrintPage, SignLine } from '@/components/print/PrintPage'
import { useDb } from '@/data/db'
import { rxEndDate } from '@/domain/clinic'
import { ageYears } from '@/domain/dates'
import { fmtDate, patientName, shortName } from '@/domain/format'
import { ageLabel, routeLabel } from '@/domain/labels'
import { useLoc, useTr } from '@/i18n'
import { rxTimesText } from '@/pages/doctor/rx'

/** Ambulator retsept (qabul bo'yicha yozilgan dorilar). */
export default function RecipePrint() {
  const { id } = useParams()
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const visit = db.visits.find((v) => v.id === id)

  if (!visit) {
    return (
      <PrintPage title={tr('Retsept topilmadi', 'Рецепт не найден')}>
        <div className="py-10 text-center text-slate-500">{id}</div>
      </PrintPage>
    )
  }

  const patient = db.patients.find((p) => p.id === visit.patientId)
  const doctor = db.staff.find((s) => s.id === visit.doctorId)
  const list = db.prescriptions.filter((r) => r.visitId === visit.id && !r.stayId && r.status === 'active')
  const d = mainDiagnosis(visit.diagnoses)

  return (
    <PrintPage
      title={tr('Retsept', 'Рецепт')}
      subtitle={fmtDate(visit.date)}
      footer={
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SignLine label={tr('Vrach', 'Врач')} name={shortName(doctor?.fullName)} />
          <div className="grid size-24 place-items-center rounded-full border-2 border-dashed border-slate-300 text-[10px] text-slate-400">{tr('M.O.', 'М.П.')}</div>
        </div>
      }
    >
      <div className="mx-auto max-w-[160mm]">
        <table className="mb-4 w-full text-[12.5px]">
          <tbody>
            <tr>
              <td className="w-36 py-0.5 text-slate-500">{tr('Bemor', 'Пациент')}:</td>
              <td className="py-0.5 font-semibold">{patientName(patient)}</td>
            </tr>
            <tr>
              <td className="py-0.5 text-slate-500">{tr('Yoshi', 'Возраст')}:</td>
              <td className="py-0.5">
                {patient ? ageLabel(tr, ageYears(patient.birthDate, visit.date)) : ''} · {tr('karta', 'карта')} №{patient?.cardNo}
              </td>
            </tr>
            {d && (
              <tr>
                <td className="py-0.5 align-top text-slate-500">{tr('Tashxis', 'Диагноз')}:</td>
                <td className="py-0.5">{diagnosisText(d)}</td>
              </tr>
            )}
            <tr>
              <td className="py-0.5 text-slate-500">{tr('Vrach', 'Врач')}:</td>
              <td className="py-0.5">
                {doctor?.fullName}
                {doctor?.specialty ? ` · ${loc(doctor.specialty)}` : ''}
              </td>
            </tr>
          </tbody>
        </table>

        {!list.length ? (
          <div className="py-10 text-center text-slate-500">{tr('Dori yozilmagan', 'Препараты не назначены')}</div>
        ) : (
          <ol className="space-y-3">
            {list.map((rx, i) => (
              <li key={rx.id} className="border-b border-dashed border-slate-300 pb-2.5">
                <div className="text-[14px]">
                  <span className="mr-2 font-serif text-[15px] italic">Rp.</span>
                  <b>
                    {i + 1}. {rx.drug}
                  </b>{' '}
                  {rx.dose}
                </div>
                <div className="mt-0.5 pl-9 text-[12.5px] text-slate-700">
                  <span className="mr-1 font-serif italic">S.</span>
                  {routeLabel(tr, rx.route)}, {rxTimesText(tr, rx)}, {tr(`${rx.days} kun`, `${rx.days} дн.`)} ({fmtDate(rx.startDate)} – {fmtDate(rxEndDate(rx))})
                  {rx.note && <span className="italic"> — {rx.note}</span>}
                </div>
              </li>
            ))}
          </ol>
        )}

        {visit.recommendations && (
          <div className="mt-5 text-[12.5px]">
            <div className="font-semibold">{tr('Tavsiyalar', 'Рекомендации')}:</div>
            <div className="whitespace-pre-line">{visit.recommendations}</div>
          </div>
        )}
        {visit.nextVisitDate && (
          <div className="mt-3 text-[12.5px]">
            {tr("Qayta ko'rik", 'Повторный приём')}: <b>{fmtDate(visit.nextVisitDate)}</b>
          </div>
        )}
      </div>
    </PrintPage>
  )
}
