import { Clock, Pill, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useMe } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { cx } from '@/components/ui/cx'
import { addPrescription } from '@/data/actions'
import { addDays, todayISO } from '@/domain/dates'
import { fmtDate } from '@/domain/format'
import { RX_ROUTES, routeLabel } from '@/domain/labels'
import type { ID, RxRoute } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'

/** O'zbekiston klinikalarida ko'p yoziladigan dorilar (taklif ro'yxati). */
const COMMON_DRUGS = [
  'Seftriakson', 'Sefazolin', 'Ampitsillin', 'Amoksiklav', 'Azitromitsin', 'Siprofloksatsin', 'Levofloksatsin', 'Metronidazol',
  'Natriy xlorid 0,9%', 'Glyukoza 5%', 'Reosorbilakt', 'Ringer eritmasi', 'Paratsetamol', 'Ibuprofen', 'Diklofenak', 'Ketorolak',
  'Nimesulid', 'Analgin', 'Drotaverin (No-shpa)', 'Pantoprazol', 'Omeprazol', 'Famotidin', 'Metoklopramid', 'Smekta',
  'Amlodipin', 'Lizinopril', 'Enalapril', 'Bisoprolol', 'Metoprolol', 'Aspirin kardio', 'Atorvastatin', 'Furosemid',
  'Spironolakton', 'Enoksaparin', 'Geparin', 'Metformin', 'Insulin (Aktrapid)', 'Tiogamma', 'Milgamma', 'Meksidol',
  'Aktovegin', 'Kavinton', 'Pirasetam', 'Deksametazon', 'Prednizolon', 'Suprastin', 'Loratadin', 'Ambroksol',
  'Berodual (ingalyatsiya)', 'Kalsiy glyukonat 10%', 'Magniy sulfat 25%', 'Vitamin C 5%', 'Tamsulozin', 'Kanefron',
]

const PRESETS: { label: string; times: string[] }[] = [
  { label: '1×', times: ['08:00'] },
  { label: '2×', times: ['08:00', '20:00'] },
  { label: '3×', times: ['08:00', '14:00', '20:00'] },
  { label: '4×', times: ['06:00', '12:00', '18:00', '00:00'] },
]

const sameTimes = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((t, i) => t === [...b].sort()[i])

/**
 * Tayinlov / retsept qo'shish oynasi. [stayId] bo'lsa — statsionar tayinlovi (hamshira vazifalari hosil bo'ladi),
 * aks holda ambulator retsept.
 */
export function PrescriptionForm({
  open,
  onClose,
  patientId,
  visitId,
  stayId,
}: {
  open: boolean
  onClose: () => void
  patientId: ID
  visitId?: ID
  stayId?: ID
}) {
  const tr = useTr()
  const me = useMe()
  const [drug, setDrug] = useState('')
  const [dose, setDose] = useState('')
  const [route, setRoute] = useState<RxRoute>(stayId ? 'im' : 'oral')
  const [times, setTimes] = useState<string[]>(['08:00', '20:00'])
  const [custom, setCustom] = useState('12:00')
  const [startDate, setStartDate] = useState(todayISO())
  const [days, setDays] = useState(stayId ? 5 : 7)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, run] = useBusy()
  // "Saqlab, yana qo'shish" bosilganmi — spinner o'sha tugmada
  const [more, setMore] = useState(false)

  const reset = () => {
    setDrug('')
    setDose('')
    setNote('')
    setError('')
  }

  const submit = (again: boolean) => {
    if (!drug.trim()) return setError(tr('Dori nomini kiriting', 'Введите название препарата'))
    if (!times.length) return setError(tr('Kamida bitta vaqt tanlang', 'Выберите хотя бы одно время'))
    if (days < 1) return setError(tr("Kunlar soni noto'g'ri", 'Неверное число дней'))
    setError('')
    // xato bo'lsa — oyna ochiq, kiritilganlar saqlanadi
    void run(async () => {
      setMore(again)
      await addPrescription({
        patientId,
        doctorId: me.id,
        visitId,
        stayId,
        drug: drug.trim(),
        dose: dose.trim(),
        route,
        times,
        startDate,
        days,
        note: note.trim() || undefined,
      })
      toast(tr("Tayinlov qo'shildi", 'Назначение добавлено'))
      reset()
      if (!again) onClose()
    })
  }

  const toggleTime = (t: string) => setTimes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].sort()))

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Pill}
      size="lg"
      title={stayId ? tr("Tayinlov qo'shish", 'Добавить назначение') : tr("Retseptga dori qo'shish", 'Добавить препарат в рецепт')}
      subtitle={
        stayId
          ? tr('Hamshira vazifalari shu jadval bo‘yicha avtomatik hosil bo‘ladi', 'Задачи медсестёр формируются автоматически по этому графику')
          : tr('Ambulator retsept — bemor uyda qabul qiladi', 'Амбулаторный рецепт — пациент принимает дома')
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="secondary" icon={Plus} loading={busy && more} disabled={busy} onClick={() => submit(true)}>
            {tr("Saqlab, yana qo'shish", 'Сохранить и добавить ещё')}
          </Button>
          <Button variant="primary" loading={busy && !more} disabled={busy} onClick={() => submit(false)}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Dori nomi', 'Препарат')} required className="sm:col-span-2" error={error}>
          <input className="input" list="rx-drugs" value={drug} onChange={(e) => setDrug(e.target.value)} autoFocus placeholder={tr('Masalan: Seftriakson', 'Например: Цефтриаксон')} />
          <datalist id="rx-drugs">
            {COMMON_DRUGS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </Field>
        <Field label={tr('Doza', 'Доза')}>
          <input className="input" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="1 g, 500 mg, 2 ml, 1 tab." />
        </Field>
        <Field label={tr('Qabul qilish usuli', 'Способ введения')}>
          <select className="input" value={route} onChange={(e) => setRoute(e.target.value as RxRoute)}>
            {RX_ROUTES.map((r) => (
              <option key={r} value={r}>
                {routeLabel(tr, r)}
              </option>
            ))}
          </select>
        </Field>

        <div className="sm:col-span-2">
          <span className="label">{tr('Kunlik vaqtlar', 'Время приёма')}</span>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setTimes(p.times)}
                className={cx(
                  'h-8 cursor-pointer rounded-lg px-3 text-[13px] font-semibold transition',
                  sameTimes(times, p.times) ? 'border border-brand-200 bg-brand-100 text-brand-700' : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300',
                )}
              >
                {p.label} {tr('kuniga', 'в день')}
              </button>
            ))}
            <span className="mx-1 h-6 w-px bg-slate-200" />
            <input type="time" className="input input-sm w-28" value={custom} onChange={(e) => setCustom(e.target.value)} />
            <Button size="sm" variant="soft" icon={Plus} onClick={() => custom && !times.includes(custom) && setTimes([...times, custom].sort())}>
              {tr('Vaqt', 'Время')}
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {times.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pr-1 pl-2.5 text-[13px] font-semibold text-brand-700 ring-1 ring-brand-200">
                <Clock size={12} /> {t}
                <button type="button" onClick={() => toggleTime(t)} className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-brand-100">
                  <X size={12} />
                </button>
              </span>
            ))}
            {!times.length && <span className="text-xs text-rose-500">{tr('Vaqt tanlanmagan', 'Время не выбрано')}</span>}
          </div>
        </div>

        <Field label={tr('Boshlanish sanasi', 'Дата начала')}>
          <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value || todayISO())} />
        </Field>
        <Field label={tr('Necha kun', 'Сколько дней')} hint={tr(`Oxirgi kun: ${fmtDate(addDays(startDate, Math.max(1, days) - 1))}`, `Последний день: ${fmtDate(addDays(startDate, Math.max(1, days) - 1))}`)}>
          <input type="number" min={1} max={60} className="input" value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} />
        </Field>
        <Field label={tr('Izoh', 'Примечание')} className="sm:col-span-2">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ovqatdan keyin, sekin yuborilsin...', 'После еды, вводить медленно...')} />
        </Field>
      </div>
    </Modal>
  )
}
