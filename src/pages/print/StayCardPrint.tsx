import type { ReactNode } from 'react'
import { useParams } from 'react-router'
import { diagnosisText } from '@/components/domain/diagnosis'
import { ResultBody, resultKind } from '@/components/domain/ResultView'
import { PrintPage, SignLine } from '@/components/print/PrintPage'
import { useDb } from '@/data/db'
import { rxEndDate, stayDays, stayLocation } from '@/domain/clinic'
import { ageYears, dateOf } from '@/domain/dates'
import { fmtDate, fmtDateTime, fmtPhone, patientName, shortName } from '@/domain/format'
import { categoryLabel, diagnosisKindLabel, outcomeLabel, routeLabel, sexLabel, transportLabel } from '@/domain/labels'
import type { Diagnosis } from '@/domain/types'
import { localize, type Tr } from '@/i18n'
import { keepWholeOnPrint } from '@/pages/lab/labUtil'

/** 003-shakl davlat hujjati — doim o'zbek (lotin) tilida. */
const uz: Tr = (u) => u

function Row({ n, label, children }: { n: number; label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 border-b border-dotted border-slate-400 py-[3px] text-[12px] break-inside-avoid">
      <span className="w-5 shrink-0 text-right font-semibold">{n}.</span>
      <span className="shrink-0 text-slate-600">{label}:</span>
      <span className="min-w-0 flex-1 font-medium">{children || ' '}</span>
    </div>
  )
}

function Dx({ list }: { list: Diagnosis[] | undefined }) {
  if (!list?.length) return <>—</>
  return (
    <span className="block">
      {list.map((d, i) => (
        <span key={i} className="block">
          <i className="font-normal text-slate-500">{diagnosisKindLabel(uz, d.kind)}:</i> {diagnosisText(d)}
        </span>
      ))}
    </span>
  )
}

function H({ children }: { children: ReactNode }) {
  return <div className="mt-4 mb-1 border-b-2 border-slate-800 pb-0.5 text-[12.5px] font-bold uppercase">{children}</div>
}

export default function StayCardPrint() {
  const { id } = useParams()
  const db = useDb()
  const stay = db.stays.find((s) => s.id === id)

  if (!stay) {
    return (
      <PrintPage header={false} title="Statsionar karta topilmadi">
        <div className="py-10 text-center text-slate-500">{id}</div>
      </PrintPage>
    )
  }

  const s = db.settings
  const patient = db.patients.find((p) => p.id === stay.patientId)
  const doctor = db.staff.find((x) => x.id === stay.doctorId)
  const visit = stay.visitId ? db.visits.find((v) => v.id === stay.visitId) : undefined
  const loc = stayLocation(db, stay)
  const rx = db.prescriptions.filter((r) => r.stayId === stay.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const orders = db.orders.filter((o) => o.stayId === stay.id && o.status !== 'cancelled').sort((a, b) => a.no - b.no)
  // tayyor laboratoriya, UZI va EKG natijalari: statsionarda va yotqizishdan oldingi (yo'llagan) qabulda qilinganlari
  const results = db.orders
    .filter((o) => o.patientId === stay.patientId && (o.stayId === stay.id || (!!stay.visitId && o.visitId === stay.visitId && !o.stayId)) && !!resultKind(o))
    .sort((a, b) => (a.doneAt ?? a.createdAt).localeCompare(b.doneAt ?? b.createdAt))
  const diary = [...stay.diary].sort((a, b) => a.at.localeCompare(b.at))
  const exams = [...(stay.exams ?? [])].sort((a, b) => a.at.localeCompare(b.at))
  const age = patient ? ageYears(patient.birthDate, dateOf(stay.admittedAt)) : undefined
  const moves = stay.beds.map((b) => {
    const room = db.rooms.find((r) => r.id === b.roomId)
    return `${room?.number ?? '?'}-palata ${b.bed}-o'rin (${fmtDate(b.from)}${b.to ? ` – ${fmtDate(b.to)}` : ''})`
  })

  return (
    <PrintPage header={false}>
      {/* davlat shakli sarlavhasi */}
      <div className="flex items-start justify-between gap-6 text-[11px] leading-snug">
        <div>
          <div>O'zbekiston Respublikasi</div>
          <div>Sog'liqni saqlash vazirligi</div>
          <div className="mt-1 font-semibold">{s.legalName}</div>
          <div className="text-slate-600">{s.address}</div>
        </div>
        <div className="text-right">
          <div>Tibbiy hujjat</div>
          <div className="font-bold">003/h-shakl</div>
          <div className="text-slate-600">O'zR SSV tomonidan tasdiqlangan</div>
        </div>
      </div>

      <div className="mt-5 text-center">
        <div className="text-[16px] font-bold tracking-wide uppercase">Statsionar bemorning tibbiy kartasi № {stay.no}</div>
        <div className="text-[12px] text-slate-600">(kasallik tarixi)</div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-6 text-[12px]">
        <div>
          Kelgan sanasi va vaqti: <b>{fmtDateTime(stay.admittedAt)}</b>
        </div>
        <div>
          Chiqqan sanasi va vaqti: <b>{stay.dischargedAt ? fmtDateTime(stay.dischargedAt) : '________________'}</b>
        </div>
        <div>
          Bo'lim: <b>{stay.dayCare ? 'kunduzgi statsionar' : 'statsionar'}</b>, palata № <b>{loc.room?.number ?? '___'}</b>, o'rin № <b>{loc.bed ?? '__'}</b>
        </div>
        <div>
          O'tkazilgan o'rin-kunlar: <b>{stayDays(stay)}</b>
        </div>
      </div>

      <div className="mt-3">
        <Row n={1} label="Familiyasi, ismi, otasining ismi">
          <span className="text-[13px] font-bold uppercase">{patientName(patient)}</span>
        </Row>
        <Row n={2} label="Jinsi">{patient ? sexLabel(uz, patient.sex) : ''}</Row>
        <Row n={3} label="Tug'ilgan sanasi, yoshi">
          {fmtDate(patient?.birthDate)}
          {age !== undefined && ` (${age} yosh)`}
        </Row>
        <Row n={4} label="Doimiy yashash joyi, telefon">
          {patient?.address}
          {patient?.phone ? `, ${fmtPhone(patient.phone)}` : ''}
        </Row>
        <Row n={5} label="Ish joyi, lavozimi">{patient?.workplace}</Row>
        <Row n={6} label="Ambulator karta №">{patient?.cardNo}</Row>
        <Row n={7} label="Kim tomonidan yo'llangan">{visit ? `${shortName(db.staff.find((x) => x.id === visit.doctorId)?.fullName)} (qabul ${fmtDate(visit.date)})` : 'o\'zi murojaat qilgan'}</Row>
        <Row n={8} label="Yotqizilishi">{stay.emergency ? 'shoshilinch (kasallik boshlanganidan keyin)' : 'rejali'}</Row>
        <Row n={9} label="Olib kelinish turi">{transportLabel(uz, stay.transport)}</Row>
        <Row n={10} label="Qon guruhi, Rh-mansubligi">
          {patient?.bloodGroup ?? '______'} {patient?.rh ? `Rh${patient.rh}` : ''}
        </Row>
        <Row n={11} label="Dori vositalarining nojo'ya ta'siri (allergiya)">{patient?.allergies ?? "yo'q"}</Row>
        <Row n={12} label="Qabul qilingandagi tashxis">
          <Dx list={stay.admissionDiagnosis} />
        </Row>
        <Row n={13} label="Yakuniy klinik tashxis">
          <Dx list={stay.finalDiagnosis} />
        </Row>
        <Row n={14} label="Kasallik natijasi">{stay.outcome ? outcomeLabel(uz, stay.outcome) : ''}</Row>
        <Row n={15} label="Palatadan palataga o'tkazilishi">{moves.join('; ')}</Row>
        <Row n={16} label="Davolovchi vrach">{doctor?.fullName}</Row>
      </div>

      {/* alohida bet: yozuvlar chiziqlar ustida, qolgan joyi — qo'lda yozish uchun bo'sh chiziqlar (qator 8 mm, 31 qator) */}
      <div className="mt-8 break-before-page break-after-page print:mt-0">
        <div className="mb-2 text-center leading-snug">
          <div className="text-[14px] font-bold uppercase">Bo'lim shifokorlarining ko'rigi</div>
          <div className="text-[12px] font-bold">(tekshirish va davolash rejasi)</div>
        </div>
        <div
          className="min-h-[248mm] text-[12.5px] leading-[8mm]"
          style={{ backgroundImage: 'linear-gradient(to bottom, transparent 7.7mm, #475569 7.7mm)', backgroundSize: '100% 8mm' }}
        >
          {exams.map((e) => (
            <div key={e.id} className="break-words whitespace-pre-line">
              <b>
                {fmtDateTime(e.at)}, {shortName(db.staff.find((x) => x.id === e.doctorId)?.fullName)}:
              </b>{' '}
              {e.text}
            </div>
          ))}
        </div>
      </div>

      <H>Tayinlovlar varaqasi</H>
      {!rx.length ? (
        <div className="text-[12px] text-slate-500">—</div>
      ) : (
        <table className="w-full border-collapse text-[11.5px]">
          <thead>
            <tr>
              {['№', 'Dori vositasi, dozasi', 'Yuborish usuli', 'Vaqtlari', 'Muddati', 'Holati'].map((h) => (
                <th key={h} className="border border-slate-500 bg-slate-100 px-1.5 py-1 text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rx.map((r, i) => (
              <tr key={r.id} className="break-inside-avoid">
                <td className="border border-slate-500 px-1.5 py-0.5">{i + 1}</td>
                <td className="border border-slate-500 px-1.5 py-0.5">
                  <b>{r.drug}</b> {r.dose}
                  {r.note && <i className="text-slate-500"> — {r.note}</i>}
                </td>
                <td className="border border-slate-500 px-1.5 py-0.5">{routeLabel(uz, r.route)}</td>
                <td className="border border-slate-500 px-1.5 py-0.5">{r.times.join(', ')}</td>
                <td className="border border-slate-500 px-1.5 py-0.5 whitespace-nowrap">
                  {fmtDate(r.startDate)} – {fmtDate(rxEndDate(r))}
                </td>
                <td className="border border-slate-500 px-1.5 py-0.5">{r.status === 'stopped' ? `to'xtatilgan ${fmtDate(r.stoppedAt)}` : 'faol'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <H>Tekshiruvlar va muolajalar</H>
      {!orders.length ? (
        <div className="text-[12px] text-slate-500">—</div>
      ) : (
        <ol className="list-decimal pl-5 text-[12px]">
          {orders.map((o) => (
            <li key={o.id}>
              {localize('uz', o.title)} <span className="text-slate-500">({categoryLabel(uz, o.category)}, {fmtDate(o.createdAt)}{o.status === 'done' ? ', bajarilgan' : ''})</span>
              {o.note && <span> — {o.note}</span>}
            </li>
          ))}
        </ol>
      )}

      <H>Laboratoriya, UZI va EKG natijalari</H>
      {!results.length ? (
        <div className="text-[12px] text-slate-500">—</div>
      ) : (
        <div className="space-y-3">
          {results.map((o) => (
            <div key={o.id} className={keepWholeOnPrint(db, o) ? 'break-inside-avoid' : undefined}>
              <div className="mb-1 text-[12px] break-after-avoid">
                <b>{localize('uz', o.title)}</b>{' '}
                <span className="text-slate-500">
                  ({categoryLabel(uz, o.category)}, {fmtDateTime(o.doneAt ?? o.createdAt)}
                  {o.executorId && `, ${shortName(db.staff.find((x) => x.id === o.executorId)?.fullName)}`})
                </span>
              </div>
              <ResultBody order={o} print />
            </div>
          ))}
        </div>
      )}

      <H>Davolovchi vrach kundaligi</H>
      {!diary.length ? (
        <div className="text-[12px] text-slate-500">—</div>
      ) : (
        <div className="space-y-1.5 text-[12px]">
          {diary.map((d) => (
            <div key={d.id} className="break-inside-avoid">
              <b>{fmtDateTime(d.at)}</b> <span className="text-slate-500">({shortName(db.staff.find((x) => x.id === d.doctorId)?.fullName)})</span>
              <div className="whitespace-pre-line">{d.text}</div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 gap-4">
        <SignLine label="Davolovchi vrach" name={shortName(doctor?.fullName)} />
        <SignLine label="Bo'lim mudiri" />
        <SignLine label="Bosh vrach" name={shortName(s.chiefDoctor)} />
      </div>
    </PrintPage>
  )
}
