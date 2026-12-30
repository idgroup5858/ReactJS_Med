import { useParams } from 'react-router'
import { diagnosisText, mainDiagnosis } from '@/components/domain/diagnosis'
import { PrintPage, SignLine } from '@/components/print/PrintPage'
import { useDb } from '@/data/db'
import { stayBill } from '@/domain/clinic'
import { fmtDate, fmtDateTime, fmtMoney, patientName, shortName } from '@/domain/format'
import { paymentMethodText } from '@/domain/labels'
import { stayDeposits } from '@/domain/payments'
import { useTr } from '@/i18n'
import { StayBillTable } from '@/pages/reception/billingUi'

/** Statsionar yakuniy hisobi: palata kunlari + statsionar hisobidagi xizmatlar, to'lov holati, imzolar. :id — stay id (yoki payment id). */
export default function StayBillPrint() {
  const { id } = useParams()
  const tr = useTr()
  const db = useDb()
  const stay = db.stays.find((s) => s.id === id) ?? db.stays.find((s) => s.paymentId === id)

  if (!stay) {
    return (
      <PrintPage title={tr('Hisob topilmadi', 'Счёт не найден')}>
        <div className="py-10 text-center text-slate-500">{id}</div>
      </PrintPage>
    )
  }

  const patient = db.patients.find((p) => p.id === stay.patientId)
  const doctor = db.staff.find((s) => s.id === stay.doctorId)
  const payment = stay.paymentId ? db.payments.find((p) => p.id === stay.paymentId) : undefined
  const cashier = payment ? db.staff.find((s) => s.id === payment.cashierId) : undefined
  const bill = stayBill(db, stay)
  const dx = mainDiagnosis(stay.finalDiagnosis?.length ? stay.finalDiagnosis : stay.admissionDiagnosis)
  const deposits = stayDeposits(db, stay.id)
  const prepaid = deposits.reduce((s, p) => s + p.amount, 0)
  const discount = payment?.discount?.amount ?? 0
  // to'langan ishlar (chegirmagacha, oldindan to'lovni ayirmasdan) hozirgi hisob bilan solishtiriladi
  const paidMismatch = payment && payment.lines.reduce((s, l) => s + (l.kind === 'deposit' ? 0 : (l.gross ?? l.amount)), 0) !== bill.total
  // yakuniy: to'langani (yopilgan bo'lsa) yoki to'lanishi kerak bo'lgani; manfiy — bemorga qaytariladi
  const rest = payment ? payment.amount : bill.total - prepaid

  const info: [string, string][] = [
    [tr('Bemor', 'Пациент'), patientName(patient)],
    [tr('Karta / tarix raqami', '№ карты / истории'), `${patient?.cardNo ?? '—'} / ${stay.no}`],
    [tr('Yotqizilgan', 'Поступил'), fmtDateTime(stay.admittedAt)],
    [tr('Chiqarilgan', 'Выписан'), stay.dischargedAt ? fmtDateTime(stay.dischargedAt) : tr('hali statsionarda', 'ещё в стационаре')],
    [tr("O'rin kunlari", 'Койко-дни'), String(bill.days)],
    [tr('Davolovchi vrach', 'Лечащий врач'), shortName(doctor?.fullName)],
    [tr('Tashxis', 'Диагноз'), dx ? diagnosisText(dx) : '—'],
  ]

  return (
    <PrintPage
      title={tr('Statsionar davolanish hisobi', 'Счёт за стационарное лечение')}
      subtitle={tr(`Kasallik tarixi № ${stay.no}`, `История болезни № ${stay.no}`)}
      footer={
        <div className="grid grid-cols-2 gap-x-10 gap-y-6">
          <SignLine label={tr('Kassir', 'Кассир')} name={shortName(cashier?.fullName)} />
          <SignLine label={tr('Davolovchi vrach', 'Лечащий врач')} name={shortName(doctor?.fullName)} />
          <SignLine label={tr('Bosh vrach', 'Главный врач')} name={shortName(db.settings.chiefDoctor)} />
          <SignLine label={tr('Bemor (qarindoshi)', 'Пациент (родственник)')} />
        </div>
      }
    >
      <table className="mb-4 w-full text-[12.5px]">
        <tbody>
          {info.map(([k, v]) => (
            <tr key={k}>
              <td className="w-48 py-0.5 pr-2 align-top whitespace-nowrap text-slate-500">{k}:</td>
              <td className="py-0.5 font-medium">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <StayBillTable bill={bill} print />

      <div className="mt-4 flex items-start justify-between gap-6 text-[12.5px]">
        <div className="flex-1">
          {payment ? (
            <div className="rounded border border-slate-400 px-3 py-2">
              <div className="font-bold">{tr("TO'LANDI", 'ОПЛАЧЕНО')}</div>
              <div>
                <span className="whitespace-nowrap">
                  {tr('Chek', 'Чек')} № {payment.no}
                </span>{' '}
                · <span className="whitespace-nowrap">{fmtDate(payment.createdAt)}</span>
                {payment.amount !== 0 && (
                  <>
                    {' '}
                    · {paymentMethodText(tr, payment)} · {payment.amount < 0 && `${tr('bemorga qaytarildi', 'возвращено пациенту')}: `}
                    <b className="whitespace-nowrap tabular-nums">{fmtMoney(Math.abs(payment.amount))}</b>
                  </>
                )}
              </div>
              {payment.discount && (
                <div className="mt-0.5">
                  {tr('Chegirma', 'Скидка')}
                  {payment.discount.percent ? ` ${payment.discount.percent}%` : ''}: <span className="whitespace-nowrap tabular-nums">−{fmtMoney(payment.discount.amount)}</span> <span className="text-slate-500">({payment.discount.reason})</span>
                </div>
              )}
              {paidMismatch && (
                <div className="mt-1 text-[11px] text-slate-500">
                  {tr("Hisob to'lovdan keyin o'zgargan — farqni tekshiring.", 'Счёт изменился после оплаты — проверьте разницу.')}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded border border-dashed border-slate-400 px-3 py-2 font-bold">{tr("TO'LANMAGAN", 'НЕ ОПЛАЧЕНО')}</div>
          )}
          {deposits.length > 0 && (
            <div className="mt-2 rounded border border-slate-400 px-3 py-2">
              <div className="font-bold">{tr("OLDINDAN TO'LANGAN", 'ПРЕДОПЛАТА')}</div>
              {deposits.map((p) => (
                <div key={p.id}>
                  <span className="whitespace-nowrap">
                    {tr('Chek', 'Чек')} № {p.no}
                  </span>{' '}
                  · <span className="whitespace-nowrap">{fmtDate(p.createdAt)}</span> · {paymentMethodText(tr, p)} · <b className="whitespace-nowrap tabular-nums">{fmtMoney(p.amount)}</b>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="text-right">
          {prepaid > 0 ? (
            <>
              <div className="text-slate-600 tabular-nums">
                {tr('Jami', 'Итого')}: {fmtMoney(bill.total)}
              </div>
              {discount > 0 && (
                <div className="text-slate-600 tabular-nums">
                  {tr('Chegirma', 'Скидка')}: −{fmtMoney(discount)}
                </div>
              )}
              <div className="text-slate-600 tabular-nums">
                {tr("Oldindan to'langan", 'Предоплата')}: −{fmtMoney(prepaid)}
              </div>
              <div className="mt-1 text-slate-500">
                {rest < 0
                  ? payment
                    ? tr('Bemorga qaytarildi', 'Возвращено пациенту')
                    : tr('Bemorga qaytariladi', 'К возврату пациенту')
                  : payment
                    ? tr("Chiqishda to'landi", 'Оплачено при выписке')
                    : tr("To'lashi kerak", 'К оплате')}
              </div>
              <div className="text-[18px] font-bold tabular-nums">{fmtMoney(Math.abs(rest))}</div>
            </>
          ) : payment?.discount ? (
            <>
              <div className="text-slate-500 tabular-nums line-through">{fmtMoney(bill.total)}</div>
              <div className="text-slate-500">{tr('Chegirma bilan', 'Со скидкой')}</div>
              <div className="text-[18px] font-bold tabular-nums">{fmtMoney(payment.amount)}</div>
            </>
          ) : (
            <>
              <div className="text-slate-500">{tr("Jami to'lov", 'Итого к оплате')}</div>
              <div className="text-[18px] font-bold tabular-nums">{fmtMoney(bill.total)}</div>
            </>
          )}
        </div>
      </div>
    </PrintPage>
  )
}
