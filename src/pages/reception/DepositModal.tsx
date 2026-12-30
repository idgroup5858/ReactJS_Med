import { Banknote, Printer, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { addDeposit, cancelDeposit } from '@/data/actions'
import { useDb } from '@/data/db'
import { stayBill } from '@/domain/clinic'
import { fmtDateTime, fmtMoney, fmtSum, shortName } from '@/domain/format'
import { PAY_METHODS, payMethodLabel } from '@/domain/labels'
import { DEFAULT_DEPOSIT, stayDeposits } from '@/domain/payments'
import type { Payment, PayMethod, Stay } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { printInFrame } from '@/lib/printFrame'
import { confirmDialog, toast } from '@/lib/swal'
import { digits, PAY_ICONS } from './billing'

/** Statsionar bemordan oldindan to'lov: qabul qilish (chek chiqadi), oldingilari, xato kiritilganini bekor qilish. */
export function DepositModal({ stay, onClose }: { stay: Stay; onClose: () => void }) {
  const tr = useTr()
  const db = useDb()
  const patient = db.patients.find((p) => p.id === stay.patientId)
  const deposits = stayDeposits(db, stay.id)
  const prepaid = deposits.reduce((s, p) => s + p.amount, 0)
  const total = stayBill(db, stay).total
  // birinchi marta — standart summa yozilgan turadi, keyingilarida kassir o'zi kiritadi
  const [value, setValue] = useState(deposits.length ? '' : String(DEFAULT_DEPOSIT))
  const [method, setMethod] = useState<PayMethod>('cash')
  const [busy, run] = useBusy()
  const amount = digits(value)

  const submit = () => {
    if (!amount) return
    void run(async () => {
      const payment = await addDeposit(stay.id, { amount, method })
      toast(tr(`Oldindan to'lov qabul qilindi · chek №${payment.no}`, `Предоплата принята · чек №${payment.no}`))
      printInFrame(`/print/receipt/${payment.id}`)
      onClose()
    })
  }

  const cancel = async (p: Payment) => {
    const ok = await confirmDialog(
      tr("Oldindan to'lov bekor qilinsinmi?", 'Отменить предоплату?'),
      tr(
        `Chek №${p.no} · ${fmtSum(p.amount)} (${payMethodLabel(tr, p.method)}). Bemorga qaytarilgan deb yoziladi.`,
        `Чек №${p.no} · ${fmtSum(p.amount)} (${payMethodLabel(tr, p.method)}). Будет записан возврат пациенту.`,
      ),
      tr('Ha, bekor qilish', 'Да, отменить'),
      true,
      tr("Yo'q", 'Нет'),
    )
    if (!ok) return
    await run(async () => {
      await cancelDeposit(stay.id, p.id)
      toast(tr("Oldindan to'lov bekor qilindi", 'Предоплата отменена'), 'info')
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={Banknote}
      title={tr("Oldindan to'lov", 'Предоплата')}
      subtitle={tr(`Kasallik tarixi № ${stay.no}`, `История болезни № ${stay.no}`)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr('Yopish', 'Закрыть')}
          </Button>
          <Button variant="primary" icon={Banknote} disabled={!amount} loading={busy} onClick={submit}>
            {tr(`Qabul qilish · ${fmtMoney(amount)}`, `Принять · ${fmtMoney(amount)}`)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {patient && <PatientHeader patient={patient} compact />}
        <Field label={tr("Summa, so'm", 'Сумма, сум')}>
          <input
            autoFocus
            className="input text-right text-lg font-semibold tabular-nums"
            inputMode="numeric"
            placeholder="0"
            value={amount ? fmtMoney(amount) : ''}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 9))}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </Field>
        <Field group label={tr("To'lov usuli", 'Способ оплаты')}>
          <div className="grid grid-cols-3 gap-2">
            {PAY_METHODS.map((m) => {
              const Icon = PAY_ICONS[m]
              const on = method === m
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setMethod(m)}
                  className={cx(
                    'flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 px-2 py-2.5 text-[13px] font-semibold transition',
                    on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-600 hover:border-brand-200',
                  )}
                >
                  <Icon size={20} className={on ? 'text-brand-600' : 'text-slate-400'} />
                  {payMethodLabel(tr, m)}
                </button>
              )
            })}
          </div>
        </Field>

        {deposits.length > 0 && (
          <div>
            <span className="label">{tr('Qabul qilinganlar', 'Уже принято')}</span>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {deposits.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-800 tabular-nums">{fmtSum(p.amount)}</div>
                    <div className="text-xs text-slate-500">
                      №{p.no} · {fmtDateTime(p.createdAt)} · {payMethodLabel(tr, p.method)} · {shortName(db.staff.find((s) => s.id === p.cashierId)?.fullName)}
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" icon={Printer} title={tr('Chekni qayta chop etish', 'Повторно напечатать чек')} onClick={() => printInFrame(`/print/receipt/${p.id}`)} />
                  <Button size="sm" variant="ghost" icon={Undo2} title={tr('Bekor qilish (xato kiritilgan)', 'Отменить (введено по ошибке)')} disabled={busy} onClick={() => void cancel(p)} className="text-rose-600" />
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 rounded-xl bg-sky-soft/60 px-4 py-2.5 text-[13px] text-slate-600 tabular-nums">
          <span>
            {tr('Bugungi hisob', 'Счёт на сегодня')}: <b className="text-brand-900">{fmtSum(total)}</b>
          </span>
          <span>
            {tr("Oldindan to'langan", 'Предоплата')}: <b className="text-brand-900">{fmtSum(prepaid)}</b>
          </span>
        </div>
      </div>
    </Modal>
  )
}
