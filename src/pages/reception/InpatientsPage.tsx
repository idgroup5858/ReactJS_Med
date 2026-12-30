import { Banknote, BedDouble, CalendarCheck, Eye, FileText, Hospital, LogOut, Printer, Receipt, Send, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useMe } from '@/app/session'
import { diagnosisText, mainDiagnosis } from '@/components/domain/diagnosis'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, InfoRow, PageHeader, SearchInput, StatTile } from '@/components/ui/misc'
import { Modal } from '@/components/ui/Modal'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { Tabs } from '@/components/ui/Tabs'
import { settleStay } from '@/data/actions'
import { useDb } from '@/data/db'
import { occupancyStats, stayBill, stayLocation } from '@/domain/clinic'
import { todayISO } from '@/domain/dates'
import { fmtDate, fmtDateTime, fmtMoney, norm, patientName, shortName } from '@/domain/format'
import { outcomeLabel } from '@/domain/labels'
import { stayPrepaid } from '@/domain/payments'
import type { Stay } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'
import { OrderModal } from '@/pages/doctor/orders'
import { checkoutProblemText, stayDue, useCheckout } from './billing'
import { CheckoutForm, CheckoutTotals, StayBillTable } from './billingUi'
import { DepositModal } from './DepositModal'

type Tab = 'active' | 'awaiting' | 'discharged'
const TABS: Tab[] = ['active', 'awaiting', 'discharged']

export default function InpatientsPage() {
  const tr = useTr()
  const db = useDb()
  // yotgan bemorni tekshiruv / xizmatga yo'llash — qabulxona (yo'llanma ulushi davolovchi vrachga)
  const canOrder = useMe().role === 'reception'
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab') as Tab | null
  const tab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : 'active'
  const [q, setQ] = useState('')
  const [billFor, setBillFor] = useState<string | null>(null)
  const [orderFor, setOrderFor] = useState<string | null>(null)
  const [depositFor, setDepositFor] = useState<string | null>(null)

  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params)
    next.set('tab', t)
    setParams(next, { replace: true })
  }

  const active = db.stays.filter((s) => s.status === 'active')
  const awaiting = db.stays.filter((s) => s.status === 'discharged' && !s.settled)
  const discharged = db.stays.filter((s) => s.status === 'discharged' && s.settled)
  const lists: Record<Tab, Stay[]> = { active, awaiting, discharged }
  const occ = occupancyStats(db)
  const month = todayISO().slice(0, 7)
  const dischargedThisMonth = db.stays.filter((s) => s.dischargedAt?.startsWith(month)).length

  const nq = norm(q)
  const rows = lists[tab]
    .filter((s) => {
      if (!nq) return true
      const p = db.patients.find((x) => x.id === s.patientId)
      return !!p && (norm(patientName(p)).includes(nq) || String(p.cardNo).includes(nq) || String(s.no).includes(nq))
    })
    .sort((a, b) => (tab === 'active' ? b.admittedAt.localeCompare(a.admittedAt) : (b.dischargedAt ?? '').localeCompare(a.dischargedAt ?? '')))
  const { page, setPage, pages, pageItems, total } = usePagination(rows, 15)

  const billStay = billFor ? db.stays.find((s) => s.id === billFor) : undefined
  const orderStay = orderFor ? db.stays.find((s) => s.id === orderFor && s.status === 'active') : undefined

  const depositStay = depositFor ? db.stays.find((s) => s.id === depositFor && !s.settled) : undefined

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Hospital}
        title={tr('Statsionar', 'Стационар')}
        subtitle={tr("Yotgan bemorlar va chiqishdagi hisob-kitob", 'Пациенты в стационаре и расчёт при выписке')}
        actions={
          <Button variant="secondary" icon={BedDouble} onClick={() => navigate('/wards')}>
            {tr('Palatalar xaritasi', 'Карта палат')}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={tr('Hozir yotgan', 'Сейчас в стационаре')} value={active.length} icon={BedDouble} />
        <StatTile label={tr("Band / jami o'rin", 'Занято / всего коек')} value={`${occ.occupied} / ${occ.total}`} hint={tr(`${occ.free} ta bo'sh`, `свободно: ${occ.free}`)} icon={Hospital} accent="aqua" />
        <StatTile
          label={tr('Hisob-kitob kutilmoqda', 'Ожидает расчёта')}
          value={awaiting.length}
          hint={awaiting.length ? fmtMoney(awaiting.reduce((s, st) => s + Math.max(0, stayDue(db, st)), 0)) : undefined}
          icon={Wallet}
          accent="amber"
        />
        <StatTile label={tr('Shu oy chiqarilgan', 'Выписано за месяц')} value={dischargedThisMonth} icon={LogOut} accent="navy" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          items={[
            { id: 'active', label: tr('Yotganlar', 'В стационаре'), icon: BedDouble, count: active.length },
            { id: 'awaiting', label: tr('Hisob-kitob kutilmoqda', 'Ожидают расчёта'), icon: Wallet, count: awaiting.length },
            { id: 'discharged', label: tr('Chiqarilganlar', 'Выписанные'), icon: LogOut, count: discharged.length },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="flex-1" />
        <SearchInput value={q} onChange={setQ} placeholder={tr('Ism, karta yoki tarix raqami…', 'ФИО, № карты или истории…')} className="w-full sm:w-72" />
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={tab === 'awaiting' ? Wallet : BedDouble}
            title={
              tab === 'active'
                ? tr('Statsionarda bemor yo‘q', 'В стационаре нет пациентов')
                : tab === 'awaiting'
                  ? tr('Hisob-kitob kutayotgan bemor yo‘q', 'Нет пациентов, ожидающих расчёта')
                  : tr('Chiqarilganlar yo‘q', 'Нет выписанных')
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Tarix №', '№ истории')}</th>
                    <th>{tr('Bemor', 'Пациент')}</th>
                    <th>{tr('Joyi', 'Место')}</th>
                    <th>{tr('Vrach', 'Врач')}</th>
                    <th>{tr('Muddat', 'Период')}</th>
                    <th>{tr('Tashxis', 'Диагноз')}</th>
                    <th className="text-right">{tab === 'active' ? tr('Joriy hisob', 'Текущий счёт') : tr('Summa', 'Сумма')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((s) => (
                    <StayRow key={s.id} stay={s} tab={tab} onBill={() => setBillFor(s.id)} onDeposit={() => setDepositFor(s.id)} onOrder={canOrder ? () => setOrderFor(s.id) : undefined} />
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} total={total} onChange={setPage} className="border-t border-slate-100" />
          </>
        )}
      </Card>

      {billStay && <SettleModal stay={billStay} onClose={() => setBillFor(null)} />}
      {depositStay && <DepositModal stay={depositStay} onClose={() => setDepositFor(null)} />}
      {orderStay && <OrderModal open onClose={() => setOrderFor(null)} patientId={orderStay.patientId} stayId={orderStay.id} />}
    </div>
  )
}

function StayRow({ stay, tab, onBill, onDeposit, onOrder }: { stay: Stay; tab: Tab; onBill: () => void; onDeposit: () => void; onOrder?: () => void }) {
  const tr = useTr()
  const db = useDb()
  const patient = db.patients.find((p) => p.id === stay.patientId)
  const doctor = db.staff.find((s) => s.id === stay.doctorId)
  const loc = stayLocation(db, stay)
  const bill = stayBill(db, stay)
  const prepaid = stayPrepaid(db, stay.id)
  const due = bill.total - prepaid
  const dx = mainDiagnosis(stay.finalDiagnosis?.length ? stay.finalDiagnosis : stay.admissionDiagnosis)
  return (
    <tr>
      <td className="font-semibold text-brand-800 tabular-nums">№ {stay.no}</td>
      <td>
        {patient ? (
          <Link to={`/patients/${patient.id}`} className="font-medium text-slate-800 hover:text-brand-600">
            {patientName(patient)}
          </Link>
        ) : (
          '—'
        )}
        <div className="mt-0.5 flex flex-wrap gap-1">
          {stay.emergency && <Badge tone="red">{tr('Shoshilinch', 'Экстренно')}</Badge>}
          {stay.dayCare && <Badge tone="violet">{tr('Kunduzgi', 'Дневной')}</Badge>}
          {stay.withCompanion && <Badge tone="gray">{tr('Qarovchi bilan', 'С уходом')}</Badge>}
        </div>
      </td>
      <td className="text-[13px] text-slate-700">
        <span className="whitespace-nowrap">
          {loc.floorNumber}-{tr('qavat', 'эт.')} · {loc.room?.number}-{tr('palata', 'пал.')} ·
        </span>{' '}
        <span className="whitespace-nowrap">
          {loc.bed}-{tr("o'rin", 'кой.')}
        </span>
      </td>
      <td className="text-[13px] text-slate-700">{shortName(doctor?.fullName)}</td>
      <td className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">
        {fmtDate(stay.admittedAt)}
        {stay.dischargedAt ? ` — ${fmtDate(stay.dischargedAt)}` : ''}
        <div className="text-xs text-slate-400">{tr(`${bill.days} kun`, `${bill.days} дн.`)}</div>
      </td>
      <td className="max-w-[125px] min-[1440px]:max-w-[180px] 2xl:max-w-[260px]">
        <div title={dx ? diagnosisText(dx) : undefined} className="truncate text-[13px] text-slate-700">{dx ? diagnosisText(dx) : '—'}</div>
        {stay.outcome && <div className="text-xs text-slate-400">{outcomeLabel(tr, stay.outcome)}</div>}
      </td>
      <td className="text-right whitespace-nowrap tabular-nums">
        <div className="font-semibold text-brand-900">{fmtMoney(bill.total)}</div>
        {prepaid > 0 && tab === 'discharged' && (
          <div className="text-xs text-slate-500">
            {tr('oldindan', 'предоплата')}: {fmtMoney(prepaid)}
          </div>
        )}
        {(tab === 'active' || (tab === 'awaiting' && prepaid > 0)) && (
          <Button size="sm" variant={prepaid > 0 ? 'ghost' : 'soft'} icon={Banknote} className="mt-1" onClick={onDeposit}>
            {prepaid > 0 ? tr(`Oldindan: ${fmtMoney(prepaid)}`, `Предоплата: ${fmtMoney(prepaid)}`) : tr("Oldindan to'lov", 'Предоплата')}
          </Button>
        )}
        {tab === 'awaiting' && prepaid > 0 && (
          <div className={due < 0 ? 'text-xs font-semibold text-rose-600' : 'text-xs font-semibold text-slate-700'}>
            {due < 0 ? tr('qaytariladi', 'вернуть') : tr('qoldi', 'осталось')}: {fmtMoney(Math.abs(due))}
          </div>
        )}
      </td>
      <td>
        <div className={cx('flex flex-wrap justify-end gap-1.5', tab === 'active' && 'min-w-[164px]')}>
          {tab === 'active' && (
            <>
              {onOrder && (
                <Button size="sm" variant="soft" icon={Send} onClick={onOrder}>
                  {tr("Yo'llash", 'Направить')}
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={Eye} onClick={onBill}>
                {tr('Hisob', 'Счёт')}
              </Button>
              <Link to={`/stays/${stay.id}`}>
                <span className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] font-semibold text-brand-700 hover:bg-brand-50">
                  <FileText size={15} /> {tr('Karta', 'Карта')}
                </span>
              </Link>
            </>
          )}
          {tab === 'awaiting' && (
            <Button size="sm" variant="primary" icon={Wallet} onClick={onBill}>
              {tr('Hisob-kitob', 'Расчёт')}
            </Button>
          )}
          {tab === 'discharged' && (
            <>
              <Badge tone="aqua" icon={CalendarCheck}>
                {tr("To'langan", 'Оплачено')}
              </Badge>
              <a
                href={`/print/stay-bill/${stay.id}`}
                target="_blank"
                rel="opener"
                title={tr('Hisobni chop etish', 'Печать счёта')}
                className="inline-grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-brand-50 hover:text-brand-700"
              >
                <Printer size={16} />
              </a>
            </>
          )}
        </div>
      </td>
    </tr>
  )
}

function SettleModal({ stay, onClose }: { stay: Stay; onClose: () => void }) {
  const tr = useTr()
  const db = useDb()
  const patient = db.patients.find((p) => p.id === stay.patientId)
  const doctor = db.staff.find((s) => s.id === stay.doctorId)
  const bill = stayBill(db, stay)
  const canSettle = stay.status === 'discharged' && !stay.settled
  const prepaid = stayPrepaid(db, stay.id)
  const co = useCheckout(bill.total, prepaid)
  const problem = checkoutProblemText(tr, co)
  const [busy, run] = useBusy()

  const submit = () => {
    if (co.problem) return
    // xato bo'lsa — xabar chiqadi, oyna ochiq qoladi
    void run(async () => {
      // hisob oynasi shu yerda — bosish paytida (birinchi await'dan oldin) ochiladi: to'lov javobidan keyin ochilsa,
      // brauzer uni "popup" deb bloklashi mumkin. Xato bo'lsa — yopiladi.
      const path = `/print/stay-bill/${stay.id}`
      const win = window.open('', '_blank')
      if (win) win.document.title = tr('Hisob-kitob…', 'Расчёт…')
      let payment
      try {
        payment = await settleStay({ stayId: stay.id, checkout: co.input, due: co.net })
      } catch (error) {
        win?.close()
        throw error
      }
      toast(tr(`Hisob-kitob yakunlandi · chek №${payment.no}`, `Расчёт завершён · чек №${payment.no}`))
      if (win && !win.closed) win.location.href = path
      else window.open(path, '_blank')
      onClose()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={canSettle ? Wallet : Receipt}
      title={canSettle ? tr('Chiqishdagi hisob-kitob', 'Расчёт при выписке') : tr('Joriy hisob (ma’lumot uchun)', 'Текущий счёт (для сведения)')}
      subtitle={tr(`Kasallik tarixi № ${stay.no}`, `История болезни № ${stay.no}`)}
      footer={
        canSettle ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              {tr('Bekor qilish', 'Отмена')}
            </Button>
            <Button variant="primary" icon={Wallet} disabled={!!co.problem} loading={busy} onClick={submit}>
              {co.net < 0
                ? tr(`Qaytarish va yopish · ${fmtMoney(-co.net)}`, `Вернуть и закрыть · ${fmtMoney(-co.net)}`)
                : co.net === 0 && prepaid > 0
                  ? tr('Hisobni yopish', 'Закрыть счёт')
                  : tr(`To'lovni qabul qilish · ${fmtMoney(co.net)}`, `Принять оплату · ${fmtMoney(co.net)}`)}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            {tr('Yopish', 'Закрыть')}
          </Button>
        )
      }
    >
      <div className="space-y-4">
        {patient && <PatientHeader patient={patient} compact />}
        <div className="grid gap-x-6 rounded-xl bg-sky-soft/70 px-4 py-2 sm:grid-cols-2">
          <InfoRow label={tr('Yotqizilgan', 'Поступил')}>{fmtDateTime(stay.admittedAt)}</InfoRow>
          <InfoRow label={tr('Chiqarilgan', 'Выписан')}>{stay.dischargedAt ? fmtDateTime(stay.dischargedAt) : tr('hali yotibdi', 'ещё в стационаре')}</InfoRow>
          <InfoRow label={tr('Davolovchi vrach', 'Лечащий врач')}>{shortName(doctor?.fullName)}</InfoRow>
          <InfoRow label={tr("O'rin kunlari", 'Койко-дни')}>{bill.days}</InfoRow>
        </div>
        {!canSettle && stay.status === 'active' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
            {tr(
              `Bemor hali statsionarda — hisob bugungi kun (${fmtDate(todayISO())}) holatiga. Yakuniy hisob-kitob vrach chiqargandan keyin qilinadi.`,
              `Пациент ещё в стационаре — счёт на сегодня. Итоговый расчёт — после выписки врачом.`,
            )}
          </div>
        )}
        <StayBillTable bill={bill} />
        {!canSettle && prepaid > 0 && (
          <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm text-slate-600 tabular-nums">
            <span>
              {tr("Oldindan to'langan", 'Предоплата')}: <b className="text-brand-900">{fmtMoney(prepaid)}</b>
            </span>
            <span>
              {bill.total >= prepaid ? tr('Qoldi', 'Осталось') : tr('Ortiqcha', 'Излишек')}: <b className="text-brand-900">{fmtMoney(Math.abs(bill.total - prepaid))}</b>
            </span>
          </div>
        )}
        {canSettle && (
          <div className="space-y-3 rounded-xl bg-sky-soft/60 p-4">
            <CheckoutForm co={co} />
            <CheckoutTotals co={co} className="text-right" />
            {problem && <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">{problem}</div>}
          </div>
        )}
      </div>
    </Modal>
  )
}
