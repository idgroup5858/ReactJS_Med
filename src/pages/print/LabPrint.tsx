import type { ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { PrintPage, SignLine } from '@/components/print/PrintPage'
import { QrCode } from '@/components/print/QrCode'
import { useDb } from '@/data/db'
import { ageYears } from '@/domain/dates'
import { fmtDate, fmtDateTime, patientName, staffName } from '@/domain/format'
import { sexLabel } from '@/domain/labels'
import type { Order } from '@/domain/types'
import { useTr } from '@/i18n'
import { keepWholeOnPrint, orderLabTest, resultUrl } from '@/pages/lab/labUtil'
import { LabResultsTable } from '@/pages/lab/LabResultsView'

/**
 * Laboratoriya natijasi blankasi. `?ids=a,b,c` — bir bemorning bir nechta tahlili bitta varaqda, jadvallar birin-ketin
 * (bir guruhdagi tahlillar — `labSheetOrders`).
 */
export default function LabPrint() {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const tr = useTr()
  const db = useDb()

  const ids = search.get('ids')?.split(',').filter(Boolean) ?? [id]
  const first = db.orders.find((o) => o.id === (ids[0] ?? id))
  const orders = ids.map((x) => db.orders.find((o) => o.id === x)).filter((o): o is Order => !!o && o.patientId === first?.patientId)
  const patient = first && db.patients.find((p) => p.id === first.patientId)

  if (!first || !patient)
    return (
      <PrintPage title={tr('Tahlil natijasi', 'Результат анализа')}>
        <div className="py-10 text-center text-slate-500">{tr('Natija topilmadi', 'Результат не найден')}</div>
      </PrintPage>
    )

  const doctor = db.staff.find((s) => s.id === first.orderedBy && s.role === 'doctor')
  const executors = [...new Set(orders.map((o) => o.executorId).filter(Boolean))].map((x) => db.staff.find((s) => s.id === x))
  const taken = orders.map((o) => o.startedAt ?? o.createdAt).sort()[0]
  const issued = orders.map((o) => o.doneAt).filter(Boolean).sort().pop()
  const doneIds = orders.filter((o) => o.status === 'done').map((o) => o.id)

  return (
    <PrintPage
      title={tr('Tahlil natijasi', 'Результат анализа')}
      subtitle={orders.length === 1 ? `№ ${first.no}` : `№ ${orders.map((o) => o.no).join(', ')}`}
      footer={
        <div className="flex items-end gap-6">
          <div className="flex-1 space-y-4">
            <SignLine label={tr('Vrach-laborant', 'Врач-лаборант')} name={executors.map((s) => staffName(s)).join(', ') || undefined} />
            <div className="text-[11px] text-slate-500">
              {tr(
                "Natija faqat davolovchi vrach uchun ma'lumot hisoblanadi. Tashxis vrach tomonidan qo'yiladi.",
                'Результат носит информационный характер для лечащего врача. Диагноз ставит врач.',
              )}
            </div>
          </div>
          {doneIds.length > 0 && (
            <div className="flex flex-col items-center gap-1">
              <QrCode value={resultUrl(doneIds)} size={84} />
              <div className="w-28 text-center text-[9.5px] leading-tight text-slate-500">{tr('Natijani tekshirish uchun skanerlang', 'Сканируйте для проверки')}</div>
            </div>
          )}
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-x-8 gap-y-1 rounded-lg border border-slate-300 px-3 py-2 text-[12px]">
        <Line label={tr('F.I.Sh.', 'Ф.И.О.')} value={<b>{patientName(patient)}</b>} wide />
        <Line label={tr("Tug'ilgan sana", 'Дата рождения')} value={`${fmtDate(patient.birthDate)} (${ageYears(patient.birthDate)} ${tr('yosh', 'лет')})`} />
        <Line label={tr('Jinsi', 'Пол')} value={sexLabel(tr, patient.sex)} />
        <Line label={tr('Karta №', '№ карты')} value={String(patient.cardNo)} />
        <Line label={tr("Yo'llagan vrach", 'Направил')} value={doctor ? staffName(doctor) : '—'} />
        <Line label={tr('Namuna olingan', 'Взятие образца')} value={fmtDateTime(taken)} />
        <Line label={tr('Natija berilgan', 'Дата выдачи')} value={issued ? fmtDateTime(issued) : '—'} />
      </div>

      <div className="space-y-5">
        {orders.map((o) => {
          const test = orderLabTest(db, o)
          // kichik jadval butun turadi; kattasi bo'sh joy qoldirmay davom etadi (sarlavha jadvaldan ajralmaydi)
          return (
            <section key={o.id} className={keepWholeOnPrint(db, o) ? 'break-inside-avoid' : undefined}>
              <div className="mb-1.5 flex items-baseline gap-2 border-b border-brand-200 pb-1 break-after-avoid">
                <div className="flex-1 text-[13px] font-bold text-brand-900 uppercase">{test?.name ?? o.title.ru}</div>
                {test && <div className="text-[11px] text-slate-500">{test.sample}</div>}
              </div>
              {o.status === 'done' ? (
                <LabResultsTable order={o} test={test} patient={patient} print />
              ) : (
                <div className="rounded border border-dashed border-slate-300 px-3 py-3 text-center text-slate-500">{tr('Natija hali tayyor emas', 'Результат ещё не готов')}</div>
              )}
            </section>
          )
        })}
      </div>
      <div className="mt-2 text-[10.5px] text-slate-500">{tr("↑ — me'yordan yuqori, ↓ — me'yordan past, ! — me'yoriy javobdan farqli", '↑ — выше нормы, ↓ — ниже нормы, ! — отличается от нормы')}</div>
    </PrintPage>
  )
}

function Line({ label, value, wide }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <span className="text-slate-500">{label}:</span> {value}
    </div>
  )
}
