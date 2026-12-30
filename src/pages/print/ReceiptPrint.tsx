import { useParams } from 'react-router'
import logoReceipt from '@/assets/logo-receipt.png'
import { Cut, Row, ThermalPage } from '@/components/print/ThermalPage'
import { useDb } from '@/data/db'
import { fmtDateTime, fmtMoney, patientName, shortName } from '@/domain/format'
import { payMethodLabel } from '@/domain/labels'
import { isDeposit, paymentTenders } from '@/domain/payments'
import { useLoc, useTr } from '@/i18n'

/** To'lov cheki (kassa) — 80 mm termal chek printer uchun. */
export default function ReceiptPrint() {
  const { id } = useParams()
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const s = db.settings
  const payment = db.payments.find((p) => p.id === id)

  if (!payment) {
    return (
      <ThermalPage ready={false}>
        <div className="py-8 text-center">
          <div className="font-bold">{tr('Chek topilmadi', 'Чек не найден')}</div>
          <div className="mt-1 text-[11px] break-all">{id}</div>
        </div>
      </ThermalPage>
    )
  }

  const patient = db.patients.find((p) => p.id === payment.patientId)
  const cashier = db.staff.find((x) => x.id === payment.cashierId)
  const doctors = payment.lines.flatMap((l) => {
    const v = l.kind === 'visit' ? db.visits.find((x) => x.id === l.refId) : undefined
    return v ? [{ v, d: db.staff.find((x) => x.id === v.doctorId) }] : []
  })
  const tenders = paymentTenders(payment)
  const refund = payment.amount < 0
  const subtotal = payment.subtotal ?? payment.amount + (payment.discount?.amount ?? 0)

  return (
    <ThermalPage>
      {/* sarlavha */}
      <div className="text-center">
        <img src={logoReceipt} alt="Vita Med" className="mx-auto w-[46mm]" />
        <div className="mt-1.5 text-[12.5px] leading-tight font-bold uppercase">{s.legalName || s.name}</div>
        {s.address && <div className="mt-0.5 text-[10.5px] leading-tight">{s.address}</div>}
        {s.phone && (
          <div className="text-[10.5px]">
            {tr('Tel', 'Тел')}: {s.phone}
          </div>
        )}
      </div>

      <Cut />
      <div className="text-center">
        <div className="text-[14px] font-extrabold tracking-wide uppercase">
          {refund ? tr('Qaytarish cheki', 'Чек возврата') : tr("To'lov cheki", 'Чек оплаты')} № {payment.no}
        </div>
        <div className="text-[11px] tabular-nums">{fmtDateTime(payment.createdAt)}</div>
      </div>

      <Cut />
      <div className="space-y-0.5 text-[11.5px]">
        <div>
          <span>{tr('Bemor', 'Пациент')}: </span>
          <b>{patientName(patient)}</b>
        </div>
        {patient?.cardNo && <Row label={tr('Karta raqami', 'Номер карты')} value={patient.cardNo} />}
      </div>

      {/* xizmatlar */}
      <Cut />
      <div className="space-y-1">
        {payment.lines.map((l, i) => (
          <div key={`${l.refId}-${i}`} className="flex items-start gap-1.5">
            <span className="w-4 shrink-0 tabular-nums">{i + 1}.</span>
            <span className="min-w-0 flex-1 break-words">{loc(l.title)}</span>
            {/* xizmat narxi (chegirmagacha); chegirma pastda alohida */}
            <span className="shrink-0 font-semibold tabular-nums">{fmtMoney(l.gross ?? l.amount)}</span>
          </div>
        ))}
      </div>

      {/* jami */}
      <Cut />
      {payment.discount && (
        <div className="mb-1 space-y-0.5">
          <Row label={tr('Jami', 'Итого')} value={fmtMoney(subtotal)} />
          <Row label={`${tr('Chegirma', 'Скидка')}${payment.discount.percent ? ` ${payment.discount.percent}%` : ''}`} value={`−${fmtMoney(payment.discount.amount)}`} />
          {payment.discount.reason && <div className="text-[10.5px] italic">({payment.discount.reason})</div>}
        </div>
      )}
      <Row
        className="border-y-2 border-black py-1 text-[15px] font-extrabold"
        label={refund ? tr('BEMORGA QAYTARILDI', 'ВОЗВРАЩЕНО ПАЦИЕНТУ') : tr("JAMI TO'LANDI", 'ИТОГО ОПЛАЧЕНО')}
        value={`${fmtMoney(Math.abs(payment.amount))} ${tr("so'm", 'сум')}`}
      />

      {/* to'lov usuli */}
      <div className="mt-1.5 space-y-0.5 text-[11.5px]">
        {payment.method === 'mixed' ? (
          <>
            <div>
              {tr("To'lov usuli", 'Способ оплаты')}: <b>{payMethodLabel(tr, 'mixed')}</b>
            </div>
            {tenders.map((t) => (
              <Row key={t.method} className="pl-3" label={`— ${payMethodLabel(tr, t.method)}`} value={fmtMoney(t.amount)} />
            ))}
          </>
        ) : (
          <Row label={refund ? tr('Qaytarish usuli', 'Способ возврата') : tr("To'lov usuli", 'Способ оплаты')} value={<b>{payMethodLabel(tr, payment.method)}</b>} />
        )}
      </div>
      {isDeposit(payment) && !refund && (
        <div className="mt-1.5 text-center text-[10.5px] leading-tight">
          {tr('Bu summa statsionardan chiqishdagi yakuniy hisobdan ayiriladi. Chekni saqlang.', 'Эта сумма вычитается из итогового счёта при выписке. Сохраните чек.')}
        </div>
      )}

      {/* navbat raqami — vrach ko'rigi uchun */}
      {doctors.length > 0 && (
        <>
          <Cut />
          <div className="space-y-1.5">
            {doctors.map(({ v, d }) => (
              <div key={v.id} className="border-2 border-black px-2 py-1.5 text-center">
                <div className="text-[10.5px] font-bold tracking-wider uppercase">{tr('Navbat raqami', 'Номер очереди')}</div>
                <div className="text-[32px] leading-none font-black tabular-nums">{v.queueNo}</div>
                <div className="mt-1 text-[11px] leading-tight">
                  {shortName(d?.fullName)} · {loc(d?.specialty)}
                  {d?.cabinet && ` · ${tr('kabinet', 'каб.')} ${d.cabinet}`}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Cut />
      <Row className="text-[11.5px]" label={tr('Kassir', 'Кассир')} value={shortName(cashier?.fullName)} />
      {doctors.length > 0 && s.freeFollowUpDays > 0 && (
        <div className="mt-1.5 text-center text-[10.5px] leading-tight">
          {tr(
            `Shu vrachga ${s.freeFollowUpDays} kun ichida qayta ko'rik bepul. Chekni saqlang.`,
            `Повторный приём у того же врача в течение ${s.freeFollowUpDays} дней — бесплатно. Сохраните чек.`,
          )}
        </div>
      )}
      <div className="mt-2 text-center text-[12px] font-bold">{tr("Salomat bo'ling!", 'Будьте здоровы!')}</div>
    </ThermalPage>
  )
}
