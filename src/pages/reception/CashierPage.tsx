import { BedDouble, CheckSquare, Printer, Receipt, Square, Stethoscope, Trash2, UserRound, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useMe } from '@/app/session'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { Avatar, EmptyState, PageHeader, SearchInput, StatTile } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { cancelOrder, cancelVisit, pay } from '@/data/actions'
import { useDb } from '@/data/db'
import { unpaidItems, type UnpaidItem } from '@/domain/clinic'
import { isSameDay, todayISO } from '@/domain/dates'
import { fmtMoney, fmtTime, norm, patientName, shortName } from '@/domain/format'
import { categoryLabel, PAY_METHODS, payMethodLabel, paymentMethodText } from '@/domain/labels'
import { paymentTenders } from '@/domain/payments'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { printInFrame } from '@/lib/printFrame'
import { confirmDialog, toast } from '@/lib/swal'
import { checkoutProblemText, PAY_ICONS, paymentPrintPath, printsOnA4, stayDue, stayPaymentLabel, useCheckout, useOrderLabel } from './billing'
import { CheckoutForm, CheckoutTotals } from './billingUi'

type Tab = 'pending' | 'today'

export default function CashierPage() {
  const tr = useTr()
  const db = useDb()
  // umumiy tushum summasi — faqat adminga (kassir cheklar sonini ko'radi)
  const showRevenue = useMe().role === 'admin'
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>('pending')
  const [q, setQ] = useState('')

  const unpaid = useMemo(() => unpaidItems(db), [db])
  const groups = useMemo(() => {
    const map = new Map<string, UnpaidItem[]>()
    for (const it of unpaid) map.set(it.patientId, [...(map.get(it.patientId) ?? []), it])
    return [...map.entries()].map(([patientId, items]) => ({
      patientId,
      patient: db.patients.find((p) => p.id === patientId),
      items,
      total: items.reduce((s, i) => s + i.amount, 0),
    }))
  }, [unpaid, db.patients])

  const nq = norm(q)
  const shown = nq
    ? groups.filter((g) => g.patient && (norm(patientName(g.patient)).includes(nq) || String(g.patient.cardNo).includes(nq) || g.patient.phone.replace(/\D/g, '').includes(nq.replace(/\D/g, '') || '#')))
    : groups

  const paramId = params.get('patient')
  // qabulxonadan avtomatik kelgan (sozlama "kassaga avtomatik o'tish"): to'langach (yoki hammasi bekor qilinsa) qaytadi
  const fromReception = params.get('from') === 'reception'
  const backToReception = () => {
    window.scrollTo({ top: 0 })
    navigate('/reception')
  }
  const selectedId = paramId && groups.some((g) => g.patientId === paramId) ? paramId : shown[0]?.patientId
  const selected = groups.find((g) => g.patientId === selectedId)

  const select = (id: string) => {
    const next = new URLSearchParams(params)
    next.set('patient', id)
    setParams(next, { replace: true })
  }

  const today = todayISO()
  const todayPayments = db.payments.filter((p) => isSameDay(p.createdAt, today)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const todayTotal = todayPayments.reduce((s, p) => s + p.amount, 0)
  const awaitingStays = db.stays.filter((s) => s.status === 'discharged' && !s.settled)

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Wallet}
        title={tr('Kassa', 'Касса')}
        subtitle={tr("Vrach ko'rigi va xizmatlar uchun to'lovni qabul qilish", 'Приём оплаты за приём врача и услуги')}
        actions={
          <Button variant="secondary" icon={BedDouble} onClick={() => navigate('/inpatients?tab=awaiting')}>
            {tr('Statsionar hisob-kitobi', 'Расчёт стационара')}
            {awaitingStays.length > 0 && <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-[11px] text-white">{awaitingStays.length}</span>}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={tr("To'lov kutayotgan bemorlar", 'Пациентов ожидает оплаты')} value={groups.length} icon={UserRound} accent="amber" />
        <StatTile label={tr("Kutilayotgan summa", 'Ожидаемая сумма')} value={fmtMoney(unpaid.reduce((s, i) => s + i.amount, 0))} hint={tr(`${unpaid.length} ta pozitsiya`, `позиций: ${unpaid.length}`)} icon={Receipt} />
        {showRevenue ? (
          <StatTile label={tr('Bugun qabul qilindi', 'Принято сегодня')} value={fmtMoney(todayTotal)} hint={tr(`${todayPayments.length} ta chek`, `чеков: ${todayPayments.length}`)} icon={Wallet} accent="navy" />
        ) : (
          <StatTile label={tr('Bugungi cheklar', 'Чеков сегодня')} value={todayPayments.length} icon={Wallet} accent="navy" />
        )}
        <StatTile
          label={tr('Statsionar: hisob-kitob kutilmoqda', 'Стационар: ожидает расчёта')}
          value={awaitingStays.length}
          hint={awaitingStays.length ? fmtMoney(awaitingStays.reduce((s, st) => s + Math.max(0, stayDue(db, st)), 0)) : undefined}
          icon={BedDouble}
          accent="aqua"
        />
      </div>

      <Tabs
        items={[
          { id: 'pending', label: tr("To'lov kutilmoqda", 'Ожидают оплаты'), icon: Receipt, count: groups.length },
          { id: 'today', label: tr("Bugungi to'lovlar", 'Оплаты за сегодня'), icon: Wallet, count: todayPayments.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'pending' ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(280px,380px)_1fr]">
          <Card className="overflow-hidden">
            <div className="border-b border-slate-100 p-3">
              <SearchInput value={q} onChange={setQ} placeholder={tr('Ism, karta raqami, telefon…', 'ФИО, номер карты, телефон…')} />
            </div>
            {shown.length === 0 ? (
              <EmptyState icon={CheckSquare} title={tr("To'lov kutayotganlar yo'q", 'Нет ожидающих оплаты')} />
            ) : (
              <div className="max-h-[calc(100vh-22rem)] divide-y divide-slate-100 overflow-y-auto">
                {shown.map((g) => {
                  const on = g.patientId === selectedId
                  return (
                    <button
                      key={g.patientId}
                      type="button"
                      onClick={() => select(g.patientId)}
                      className={cx('flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition', on ? 'bg-brand-50/80' : 'hover:bg-slate-50')}
                    >
                      {on && <div className="-ml-4 h-10 w-1 rounded-r-full bg-brand-gradient" />}
                      <Avatar name={g.patient ? `${g.patient.lastName} ${g.patient.firstName}` : '?'} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-slate-800">{patientName(g.patient)}</div>
                        <div className="text-xs text-slate-400">
                          № {g.patient?.cardNo} · {tr(`${g.items.length} ta`, `${g.items.length} поз.`)} · {fmtTime(g.items[0].createdAt)}
                        </div>
                      </div>
                      <div className="text-right font-semibold whitespace-nowrap text-brand-900 tabular-nums">{fmtMoney(g.total)}</div>
                    </button>
                  )
                })}
              </div>
            )}
          </Card>

          {selected?.patient ? (
            <PayPanel
              key={selected.patientId}
              patientId={selected.patientId}
              items={selected.items}
              onDone={fromReception && selected.patientId === paramId ? backToReception : undefined}
            />
          ) : (
            <Card>
              <EmptyState icon={Receipt} title={tr('Bemorni tanlang', 'Выберите пациента')} text={tr("Chap tomondagi ro'yxatdan to'lov kutayotgan bemorni tanlang", 'Выберите пациента из списка слева')} />
            </Card>
          )}
        </div>
      ) : (
        <TodayPayments showRevenue={showRevenue} />
      )}
    </div>
  )
}

/** [onDone] — to'langach yoki oxirgi qator bekor qilingach (qabulxonadan kelgan bo'lsa — qaytish). */
function PayPanel({ patientId, items, onDone }: { patientId: string; items: UnpaidItem[]; onDone?: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const me = useMe()
  const orderLabel = useOrderLabel()
  const patient = db.patients.find((p) => p.id === patientId)!
  const [excluded, setExcluded] = useState<Set<string>>(new Set())

  const checked = items.filter((i) => !excluded.has(i.id))
  const total = checked.reduce((s, i) => s + i.amount, 0)
  const co = useCheckout(total)
  const problem = checkoutProblemText(tr, co)
  const [paying, runPay] = useBusy()
  const [cancelling, runCancel] = useBusy()
  // so'rov ketayotganda boshqa amal (to'lov / bekor qilish) bosilmaydi
  const busy = paying || cancelling

  const toggle = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const allOn = excluded.size === 0
  const toggleAll = () => setExcluded(allOn ? new Set(items.map((i) => i.id)) : new Set())

  const cancel = async (it: UnpaidItem) => {
    const ok = await confirmDialog(tr('Bekor qilinsinmi?', 'Отменить?'), itemTitle(it), tr('Ha, bekor qilish', 'Да, отменить'), true, tr("Yo'q", 'Нет'))
    if (!ok) return
    await runCancel(async () => {
      if (it.kind === 'visit') await cancelVisit(it.id)
      else await cancelOrder(it.id)
      toast(tr('Bekor qilindi', 'Отменено'), 'info')
      if (items.length === 1) onDone?.()
    })
  }

  const submit = () => {
    if (!checked.length || co.problem || busy) return
    void runPay(async () => {
      const payment = await pay({
        patientId,
        visitIds: checked.filter((i) => i.kind === 'visit').map((i) => i.id),
        orderIds: checked.filter((i) => i.kind === 'order').map((i) => i.id),
        checkout: co.input,
        by: me.id,
      })
      toast(tr(`To'lov qabul qilindi · chek №${payment.no}`, `Оплата принята · чек №${payment.no}`))
      // chek iframe'i document.body da — sahifa almashsa ham chop etiladi
      printInFrame(`/print/receipt/${payment.id}`)
      onDone?.()
    })
  }

  function itemTitle(it: UnpaidItem): string {
    if (it.visit) {
      const d = db.staff.find((s) => s.id === it.visit!.doctorId)
      return `${tr("Vrach ko'rigi", 'Приём врача')} — ${shortName(d?.fullName)}`
    }
    return it.order ? orderLabel(it.order) : ''
  }

  return (
    <Card>
      <div className="relative border-b border-slate-100 p-5">
        <div className="absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-brand-gradient" />
        <PatientHeader patient={patient} compact />
      </div>
      <div className="flex items-center gap-2 px-5 pt-4">
        <button type="button" onClick={toggleAll} className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-brand-700">
          {allOn ? <CheckSquare size={17} /> : <Square size={17} />}
          {tr('Hammasini belgilash', 'Выбрать все')}
        </button>
        <div className="flex-1" />
        <span className="text-xs text-slate-400">{tr(`${checked.length} / ${items.length} tanlandi`, `выбрано ${checked.length} из ${items.length}`)}</span>
      </div>
      <div className="space-y-2 p-5 pt-3">
        {items.map((it) => {
          const on = !excluded.has(it.id)
          const doctor = it.visit ? db.staff.find((s) => s.id === it.visit!.doctorId) : undefined
          return (
            <div
              key={it.id}
              className={cx('flex items-center gap-3 rounded-xl border px-3 py-2.5 transition', on ? 'border-brand-200 bg-brand-50/50' : 'border-slate-200 bg-white opacity-70')}
            >
              <button type="button" onClick={() => toggle(it.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
                {on ? <CheckSquare size={19} className="shrink-0 text-brand-600" /> : <Square size={19} className="shrink-0 text-slate-400" />}
                <div className={cx('grid size-9 shrink-0 place-items-center rounded-lg', it.kind === 'visit' ? 'bg-brand-100 text-brand-700' : 'bg-sky-soft text-brand-600')}>
                  {it.kind === 'visit' ? <Stethoscope size={17} /> : <Receipt size={17} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-800">{itemTitle(it)}</div>
                  <div className="truncate text-xs text-slate-500">
                    {it.visit
                      ? `${loc(doctor?.specialty)}${doctor?.cabinet ? ` · ${tr('kabinet', 'каб.')} ${doctor.cabinet}` : ''} · ${tr('navbat', 'очередь')} №${it.visit.queueNo}`
                      : it.order && `${categoryLabel(tr, it.order.category)} · №${it.order.no}`}
                    {' · '}
                    {fmtTime(it.createdAt)}
                  </div>
                </div>
              </button>
              <div className="font-semibold whitespace-nowrap text-brand-900 tabular-nums">{fmtMoney(it.amount)}</div>
              <button
                type="button"
                title={tr('Bekor qilish', 'Отменить')}
                disabled={busy}
                onClick={() => void cancel(it)}
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size={16} />
              </button>
            </div>
          )
        })}
      </div>
      <div className="space-y-4 border-t border-slate-100 bg-sky-soft/60 p-5">
        <CheckoutForm co={co} />
        <div className="flex flex-wrap items-end gap-4">
          <CheckoutTotals co={co} className="flex-1" />
          <Button variant="primary" size="lg" icon={Wallet} disabled={!checked.length || !!co.problem || cancelling} loading={paying} onClick={submit}>
            {tr("To'lovni qabul qilish", 'Принять оплату')}
          </Button>
        </div>
        {problem && checked.length > 0 && <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">{problem}</div>}
      </div>
    </Card>
  )
}

/**
 * [showRevenue] — kartochkalarda summalar (jami, usullar bo'yicha — qo'shilsa ham jami chiqadi) faqat adminga; boshqalarga
 * cheklar soni. Jurnaldagi har bir chek summasi hammaga (chekni qayta chop etish uchun).
 */
function TodayPayments({ showRevenue }: { showRevenue: boolean }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const today = todayISO()
  const list = db.payments.filter((p) => isSameDay(p.createdAt, today)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const total = list.reduce((s, p) => s + p.amount, 0)
  const discounts = list.reduce((s, p) => s + (p.discount?.amount ?? 0), 0)
  const checks = (n: number) => tr(`${n} ta chek`, `чеков: ${n}`)

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {showRevenue ? (
          <StatTile
            label={tr('Jami', 'Итого')}
            value={fmtMoney(total)}
            hint={discounts > 0 ? `${checks(list.length)} · ${tr('chegirma', 'скидки')} ${fmtMoney(discounts)}` : checks(list.length)}
            icon={Wallet}
          />
        ) : (
          <StatTile label={tr('Jami cheklar', 'Всего чеков')} value={list.length} icon={Wallet} />
        )}
        {PAY_METHODS.map((m) => {
          // aralash cheklar vositalar bo'yicha bo'linib qo'shiladi
          const parts = list.flatMap((p) => paymentTenders(p).filter((t) => t.method === m))
          return (
            <StatTile
              key={m}
              label={payMethodLabel(tr, m)}
              value={showRevenue ? fmtMoney(parts.reduce((s, t) => s + t.amount, 0)) : parts.length}
              hint={showRevenue ? checks(parts.length) : tr('ta chek', 'чеков')}
              icon={PAY_ICONS[m]}
              accent={m === 'cash' ? 'navy' : 'aqua'}
            />
          )
        })}
      </div>
      <Card>
        <CardHeader icon={Receipt} title={tr("Bugungi to'lovlar jurnali", 'Журнал оплат за сегодня')} band />
        {list.length === 0 ? (
          <EmptyState icon={Receipt} title={tr("Bugun hali to'lov yo'q", 'Сегодня ещё нет оплат')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Chek', 'Чек')}</th>
                  <th>{tr('Vaqt', 'Время')}</th>
                  <th>{tr('Bemor', 'Пациент')}</th>
                  <th>{tr('Tarkibi', 'Состав')}</th>
                  <th>{tr('Usul', 'Способ')}</th>
                  <th>{tr('Kassir', 'Кассир')}</th>
                  <th className="text-right">{tr('Summa', 'Сумма')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const patient = db.patients.find((x) => x.id === p.patientId)
                  const cashier = db.staff.find((s) => s.id === p.cashierId)
                  const Icon = PAY_ICONS[p.method]
                  return (
                    <tr key={p.id}>
                      <td className="font-semibold whitespace-nowrap text-brand-800 tabular-nums">№ {p.no}</td>
                      <td className="text-slate-600 tabular-nums">{fmtTime(p.createdAt)}</td>
                      <td>
                        <Link to={`/patients/${p.patientId}`} className="font-medium text-slate-800 hover:text-brand-600">
                          {patientName(patient)}
                        </Link>
                      </td>
                      <td className="max-w-[340px]">
                        {p.stayId && (
                          <Badge tone="navy" icon={BedDouble} className="mb-1">
                            {stayPaymentLabel(tr, p)}
                          </Badge>
                        )}
                        <div className="truncate text-[13px] text-slate-600">{p.lines.map((l) => loc(l.title)).join('; ')}</div>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-700">
                          <Icon size={15} className="shrink-0 text-brand-500" /> {payMethodLabel(tr, p.method)}
                        </span>
                        {p.method === 'mixed' && <div className="text-[11.5px] whitespace-nowrap text-slate-500">{paymentMethodText(tr, p)}</div>}
                      </td>
                      <td className="text-[13px] text-slate-600">{shortName(cashier?.fullName)}</td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        <div className={cx('font-semibold', p.amount < 0 ? 'text-rose-600' : 'text-brand-900')}>{fmtMoney(p.amount)}</div>
                        {p.discount && (
                          <div className="text-[11.5px] whitespace-nowrap text-amber-700" title={p.discount.reason}>
                            {tr('chegirma', 'скидка')} −{fmtMoney(p.discount.amount)}
                          </div>
                        )}
                      </td>
                      <td className="text-right">
                        {printsOnA4(p) ? (
                          <a
                            href={paymentPrintPath(p)}
                            target="_blank"
                            rel="opener"
                            title={tr('Hisobni chop etish (A4)', 'Печать счёта (A4)')}
                            className="inline-grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-brand-50 hover:text-brand-700"
                          >
                            <Printer size={16} />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => printInFrame(paymentPrintPath(p))}
                            title={tr('Chekni qayta chop etish', 'Повторно напечатать чек')}
                            className="inline-grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-brand-50 hover:text-brand-700"
                          >
                            <Printer size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
