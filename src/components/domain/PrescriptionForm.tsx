import { AlertTriangle, Clock, History, Pencil, Pill, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMe } from '@/app/session'
import { useNow } from '@/app/useNow'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { cx } from '@/components/ui/cx'
import { addPrescription, editPrescription } from '@/data/actions'
import { useDb } from '@/data/db'
import { drugName, searchDrugs, type Drug } from '@/data/drugs'
import { planRxEdit, rxEndDate, type RxEditPlan } from '@/domain/clinic'
import { addDays, diffDays, toISODate, todayISO } from '@/domain/dates'
import { fmtDate } from '@/domain/format'
import type { PrescriptionPatch } from '@/domain/inputs'
import { RX_ROUTES, routeLabel } from '@/domain/labels'
import type { ID, Prescription, RxRoute } from '@/domain/types'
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
function DrugInput({ value, onChange, invalid, autoFocus }: { value: string; onChange: (v: string) => void; invalid: boolean; autoFocus: boolean }) {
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
        autoFocus={autoFocus}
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

/** Tahrirda: ochilgandagidan farq qiladigan maydonlar (faqat shular yuboriladi — orada boshqa vrach o'zgartirgani saqlanadi). */
function changedFields(rx: Prescription, values: Required<Omit<PrescriptionPatch, 'note'>> & Pick<PrescriptionPatch, 'note'>): PrescriptionPatch {
  const was = { ...rx, times: [...rx.times].sort() }
  return Object.fromEntries(Object.entries(values).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k as keyof typeof values])))
}

/** Tahrirlanadigan maydonlar bir xilmi — solishtirish uchun. */
const content = (r: Prescription) => JSON.stringify([r.drug, r.dose, r.route, r.times, r.startDate, r.days, r.note])

const TONES = {
  info: { icon: History, box: 'bg-sky-soft text-brand-800 ring-brand-100', mark: 'text-brand-500' },
  warn: { icon: AlertTriangle, box: 'bg-amber-50 text-amber-800 ring-amber-200', mark: 'text-amber-600' },
  error: { icon: AlertTriangle, box: 'bg-rose-50 text-rose-700 ring-rose-200', mark: 'text-rose-600' },
} as const

function Notice({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  const { icon: Icon, box, mark } = TONES[tone]
  return (
    <div className={cx('flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left text-[13px] ring-1', box)}>
      <Icon size={16} className={cx('mt-px shrink-0', mark)} />
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

/** Statsionar tayinlovini tahrirlash nimaga olib kelishi — saqlashdan oldin (`planRxEdit`: server ham shunday qiladi). */
function EditNotice({ plan, startDate, perDay, today }: { plan: RxEditPlan; startDate: string; perDay: number; today: string }) {
  const tr = useTr()
  if (plan.kind === 'days')
    return (
      <Notice tone="error">
        {plan.min > MAX_DAYS
          ? tr("Bu kurs ancha oldin tugagan — boshlanish sanasini o'zgartiring", 'Этот курс давно закончился — измените дату начала')
          : tr(`Kamida ${plan.min} kun kerak: tanlangan kunlar o'tgan yoki belgilangan`, `Нужно не меньше ${plan.min} дн.: выбранные дни уже прошли или отмечены`)}
      </Notice>
    )
  const replace = plan.kind === 'replace'
  // boshlanishi keyinga surilgan: ungacha dori berilmaydi
  const later = startDate > today && (replace || plan.was.length > 0)
  // vaqtlar surilgan: bugun odatdagidan ham, eskisi bo'yicha chiqadiganidan ham ko'p doza beriladi
  const total = plan.given.length + plan.today.length
  const extra = plan.given.length > 0 && total > Math.max(perDay, plan.given.length + plan.was.length)
  if (!replace && !later && !extra) return null
  const range = replace ? `${fmtDate(plan.startDate)} – ${fmtDate(addDays(plan.startDate, plan.days - 1))}` : ''
  return (
    <Notice tone={later || extra ? 'warn' : 'info'}>
      {replace && <div>{tr(`Eskisi to'xtab, tarixda qoladi. Yangisi ${range} kunlariga ochiladi.`, `Старое остановится и останется в истории. Новое откроется на ${range}.`)}</div>}
      {later ? (
        <div className="font-semibold">{tr(`${fmtDate(startDate)} dan oldin bu dori berilmaydi.`, `До ${fmtDate(startDate)} этот препарат даваться не будет.`)}</div>
      ) : (
        <div>
          {plan.given.length > 0 && tr(`Bugun berilgan: ${plan.given.join(', ')}. `, `Сегодня уже дано: ${plan.given.join(', ')}. `)}
          {plan.today.length
            ? tr(`Yangisi bo'yicha bugun: ${plan.today.join(', ')}.`, `По новому сегодня: ${plan.today.join(', ')}.`)
            : tr('Bugunga doza qolmagan — ertadan boshlanadi.', 'На сегодня доз не осталось — начнётся с завтрашнего дня.')}
        </div>
      )}
      {extra && (
        <div className="font-semibold">
          {tr(`Bugun jami ${total} marta bo'ladi. Ortiqcha bo'lsa — vaqtlarni ertaga o'zgartiring.`, `Всего за сегодня выйдет ${total} р. Если это лишнее — измените время завтра.`)}
        </div>
      )}
    </Notice>
  )
}

/**
 * Tayinlov / retsept oynasi: qo'shish yoki [edit] berilsa — tahrirlash. [stayId] bo'lsa — statsionar tayinlovi (hamshira
 * vazifalari hosil bo'ladi), aks holda ambulator retsept. Har ochilganda — toza (tahrirda — to'ldirilgan) forma.
 */
export function PrescriptionForm({
  open,
  onClose,
  patientId,
  visitId,
  stayId,
  edit,
}: {
  open: boolean
  onClose: () => void
  patientId: ID
  visitId?: ID
  stayId?: ID
  edit?: Prescription
}) {
  const tr = useTr()
  const me = useMe()
  const db = useDb()
  const now = useNow(30_000)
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
  /** kunlar sonini vrach o'zi o'zgartirgan */
  const [ownDays, setOwnDays] = useState(false)
  // matn holida: maydonni tozalab boshqa son yozish mumkin ("7" → "" → "3"); saqlashda tekshiriladi
  const [daysText, setDaysText] = useState(() => defaults().days)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, run] = useBusy()
  // "Saqlab, yana qo'shish" bosilganmi — spinner o'sha tugmada
  const [more, setMore] = useState(false)

  // oyna qayta ochildi yoki boshqa tayinlovga o'tdi — oldingi (saqlanmagan) yozuvlar qolmasin
  const target = open ? (edit?.id ?? 'new') : ''
  const [filled, setFilled] = useState('')
  const shown = useRef(target)
  useEffect(() => {
    shown.current = target
  })
  if (target !== filled) {
    setFilled(target)
    if (target) {
      const d = defaults()
      setDrug(edit?.drug ?? '')
      setDose(edit?.dose ?? '')
      setPicked(edit?.route ?? '')
      setTimes(edit?.times ?? d.times)
      setCustom('12:00')
      setStartDate(edit?.startDate ?? todayISO())
      setDaysText(edit ? String(edit.days) : d.days)
      setOwnDays(false)
      setNote(edit?.note ?? '')
      setErrors({})
    }
  }

  const guess = guessRoute(`${drug} ${dose} ${note}`)
  const route: RxRoute | '' = picked || guess || defaults().route
  // vrach tanlagan usul doza/izohdagi so'zga mos kelmasa — ogohlantirish (masalan, «1/2 таблетка», usul — m/o)
  const mismatch = !!picked && !!guess && picked !== guess
  const days = parseDays(daysText)
  const clearError = (k: keyof Errors) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e))

  const changed =
    edit && route && days
      ? changedFields(edit, { drug: drug.trim(), dose: dose.trim(), route, times: [...times].sort(), startDate, days, note: note.trim() || undefined })
      : undefined
  // hozirgi holati bo'yicha: oyna ochiq turganda hamshira belgi qo'yishi mumkin
  const current = edit && db.prescriptions.find((r) => r.id === edit.id)
  const plan =
    open && current?.status === 'active' && changed && Object.keys(changed).length && times.length
      ? planRxEdit(db, db.stays.find((s) => s.id === current.stayId), current, { ...current, ...changed }, now)
      : undefined
  // oyna ochiq turganda boshqa xodim shu tayinlovni o'zgartirgan: bu yerda eski qiymatlar ko'rinib turibdi
  const stale = !busy && !!edit && !!current && content(current) !== content(edit)

  // boshlangan kurs: boshlanishi surilsa ham o'sha kuni tugaydi (kunlar sonini vrach o'zi o'zgartirmagan bo'lsa)
  const changeStart = (v: string) => {
    setStartDate(v)
    if (!edit?.stayId || ownDays) return
    const started = !!edit.replacesId || edit.startDate < todayISO() || db.taskMarks.some((m) => m.prescriptionId === edit.id)
    const left = diffDays(v, rxEndDate(edit)) + 1
    setDaysText(String(started && left >= 1 && left <= MAX_DAYS ? left : edit.days))
  }

  const submit = (again: boolean) => {
    const next: Errors = {
      drug: drug.trim() ? undefined : tr('Dori nomini kiriting', 'Введите название препарата'),
      route: route ? undefined : tr('Qabul qilish usulini tanlang', 'Выберите способ введения'),
      times: times.length ? undefined : tr('Kamida bitta vaqt tanlang', 'Выберите хотя бы одно время'),
      days: days ? undefined : tr(`1 dan ${MAX_DAYS} gacha kun`, `От 1 до ${MAX_DAYS} дней`),
    }
    setErrors(next)
    if (next.drug || next.route || next.times || !days || !route) return
    if (edit) {
      if (stale || plan?.kind === 'days') return
      if (!changed || !Object.keys(changed).length) return onClose()
      void run(async () => {
        await editPrescription(edit.id, changed)
        toast(tr("Tayinlov o'zgartirildi", 'Назначение изменено'))
        // javob kelguncha boshqa tayinlov ochilgan bo'lsa — uning oynasi yopilib ketmasin
        if (shown.current === edit.id) onClose()
      })
      return
    }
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
      icon={edit ? Pencil : Pill}
      size="lg"
      title={
        edit
          ? tr('Tayinlovni tahrirlash', 'Изменить назначение')
          : stayId
            ? tr("Tayinlov qo'shish", 'Добавить назначение')
            : tr("Retseptga dori qo'shish", 'Добавить препарат в рецепт')
      }
      subtitle={
        stayId
          ? tr('Hamshira vazifalari shu jadval bo‘yicha avtomatik hosil bo‘ladi', 'Задачи медсестёр формируются автоматически по этому графику')
          : tr('Ambulator retsept — bemor uyda qabul qiladi', 'Амбулаторный рецепт — пациент принимает дома')
      }
      footer={
        <>
          {/* tugma ustida: uzun formada pastga tushib, ko'rinmay qolmasin */}
          {stale ? (
            <Notice tone="error">
              {tr("Bu tayinlovni hozirgina boshqa xodim o'zgartirdi. Oynani yopib, qaytadan oching.", 'Это назначение только что изменил другой сотрудник. Закройте окно и откройте заново.')}
            </Notice>
          ) : (
            plan && <EditNotice plan={plan} startDate={startDate} perDay={times.length} today={toISODate(now)} />
          )}
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          {!edit && (
            <Button variant="secondary" icon={Plus} loading={busy && more} disabled={busy} onClick={() => submit(true)}>
              {tr("Saqlab, yana qo'shish", 'Сохранить и добавить ещё')}
            </Button>
          )}
          <Button variant="primary" loading={busy && (!more || !!edit)} disabled={busy} onClick={() => submit(false)}>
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
            autoFocus={!edit}
            onChange={(v) => {
              setDrug(v)
              if (v.trim()) clearError('drug')
            }}
          />
        </Field>
        <Field label={tr('Doza', 'Доза')}>
          {/* tahrirda kursor shu yerda: aks holda klaviatura oyna ortidagi jadvalda qoladi */}
          <input className="input" value={dose} autoFocus={!!edit} onChange={(e) => setDose(e.target.value)} placeholder="1 g, 500 mg, 2 ml, 1 tab." />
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
                  setOwnDays(true)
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
                aria-invalid={!!errors.days || plan?.kind === 'days'}
                value={daysText}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, '').slice(0, 2)
                  setDaysText(raw)
                  setOwnDays(true)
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
          <input type="date" className="input" value={startDate} onChange={(e) => changeStart(e.target.value || todayISO())} />
        </Field>
        <Field label={tr('Izoh', 'Примечание')}>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ovqatdan keyin, sekin yuborilsin...', 'После еды, вводить медленно...')} />
        </Field>
      </div>
    </Modal>
  )
}
