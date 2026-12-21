import { AlertTriangle, Clock, Pill, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useMe } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { cx } from '@/components/ui/cx'
import { addPrescription } from '@/data/actions'
import { drugName, searchDrugs, type Drug } from '@/data/drugs'
import { addDays, todayISO } from '@/domain/dates'
import { fmtDate } from '@/domain/format'
import { RX_ROUTES, routeLabel } from '@/domain/labels'
import type { ID, RxRoute } from '@/domain/types'
import { useLang, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'

const PRESETS: { label: string; times: string[] }[] = [
  { label: '1×', times: ['08:00'] },
  { label: '2×', times: ['08:00', '20:00'] },
  { label: '3×', times: ['08:00', '14:00', '20:00'] },
  { label: '4×', times: ['06:00', '12:00', '18:00', '00:00'] },
]

/** "Necha kun" — tezkor tanlov. */
const DAY_PRESETS = [3, 5, 7, 10, 14]
const MAX_DAYS = 60

const sameTimes = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((t, i) => t === [...b].sort()[i])

/** "7" → 7; bo'sh, kasr, 1 dan kichik yoki [MAX_DAYS] dan katta — `undefined`. */
function parseDays(raw: string): number | undefined {
  if (!/^\d+$/.test(raw.trim())) return undefined
  const n = Number(raw)
  return n >= 1 && n <= MAX_DAYS ? n : undefined
}

interface Errors {
  drug?: string
  route?: string
  times?: string
  days?: string
}

/**
 * Dori nomi, doza va izohdagi so'zlardan qabul qilish usulini taxmin qilish ('1/2 tab.' — ichish, 'в/м' — mushak
 * orasiga…). Birinchi mos kelgani olinadi; topilmasa — `undefined`.
 */
const ROUTE_HINTS: [RegExp, RxRoute][] = [
  [/капел|kapel|tomchila/i, 'drip'],
  [/в\/м|м\/о|m\/o|мушак|mushak|внутримыш/i, 'im'],
  [/в\/в|в\/и|v\/i|внутривен|venaga/i, 'iv'],
  [/п\/к|т\/о|t\/o|подкож|teri ost/i, 'sc'],
  [/ингал|ingal|небул|nebul/i, 'inhalation'],
  [/мазь|malham|крем|krem|гель|\bgel\b|surt|наружн/i, 'topical'],
  [/таб|tab|капс|kaps|драже|draje|порош|kukun|сироп|sirop|сусп|susp|внутрь|ichish|ichil|per ?os/i, 'oral'],
]

/** so'z boshida bo'lsin: "Стабизол" ichidagi "таб" — tabletka emas */
const WORD_START = /(?<![a-zа-яёўқғҳ])/i.source

function guessRoute(text: string): RxRoute | undefined {
  return ROUTE_HINTS.find(([re]) => new RegExp(WORD_START + '(?:' + re.source + ')', 'i').test(text))?.[1]
}

/** Dori nomi: yozilganda ko'p ishlatiladigan dorilar taklif qilinadi (lotin, kirill yoki rus harflarida qidiriladi). */
function DrugInput({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid: boolean }) {
  const tr = useTr()
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const hits = useMemo(() => searchDrugs(value), [value])
  // aynan tanlangan nom yozilib turgan bo'lsa — ro'yxat kerak emas
  const show = open && hits.length > 0 && !(hits.length === 1 && drugName(hits[0], lang) === value.trim())
  const cur = Math.min(active, hits.length - 1)

  const pick = (d: Drug) => {
    onChange(drugName(d, lang))
    setOpen(false)
  }

  return (
    <div className="relative">
      <input
        className="input"
        value={value}
        autoFocus
        aria-invalid={invalid}
        aria-expanded={show}
        aria-autocomplete="list"
        role="combobox"
        placeholder={tr('Masalan: Seftriakson', 'Например: Цефтриаксон')}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!show) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((cur + 1) % hits.length)
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((cur - 1 + hits.length) % hits.length)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            pick(hits[cur])
          } else if (e.key === 'Escape') {
            // oyna yopilmasin — faqat ro'yxat
            e.stopPropagation()
            setOpen(false)
          }
        }}
      />
      {show && (
        <div role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-pop">
          {hits.map((d, i) => (
            <button
              key={d.uz}
              type="button"
              role="option"
              aria-selected={i === cur}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(d)}
              className={cx('flex w-full cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-left', i === cur ? 'bg-brand-50' : 'hover:bg-slate-50')}
            >
              <span className={cx('text-[13.5px] font-medium', i === cur ? 'text-brand-800' : 'text-slate-800')}>{drugName(d, lang)}</span>
              <span className="truncate text-xs text-slate-400">{lang === 'uz' ? d.ru : d.uz}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Tayinlov / retsept qo'shish oynasi. [stayId] bo'lsa — statsionar tayinlovi (hamshira vazifalari hosil bo'ladi),
 * aks holda ambulator retsept. Har ochilganda — toza forma.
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
  // statsionarda usul oldindan tanlanmaydi (avval 'im' edi — tabletkalar ukol bo'lib ketardi): vrach tanlaydi yoki
  // doza/izohdan taxmin qilinadi; ambulator retseptda — ichish
  const defaults = () => ({
    route: (stayId ? '' : 'oral') as RxRoute | '',
    times: ['08:00', '20:00'],
    days: String(stayId ? 5 : 7),
  })
  const [drug, setDrug] = useState('')
  const [dose, setDose] = useState('')
  /** vrach o'zi tanlagan usul ('' — tanlanmagan) */
  const [picked, setPicked] = useState<RxRoute | ''>('')
  const [times, setTimes] = useState<string[]>(() => defaults().times)
  const [custom, setCustom] = useState('12:00')
  const [startDate, setStartDate] = useState(todayISO())
  // matn holida: maydonni tozalab boshqa son yozish mumkin ("7" → "" → "3"); saqlashda tekshiriladi
  const [daysText, setDaysText] = useState(() => defaults().days)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, run] = useBusy()
  // "Saqlab, yana qo'shish" bosilganmi — spinner o'sha tugmada
  const [more, setMore] = useState(false)

  // oyna qayta ochildi — oldingi (saqlanmagan) yozuvlar qolmasin
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      const d = defaults()
      setDrug('')
      setDose('')
      setPicked('')
      setTimes(d.times)
      setCustom('12:00')
      setStartDate(todayISO())
      setDaysText(d.days)
      setNote('')
      setErrors({})
    }
  }

  const guess = guessRoute(`${drug} ${dose} ${note}`)
  const route: RxRoute | '' = picked || guess || defaults().route
  // vrach tanlagan usul doza/izohdagi so'zga mos kelmasa — ogohlantirish (masalan, «1/2 таблетка», usul — m/o)
  const mismatch = !!picked && !!guess && picked !== guess
  const days = parseDays(daysText)
  const clearError = (k: keyof Errors) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e))

  const submit = (again: boolean) => {
    const next: Errors = {
      drug: drug.trim() ? undefined : tr('Dori nomini kiriting', 'Введите название препарата'),
      route: route ? undefined : tr('Qabul qilish usulini tanlang', 'Выберите способ введения'),
      times: times.length ? undefined : tr('Kamida bitta vaqt tanlang', 'Выберите хотя бы одно время'),
      days: days ? undefined : tr(`1 dan ${MAX_DAYS} gacha kun`, `От 1 до ${MAX_DAYS} дней`),
    }
    setErrors(next)
    if (next.drug || next.route || next.times || !days || !route) return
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
      // keyingi dori: nomi, dozasi, izohi va usuli tozalanadi (usul har doriga alohida tanlanadi); vaqtlar, kunlar qoladi
      setDrug('')
      setDose('')
      setNote('')
      setPicked('')
      if (!again) onClose()
    })
  }

  const setTimesAndClear = (next: string[]) => {
    setTimes(next)
    if (next.length) clearError('times')
  }
  const removeTime = (t: string) => setTimesAndClear(times.filter((x) => x !== t))
  const addCustom = () => custom && !times.includes(custom) && setTimesAndClear([...times, custom].sort())

  const chip = (on: boolean) =>
    cx('h-8 cursor-pointer rounded-lg px-3 text-[13px] font-semibold transition', on ? 'border border-brand-200 bg-brand-100 text-brand-700' : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300')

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
        <Field label={tr('Dori nomi', 'Препарат')} required className="sm:col-span-2" error={errors.drug}>
          <DrugInput
            value={drug}
            invalid={!!errors.drug}
            onChange={(v) => {
              setDrug(v)
              if (v.trim()) clearError('drug')
            }}
          />
        </Field>
        <Field label={tr('Doza', 'Доза')}>
          <input className="input" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="1 g, 500 mg, 2 ml, 1 tab." />
        </Field>
        <Field
          label={tr('Qabul qilish usuli', 'Способ введения')}
          required
          error={errors.route}
          hint={!picked && guess ? tr('Doza / izohga qarab tanlandi', 'Выбран по дозе / примечанию') : undefined}
        >
          <select
            className="input"
            value={route}
            aria-invalid={!!errors.route}
            onChange={(e) => {
              setPicked(e.target.value as RxRoute | '')
              if (e.target.value) clearError('route')
            }}
          >
            {!route && <option value="">{tr('— tanlang —', '— выберите —')}</option>}
            {RX_ROUTES.map((r) => (
              <option key={r} value={r}>
                {routeLabel(tr, r)}
              </option>
            ))}
          </select>
        </Field>
        {mismatch && guess && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-800 ring-1 ring-amber-200 sm:col-span-2">
            <AlertTriangle size={16} className="mt-px shrink-0 text-amber-600" />
            <span>
              {tr(
                `Doza yoki izohga ko'ra usul «${routeLabel(tr, guess)}» bo'lishi kerak, tanlangani — «${routeLabel(tr, route as RxRoute)}». Tekshiring.`,
                `По дозе или примечанию способ — «${routeLabel(tr, guess)}», а выбран «${routeLabel(tr, route as RxRoute)}». Проверьте.`,
              )}
            </span>
          </div>
        )}

        <div className="sm:col-span-2">
          <span className="label">{tr('Kunlik vaqtlar', 'Время приёма')}</span>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => setTimesAndClear(p.times)} className={chip(sameTimes(times, p.times))}>
                {p.label} {tr('kuniga', 'в день')}
              </button>
            ))}
            <span className="mx-1 h-6 w-px bg-slate-200" />
            <input type="time" className="input input-sm w-28" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCustom()} />
            <Button size="sm" variant="soft" icon={Plus} onClick={addCustom}>
              {tr('Vaqt', 'Время')}
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {times.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pr-1 pl-2.5 text-[13px] font-semibold text-brand-700 ring-1 ring-brand-200">
                <Clock size={12} /> {t}
                <button type="button" onClick={() => removeTime(t)} className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-brand-100">
                  <X size={12} />
                </button>
              </span>
            ))}
            {!times.length && <span className="text-xs text-rose-600">{errors.times ?? tr('Vaqt tanlanmagan', 'Время не выбрано')}</span>}
          </div>
        </div>

        <div className="sm:col-span-2">
          <span className="label">{tr('Necha kun', 'Сколько дней')}</span>
          <div className="flex flex-wrap items-center gap-2">
            {DAY_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  setDaysText(String(n))
                  clearError('days')
                }}
                className={chip(days === n)}
              >
                {tr(`${n} kun`, `${n} дн.`)}
              </button>
            ))}
            <span className="mx-1 h-6 w-px bg-slate-200" />
            <div className="relative">
              <input
                className="input input-sm w-24 pr-9 tabular-nums"
                inputMode="numeric"
                aria-invalid={!!errors.days}
                value={daysText}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, '').slice(0, 2)
                  setDaysText(raw)
                  if (parseDays(raw)) clearError('days')
                }}
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-400">{tr('kun', 'дн.')}</span>
            </div>
          </div>
          <div className={cx('mt-1.5 text-xs', errors.days ? 'text-rose-600' : 'text-slate-500')}>
            {errors.days ??
              (days
                ? tr(`${fmtDate(startDate)} — ${fmtDate(addDays(startDate, days - 1))}`, `${fmtDate(startDate)} — ${fmtDate(addDays(startDate, days - 1))}`)
                : tr(`1 dan ${MAX_DAYS} gacha kun`, `От 1 до ${MAX_DAYS} дней`))}
          </div>
        </div>

        <Field label={tr('Boshlanish sanasi', 'Дата начала')}>
          <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value || todayISO())} />
        </Field>
        <Field label={tr('Izoh', 'Примечание')}>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ovqatdan keyin, sekin yuborilsin...', 'После еды, вводить медленно...')} />
        </Field>
      </div>
    </Modal>
  )
}
