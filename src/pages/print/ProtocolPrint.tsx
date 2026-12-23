import { Fragment, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { ClinicHeader, PrintPage, SignLine } from '@/components/print/PrintPage'
import { QrCode } from '@/components/print/QrCode'
import { useDb } from '@/data/db'
import { ageYears } from '@/domain/dates'
import { fmtDate, fmtDateTime, patientName, staffName } from '@/domain/format'
import { sexLabel } from '@/domain/labels'
import { resultTemplateIds } from '@/domain/protocols'
import type { Order } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { ProtocolView } from '@/pages/diagnostics/ProtocolView'
import { orderTemplates, resultUrl } from '@/pages/lab/labUtil'

/**
 * UZI / EKG protokoli (162-1 shakl uslubida). `?ids=a,b` — bir bemorning bir nechta tekshiruvi
 * (har biri alohida varaqda).
 */
export default function ProtocolPrint() {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()

  const ids = search.get('ids')?.split(',').filter(Boolean) ?? [id]
  const orders = ids.map((x) => db.orders.find((o) => o.id === x)).filter((o): o is Order => !!o)
  const first = orders[0]
  const patient = first && db.patients.find((p) => p.id === first.patientId)

  if (!first || !patient)
    return (
      <PrintPage title={tr('Tekshiruv bayonnomasi', 'Протокол исследования')}>
        <div className="py-10 text-center text-slate-500">{tr('Protokol topilmadi', 'Протокол не найден')}</div>
      </PrintPage>
    )

  return (
    <PrintPage header={false}>
      {orders
        .filter((o) => o.patientId === patient.id)
        .map((o, i) => {
          const templates = orderTemplates(db, o)
          const filled = new Set(resultTemplateIds(o))
          const isUzi = o.category === 'uzi'
          const doctor = db.staff.find((s) => s.id === o.orderedBy && s.role === 'doctor')
          const executor = db.staff.find((s) => s.id === o.executorId)
          const at = o.doneAt ?? o.startedAt ?? o.createdAt
          return (
            <Fragment key={o.id}>
              <div className={i > 0 ? 'mt-10 break-before-page print:mt-0' : undefined}>
                {isUzi && (
                  <div className="mb-2 flex justify-between text-[9.5px] leading-tight text-slate-500">
                    <div>
                      Ўзбекистон Республикаси
                      <br />
                      Соғлиқни сақлаш вазирлиги
                    </div>
                    <div className="text-right">
                      Ўз.РССВ 26.06.2006 й. №287 буйруғи билан
                      <br />
                      тасдиқланган 162-1 рақамли тиббий ҳужжат шакли
                    </div>
                  </div>
                )}
                <ClinicHeader />
                <div className="mt-4 mb-3 text-center">
                  <div className="text-[16px] font-bold tracking-wide text-brand-900 uppercase">
                    {isUzi ? tr('Ultratovush tekshiruvi bayonnomasi', 'Протокол ультразвукового исследования', 'Ультратовуш текшируви баённомаси') : tr('Elektrokardiografiya', 'Электрокардиография')}
                  </div>
                  <div className="mt-0.5 text-[12.5px] font-semibold text-slate-700">{templates.filter((t) => filled.has(t.id)).map((t) => t.name).join(' · ') || loc(o.title)}</div>
                  <div className="text-[11px] text-slate-500">№ {o.no}</div>
                </div>

                <div className="mb-4 grid grid-cols-2 gap-x-8 gap-y-1 rounded-lg border border-slate-300 px-3 py-2 text-[12px]">
                  <Line label={tr('F.I.Sh.', 'Ф.И.О.')} value={<b>{patientName(patient)}</b>} wide />
                  <Line label={tr("Tug'ilgan sana", 'Дата рождения')} value={`${fmtDate(patient.birthDate)} (${ageYears(patient.birthDate)} ${tr('yosh', 'лет')})`} />
                  <Line label={tr('Jinsi', 'Пол')} value={sexLabel(tr, patient.sex)} />
                  <Line label={tr('Tekshiruv sanasi', 'Дата исследования')} value={fmtDateTime(at)} />
                  <Line label={tr("Yo'llagan vrach", 'Направил')} value={doctor ? staffName(doctor) : '—'} />
                </div>

                {o.status === 'done' ? (
                  <ProtocolView order={o} templates={templates} />
                ) : (
                  <div className="rounded border border-dashed border-slate-300 px-3 py-6 text-center text-slate-500">{tr('Protokol hali tayyor emas', 'Протокол ещё не готов')}</div>
                )}

                <div className="mt-8 flex items-end gap-6">
                  <div className="flex-1 space-y-3">
                    <SignLine label={isUzi ? tr('UTT vrachi', 'Врач УЗД', 'УТТ врачи') : tr('Funksional diagnostika vrachi', 'Врач функциональной диагностики')} name={executor ? staffName(executor) : undefined} />
                    <div className="text-[11px] text-slate-500">
                      {tr("Xulosa tashxis emas — davolovchi vrach bilan maslahatlashing.", 'Заключение не является диагнозом — проконсультируйтесь с лечащим врачом.')}
                    </div>
                  </div>
                  {o.status === 'done' && (
                    <div className="flex flex-col items-center gap-1">
                      <QrCode value={resultUrl([o.id])} size={84} />
                      <div className="w-28 text-center text-[9.5px] leading-tight text-slate-500">{tr('Natijani tekshirish uchun skanerlang', 'Сканируйте для проверки')}</div>
                    </div>
                  )}
                </div>
              </div>
            </Fragment>
          )
        })}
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
