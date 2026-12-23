import type { ReactNode } from 'react'
import { useParams } from 'react-router'
import { useDxText } from '@/components/domain/diagnosis'
import { ResultBody, resultKind } from '@/components/domain/ResultView'
import { PrintPage, SignLine } from '@/components/print/PrintPage'
import { useDb } from '@/data/db'
import { rxEndDate, stayDays, stayLocation } from '@/domain/clinic'
import { ageYears, dateOf, nowISO } from '@/domain/dates'
import { fmtDate, fmtDateTime, fmtPhone, patientName, shortName, staffName } from '@/domain/format'
import { categoryLabel, diagnosisKindLabel, outcomeLabel, routeShort, sexLabel } from '@/domain/labels'
import type { Diagnosis, ID, ISODateTime, Order, Prescription, Visit } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { keepWholeOnPrint } from '@/pages/lab/labUtil'

/**
 * To'liq elektron kasallik tarixi (A4): bemor ma'lumotlari, tashxislar ro'yxati, so'ng xronologik
 * tartibda qabullar (shikoyat, ko'rik, tashxis, tavsiya, retsept, yo'llanmalar natijalari),
 * statsionar davrlari (tayinlovlar, kundalik, tekshiruvlar) va alohida tahlillar.
 */
export default function HistoryPrint() {
  const { id } = useParams()
  const db = useDb()
  const tr = useTr()
  const loc = useLoc()
  const dxText = useDxText()

  const patient = db.patients.find((p) => p.id === id)
  if (!patient)
    return (
      <PrintPage title={tr('Kasallik tarixi', 'История болезни')}>
        <div className="py-10 text-center text-slate-500">{tr('Bemor topilmadi', 'Пациент не найден')}</div>
      </PrintPage>
    )

  const staff = (sid: ID | undefined) => db.staff.find((s) => s.id === sid)
  const asc = <T,>(list: T[], at: (x: T) => string) => [...list].sort((a, b) => at(a).localeCompare(at(b)))

  const visits = asc(
    db.visits.filter((v) => v.patientId === patient.id && (v.status === 'done' || v.status === 'in_progress')),
    (v) => v.startedAt ?? v.createdAt,
  )
  const stays = asc(
    db.stays.filter((s) => s.patientId === patient.id),
    (s) => s.admittedAt,
  )
  const orders = asc(
    db.orders.filter((o) => o.patientId === patient.id && o.status !== 'cancelled' && o.status !== 'unpaid'),
    (o) => o.createdAt,
  )
  const rx = db.prescriptions.filter((r) => r.patientId === patient.id)

  const visitIds = new Set(visits.map((v) => v.id))
  const stayIds = new Set(stays.map((s) => s.id))
  const ordersOfVisit = (vid: ID) => orders.filter((o) => o.visitId === vid)
  const ordersOfStay = (sid: ID) => orders.filter((o) => o.stayId === sid && !(o.visitId && visitIds.has(o.visitId)))
  const standalone = orders.filter((o) => !(o.visitId && visitIds.has(o.visitId)) && !(o.stayId && stayIds.has(o.stayId)))

  // barcha tashxislar (takrorlanmas, birinchi aniqlangan sanasi bilan)
  const dxFirst = new Map<string, { d: Diagnosis; at: ISODateTime }>()
  const addDx = (list: Diagnosis[] | undefined, at: ISODateTime) => {
    for (const d of list ?? []) {
      const key = (d.code ?? d.text).toLowerCase()
      if (!dxFirst.has(key)) dxFirst.set(key, { d, at })
    }
  }
  for (const v of visits) addDx(v.diagnoses, v.createdAt)
  for (const s of stays) {
    addDx(s.admissionDiagnosis, s.admittedAt)
    if (s.dischargedAt) addDx(s.finalDiagnosis, s.dischargedAt)
  }

  type Ev = { at: ISODateTime; node: ReactNode }
  const events: Ev[] = [
    ...visits.map((v) => ({ at: v.startedAt ?? v.createdAt, node: <VisitBlock key={`v${v.id}`} visit={v} orders={ordersOfVisit(v.id)} rx={rx.filter((r) => r.visitId === v.id && !r.stayId)} /> })),
    ...stays.map((s) => ({
      at: s.admittedAt,
      node: (
        <Block
          key={`s${s.id}`}
          at={s.admittedAt}
          title={tr(`Statsionar davolanish — kasallik tarixi № ${s.no}`, `Стационарное лечение — история болезни № ${s.no}`)}
          who={(() => {
            const d = staff(s.doctorId)
            return d ? `${tr('Davolovchi vrach', 'Лечащий врач')}: ${staffName(d)}` : undefined
          })()}
          tone="stay"
        >
          {(() => {
            const l = stayLocation(db, s)
            const days = stayDays(s, s.dischargedAt ? dateOf(s.dischargedAt) : undefined)
            return (
              <Row label={tr('Muddat', 'Период')}>
                {fmtDate(s.admittedAt)} — {s.dischargedAt ? fmtDate(s.dischargedAt) : tr('hozirgacha', 'по настоящее время')} ({tr(`${days} kun`, `${days} дн.`)})
                {l.room && ` · ${tr(`${l.floorNumber}-qavat, ${l.room.number}-palata`, `${l.floorNumber} этаж, палата ${l.room.number}`)}`}
                {s.dayCare && ` · ${tr('kunduzgi statsionar', 'дневной стационар')}`}
              </Row>
            )
          })()}
          <DxRows label={tr('Qabul tashxisi', 'Диагноз при поступлении')} list={s.admissionDiagnosis} />
          {s.finalDiagnosis?.length ? <DxRows label={tr('Yakuniy tashxis', 'Заключительный диагноз')} list={s.finalDiagnosis} /> : null}
          {s.outcome && <Row label={tr('Davolash natijasi', 'Исход лечения')}>{outcomeLabel(tr, s.outcome)}</Row>}
          <RxRows list={rx.filter((r) => r.stayId === s.id)} label={tr('Tayinlovlar', 'Назначения')} />
          {!!s.exams?.length && (
            <Row label={tr("Shifokorlar ko'rigi", 'Осмотр врачей')}>
              <ul className="space-y-0.5">
                {asc(s.exams, (e) => e.at).map((e) => (
                  <li key={e.id} className="whitespace-pre-line">
                    <span className="text-slate-500 tabular-nums">{fmtDateTime(e.at)}</span> <span className="text-slate-500">({shortName(staff(e.doctorId)?.fullName)})</span> — {e.text}
                  </li>
                ))}
              </ul>
            </Row>
          )}
          {s.diary.length > 0 && (
            <Row label={tr('Kundalik', 'Дневник')}>
              <ul className="space-y-0.5">
                {asc(s.diary, (d) => d.at).map((d) => (
                  <li key={d.id}>
                    <span className="text-slate-500 tabular-nums">{fmtDateTime(d.at)}</span> <span className="text-slate-500">({shortName(staff(d.doctorId)?.fullName)})</span> — {d.text}
                  </li>
                ))}
              </ul>
            </Row>
          )}
          <OrdersRows orders={ordersOfStay(s.id)} />
        </Block>
      ),
    })),
    ...standalone.map((o) => ({
      at: o.createdAt,
      node: (
        <Block key={`o${o.id}`} at={o.doneAt ?? o.createdAt} title={loc(o.title)} who={categoryLabel(tr, o.category)} tone="order">
          <OrderResult order={o} bare />
        </Block>
      ),
    })),
  ].sort((a, b) => a.at.localeCompare(b.at))

  // mas'ul vrach — oxirgi statsionar yoki oxirgi qabul vrachi
  const responsible = staff(stays.at(-1)?.doctorId ?? visits.at(-1)?.doctorId)
  const blood = patient.bloodGroup ? `${patient.bloodGroup}${patient.rh ? ` Rh${patient.rh}` : ''}` : '—'

  return (
    <PrintPage
      title={tr('Elektron kasallik tarixi', 'Электронная история болезни')}
      subtitle={
        <>
          {tr('Ambulator karta', 'Амбулаторная карта')} № {patient.cardNo}
          {stays.length > 0 && (
            <>
              {' · '}
              {tr('Statsionar karta', 'Карта стационара')} № {stays.map((s) => s.no).join(', ')}
            </>
          )}
        </>
      }
      footer={
        <div className="flex items-end justify-between gap-6">
          <SignLine label={tr('Mas\'ul vrach', 'Ответственный врач')} name={responsible ? staffName(responsible) : undefined} />
          <div className="text-[11px] text-slate-500">
            {tr('Chop etilgan', 'Распечатано')}: {fmtDateTime(nowISO())}
          </div>
        </div>
      }
    >
      {/* bemor */}
      <div className="mb-4 grid grid-cols-2 gap-x-8 gap-y-1 rounded-lg border border-slate-300 px-3 py-2 text-[12px]">
        <Line wide label={tr('F.I.Sh.', 'Ф.И.О.')} value={<b className="text-[13px]">{patientName(patient)}</b>} />
        <Line label={tr("Tug'ilgan sana", 'Дата рождения')} value={`${fmtDate(patient.birthDate)} (${ageYears(patient.birthDate)} ${tr('yosh', 'лет')})`} />
        <Line label={tr('Jinsi', 'Пол')} value={sexLabel(tr, patient.sex)} />
        <Line label={tr('Telefon', 'Телефон')} value={fmtPhone(patient.phone)} />
        <Line label={tr('Qon guruhi', 'Группа крови')} value={blood} />
        <Line wide label={tr('Manzil', 'Адрес')} value={patient.address || '—'} />
        <Line wide label={tr('Ish joyi', 'Место работы')} value={patient.workplace || '—'} />
        <Line wide label={tr("Dorilarning nojo'ya ta'siri (allergiya)", 'Непереносимость лекарств (аллергия)')} value={<b>{patient.allergies || tr("yo'q", 'нет')}</b>} />
      </div>

      {/* tashxislar */}
      <Section title={tr('Tashxislar', 'Диагнозы')}>
        {dxFirst.size === 0 ? (
          <div className="text-[12px] text-slate-500">—</div>
        ) : (
          <table className="w-full border-collapse text-[12px]">
            <tbody>
              {[...dxFirst.values()].map(({ d, at }, i) => (
                <tr key={i}>
                  <td className="w-16 border border-slate-300 px-2 py-1 font-semibold tabular-nums">{d.code ?? '—'}</td>
                  <td className="border border-slate-300 px-2 py-1">{dxText(d)}</td>
                  <td className="w-28 border border-slate-300 px-2 py-1 text-slate-500 tabular-nums">{fmtDate(at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title={tr('Xronologiya', 'Хронология')}>
        {events.length === 0 ? <div className="text-[12px] text-slate-500">{tr("Hali yozuvlar yo'q", 'Записей пока нет')}</div> : <div className="space-y-4">{events.map((e) => e.node)}</div>}
      </Section>
    </PrintPage>
  )

  // ─────────── ichki bloklar (closure: db, tr, loc) ───────────

  function VisitBlock({ visit: v, orders: list, rx: rxList }: { visit: Visit; orders: Order[]; rx: Prescription[] }) {
    const d = staff(v.doctorId)
    const vit = v.vitals
    const vitals = vit
      ? [
          vit.bp && `${tr('AQB', 'АД')} ${vit.bp}`,
          vit.pulse && `${tr('puls', 'пульс')} ${vit.pulse}`,
          vit.temp && `t° ${vit.temp}`,
          vit.spo2 && `SpO₂ ${vit.spo2}%`,
          vit.weight && `${tr('vazn', 'вес')} ${vit.weight} kg`,
          vit.height && `${tr("bo'y", 'рост')} ${vit.height} sm`,
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
    return (
      <Block
        at={v.startedAt ?? v.createdAt}
        title={`${tr("Vrach ko'rigi", 'Приём врача')}${v.followUp ? ` (${tr("qayta ko'rik", 'повторный')})` : ''}`}
        who={d ? `${staffName(d)}${d.specialty ? ` — ${loc(d.specialty)}` : ''}` : undefined}
      >
        {v.complaints && <Row label={tr('Shikoyatlar', 'Жалобы')}>{v.complaints}</Row>}
        {v.anamnesis && <Row label={tr('Anamnez', 'Анамнез')}>{v.anamnesis}</Row>}
        {v.examination && <Row label={tr("Ob'ektiv ko'rik", 'Объективно')}>{v.examination}</Row>}
        {vitals && <Row label={tr("Ko'rsatkichlar", 'Показатели')}>{vitals}</Row>}
        <DxRows label={tr('Tashxis', 'Диагноз')} list={v.diagnoses} />
        {v.recommendations && <Row label={tr('Tavsiyalar', 'Рекомендации')}>{v.recommendations}</Row>}
        <RxRows list={rxList} label={tr('Retsept', 'Рецепт')} />
        {v.nextVisitDate && <Row label={tr("Qayta ko'rik", 'Повторный приём')}>{fmtDate(v.nextVisitDate)}</Row>}
        <OrdersRows orders={list} />
      </Block>
    )
  }

  function DxRows({ label, list }: { label: string; list: Diagnosis[] | undefined }) {
    if (!list?.length) return null
    return (
      <Row label={label}>
        <ul>
          {list.map((d, i) => (
            <li key={i}>
              {d.code && <b className="tabular-nums">{d.code} </b>}
              {dxText(d)}
              {list.length > 1 && <span className="text-slate-500"> ({diagnosisKindLabel(tr, d.kind).toLowerCase()})</span>}
            </li>
          ))}
        </ul>
      </Row>
    )
  }

  function RxRows({ list, label }: { list: Prescription[]; label: string }) {
    if (!list.length) return null
    return (
      <Row label={label}>
        <ul>
          {asc(list, (r) => r.createdAt).map((r) => (
            <li key={r.id}>
              <b>{r.drug}</b> {r.dose} — {routeShort(tr, r.route)}, {r.times.join(', ')}, {tr(`${r.days} kun`, `${r.days} дн.`)} ({fmtDate(r.startDate)}–{fmtDate(rxEndDate(r))})
              {r.status === 'stopped' && <span className="text-slate-500"> · {tr("to'xtatilgan", 'отменено')}</span>}
              {r.note && <span className="text-slate-500"> · {r.note}</span>}
            </li>
          ))}
        </ul>
      </Row>
    )
  }

  function OrdersRows({ orders: list }: { orders: Order[] }) {
    if (!list.length) return null
    return (
      <div className="mt-1.5 space-y-2">
        <div className="text-[11.5px] font-bold tracking-wide text-slate-600 uppercase break-after-avoid">{tr('Tekshiruvlar va muolajalar', 'Обследования и процедуры')}</div>
        {list.map((o) => (
          <OrderResult key={o.id} order={o} />
        ))}
      </div>
    )
  }

  function OrderResult({ order: o, bare }: { order: Order; bare?: boolean }) {
    const kind = resultKind(o)
    const course = o.category === 'physio' || o.category === 'massage'
    // kichik tahlil jadvali butun turadi; katta natija (UZI bayonnomasi, uzun jadval) bo'sh joy qoldirmay shu varaqdan
    // boshlanib keyingisida davom etadi — avval butunligicha keyingi varaqqa o'tib, yarim bet bo'sh qolardi
    return (
      <div className={keepWholeOnPrint(db, o) ? 'break-inside-avoid' : undefined}>
        {!bare && (
          <div className="mb-1 flex items-baseline gap-2 text-[12px] break-after-avoid">
            <b className="text-brand-900">{loc(o.title)}</b>
            <span className="text-slate-500">
              · {categoryLabel(tr, o.category)} · {fmtDate(o.doneAt ?? o.createdAt)}
            </span>
          </div>
        )}
        {o.note && (
          <div className="mb-1 text-[12px] text-slate-600 break-after-avoid">
            {course ? tr('Soha', 'Область') : tr('Izoh', 'Примечание')}: {o.note}
          </div>
        )}
        {kind ? (
          <ResultBody order={o} print />
        ) : course ? (
          <div className="text-[12px] text-slate-600">
            {tr('Seanslar', 'Сеансы')}: {o.sessions?.length ?? 0}/{o.qty}
            {o.sessions?.length ? ` (${fmtDate(o.sessions[0].at)} — ${fmtDate(o.sessions[o.sessions.length - 1].at)})` : ''}
          </div>
        ) : (
          <div className="text-[12px] text-slate-500 italic">{tr('Natija hali tayyor emas', 'Результат ещё не готов')}</div>
        )}
      </div>
    )
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4">
      <div className="mb-1.5 border-b-2 border-brand-700 pb-0.5 text-[13px] font-bold tracking-wide text-brand-900 uppercase break-after-avoid">{title}</div>
      {children}
    </section>
  )
}

function Block({ at, title, who, tone, children }: { at: ISODateTime; title: string; who?: string; tone?: 'stay' | 'order'; children: ReactNode }) {
  return (
    <article className={tone === 'stay' ? 'rounded-md border border-brand-300 px-3 py-2' : 'border-l-2 border-brand-300 pl-3'}>
      {/* sana va sarlavha varaq oxirida yolg'iz qolmaydi — mazmuni bilan birga */}
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-[12.5px] break-after-avoid">
        <span className="rounded bg-brand-50 px-1.5 py-0.5 font-semibold text-brand-800 tabular-nums print:bg-transparent print:px-0">{fmtDateTime(at)}</span>
        <b className="text-slate-900">{title}</b>
        {who && <span className="text-slate-600">· {who}</span>}
      </div>
      <div className="space-y-1">{children}</div>
    </article>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9.5rem_1fr] gap-2 text-[12px] leading-snug">
      <div className="text-slate-500">{label}:</div>
      <div className="whitespace-pre-line">{children}</div>
    </div>
  )
}

function Line({ label, value, wide }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <span className="text-slate-500">{label}:</span> {value}
    </div>
  )
}
