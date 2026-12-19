import { ArrowDownToLine, Boxes, PiggyBank, Pencil, Plus, Save, Tags, Trash2, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useToday } from '@/app/useNow'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, PageHeader, Progress, StatTile } from '@/components/ui/misc'
import { removeExpense, saveExpense } from '@/data/actions'
import { uid, useDb } from '@/data/db'
import { monthOf, monthRange } from '@/domain/clinic'
import { fmtDate, fmtMoney, fmtSum, shortName } from '@/domain/format'
import { EXPENSE_CATEGORIES, expenseCategoryLabel, monthTitle } from '@/domain/labels'
import { expensesOfMonth, stockMonthReport } from '@/domain/stock'
import type { Expense, ExpenseCategory } from '@/domain/types'
import { useTr } from '@/i18n'
import { runAction, useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { MonthPicker } from '../payroll/MonthPicker'

/**
 * Xarajatlar jurnali (faqat admin): sana, toifa, summa, izoh — yirik yozuvlar ("oziq-ovqat — 1 mln, bir hafta").
 * Oy bo'yicha jami va toifalar; sklad xaridi va sarfi alohida ko'rsatiladi. Tushum/foyda hisobotlariga kirmaydi.
 */
export default function ExpensesPage() {
  const tr = useTr()
  const db = useDb()
  const today = useToday()
  const [month, setMonth] = useState(() => monthOf(today))
  const [dialog, setDialog] = useState<{ expense?: Expense } | null>(null)
  const { list, byCategory, total } = useMemo(() => expensesOfMonth(db, month), [db, month])
  const stock = useMemo(() => stockMonthReport(db, month).totals, [db, month])
  const categories = EXPENSE_CATEGORIES.filter((c) => byCategory.has(c)).sort((a, b) => (byCategory.get(b) ?? 0) - (byCategory.get(a) ?? 0))
  const staffName = (id: string) => shortName(db.staff.find((s) => s.id === id)?.fullName)

  const remove = async (e: Expense) => {
    const ok = await confirmDialog(
      tr("Xarajatni o'chirasizmi?", 'Удалить расход?'),
      `${fmtDate(e.date)} · ${expenseCategoryLabel(tr, e.category)} · ${fmtSum(e.amount)}`,
      tr("O'chirish", 'Удалить'),
      true,
    )
    if (!ok) return
    if (await runAction(() => removeExpense(e.id))) toast(tr("Xarajat o'chirildi", 'Расход удалён'))
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icon={PiggyBank}
        title={tr('Xarajatlar', 'Расходы')}
        subtitle={tr('Klinika xarajatlari: oziq-ovqat, kommunal, ta’mirlash va boshqalar', 'Расходы клиники: питание, коммунальные, ремонт и прочее')}
        className="mb-0 sm:mb-0"
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} max={monthOf(today)} />
            <Button variant="primary" icon={Plus} onClick={() => setDialog({})}>
              {tr('Yangi xarajat', 'Новый расход')}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={tr('Xarajatlar jami', 'Всего расходов')} value={fmtSum(total)} hint={tr(`${list.length} ta yozuv`, `${list.length} записей`)} icon={Wallet} accent="red" />
        <StatTile label={tr('Sklad xaridi', 'Закупки на склад')} value={fmtSum(stock.inSum)} hint={tr('kirim summasi', 'сумма прихода')} icon={ArrowDownToLine} accent="aqua" />
        <StatTile label={tr('Sklad sarfi', 'Расход со склада')} value={fmtSum(stock.spentSum)} hint={tr("o'rtacha narxda", 'по средней цене')} icon={Boxes} accent="brand" />
        <StatTile label={tr('Skladdagi qoldiq', 'Остаток на складе')} value={fmtSum(stock.closingSum)} hint={tr('oy oxirida', 'на конец месяца')} icon={Boxes} accent="navy" />
      </div>
      <div className="-mt-2 text-xs text-slate-500">
        {tr('Sklad bo‘yicha batafsil —', 'Подробно по складу —')}{' '}
        <Link to="/stock?tab=report" className="font-semibold text-brand-600 hover:underline">
          {tr('Sklad → Oylik hisobot', 'Склад → Отчёт за месяц')}
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader icon={Tags} title={tr('Toifalar bo‘yicha', 'По категориям')} subtitle={monthTitle(tr, month)} band />
          {categories.length === 0 ? (
            <EmptyState icon={Tags} title={tr("Bu oyda xarajat yo'q", 'В этом месяце расходов нет')} />
          ) : (
            <div className="space-y-3 p-4">
              {categories.map((c) => {
                const sum = byCategory.get(c) ?? 0
                return (
                  <div key={c}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-700">{expenseCategoryLabel(tr, c)}</span>
                      <span className="font-semibold text-brand-950 tabular-nums">
                        {fmtSum(sum)} <span className="text-xs font-normal text-slate-400">{Math.round((sum / total) * 100)}%</span>
                      </span>
                    </div>
                    <Progress value={sum} max={total} />
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader icon={Wallet} title={tr('Xarajatlar ro‘yxati', 'Список расходов')} subtitle={monthTitle(tr, month)} band />
          {list.length === 0 ? (
            <EmptyState
              icon={PiggyBank}
              title={tr("Bu oyda xarajat yozilmagan", 'В этом месяце расходов нет')}
              text={tr("Masalan: oziq-ovqat — 1 000 000 so'm (bir hafta uchun)", 'Например: питание — 1 000 000 сум (за неделю)')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Sana', 'Дата')}</th>
                    <th>{tr('Toifa', 'Категория')}</th>
                    <th className="text-right">{tr('Summa', 'Сумма')}</th>
                    <th>{tr('Izoh', 'Комментарий')}</th>
                    <th>{tr('Kim', 'Кто')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((e) => (
                    <tr key={e.id}>
                      <td className="font-semibold whitespace-nowrap text-brand-800 tabular-nums">{fmtDate(e.date)}</td>
                      <td className="whitespace-nowrap">
                        <Badge tone="blue">{expenseCategoryLabel(tr, e.category)}</Badge>
                      </td>
                      <td className="text-right font-bold whitespace-nowrap text-brand-950 tabular-nums">{fmtSum(e.amount)}</td>
                      <td className="max-w-[280px] text-[13px] text-slate-600">{e.note || <span className="text-slate-300">—</span>}</td>
                      <td className="text-[13px] whitespace-nowrap text-slate-600">{staffName(e.createdBy)}</td>
                      <td className="text-right whitespace-nowrap">
                        <Button variant="ghost" size="xs" icon={Pencil} onClick={() => setDialog({ expense: e })} title={tr('Tahrirlash', 'Редактировать')} />
                        <Button variant="ghost" size="xs" icon={Trash2} onClick={() => void remove(e)} title={tr("O'chirish", 'Удалить')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-semibold">
                    <td colSpan={2}>{tr('Jami', 'Итого')}</td>
                    <td className="text-right whitespace-nowrap text-brand-950 tabular-nums">{fmtSum(total)}</td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      </div>

      {dialog && <ExpenseModal expense={dialog.expense} month={month} onClose={() => setDialog(null)} />}
    </div>
  )
}

/** Xarajat qo'shish / tahrirlash. Yangi yozuv sanasi — bugun (tanlangan oy o'tgan bo'lsa — o'sha oyning oxirgi kuni). */
function ExpenseModal({ expense, month, onClose }: { expense?: Expense; month: string; onClose: () => void }) {
  const tr = useTr()
  const today = useToday()
  const [date, setDate] = useState(() => expense?.date ?? (monthOf(today) === month ? today : monthRange(month).to))
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'food')
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [note, setNote] = useState(expense?.note ?? '')
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()
  const sum = Number(amount)
  const errors = {
    date: !date ? tr('Sanani tanlang', 'Выберите дату') : date > today ? tr('Kelajak sana bo‘lmaydi', 'Дата не может быть в будущем') : undefined,
    amount: !(sum >= 1) ? tr('Summani kiriting', 'Введите сумму') : undefined,
  }
  const valid = !errors.date && !errors.amount

  const save = () => {
    setTried(true)
    if (!valid) return
    void run(async () => {
      await saveExpense({ id: expense?.id ?? uid('exp'), date, category, amount: sum, note: note.trim() || undefined })
      toast(expense ? tr('Xarajat saqlandi', 'Расход сохранён') : tr("Xarajat qo'shildi", 'Расход добавлен'))
      onClose()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={PiggyBank}
      title={expense ? tr('Xarajatni tahrirlash', 'Редактирование расхода') : tr('Yangi xarajat', 'Новый расход')}
      subtitle={tr('Mayda-chuydasigacha shart emas — yirik yozuv yetarli', 'Не обязательно до мелочей — достаточно крупной записи')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Save} loading={busy} onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Sana', 'Дата')} required error={tried ? errors.date : undefined}>
          <input type="date" className="input" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={tr('Toifa', 'Категория')} required>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {expenseCategoryLabel(tr, c)}
              </option>
            ))}
          </select>
        </Field>
        <Field className="sm:col-span-2" label={tr('Summa', 'Сумма')} required error={tried ? errors.amount : undefined}>
          <div className="relative">
            <input
              className="input pr-14 text-right text-[15px] font-bold tabular-nums"
              inputMode="numeric"
              value={amount ? fmtMoney(Number(amount)) : ''}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              placeholder="0"
              autoFocus={!expense}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">{tr("so'm", 'сум')}</span>
          </div>
        </Field>
        <Field className="sm:col-span-2" label={tr('Izoh', 'Комментарий')}>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Masalan: bir haftalik oziq-ovqat', 'Например: продукты на неделю')} />
        </Field>
      </div>
    </Modal>
  )
}

