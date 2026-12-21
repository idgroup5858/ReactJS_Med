import { Save, UserPlus, UserRoundPen } from 'lucide-react'
import { useId, useMemo, useState, type FormEvent } from 'react'
import { useMe } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { RadioGroup } from '@/components/ui/RadioGroup'
import { createPatient, updatePatient, type PatientInput } from '@/data/actions'
import { getDb, useDb } from '@/data/db'
import { todayISO } from '@/domain/dates'
import { PATIENT_SOURCES, SOURCE_NOTE_REQUIRED } from '@/domain/inputs'
import { BLOOD_GROUPS, patientSourceLabel, patientSourceNoteHint, patientSourceNoteLabel, sexLabel } from '@/domain/labels'
import { sourceNoteSuggestions } from '@/domain/sources'
import type { BloodGroup, Patient, PatientSource, Sex } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'

interface FormState {
  lastName: string
  firstName: string
  middleName: string
  birthDate: string
  sex: Sex | ''
  phone: string
  address: string
  bloodGroup: BloodGroup | ''
  rh: '+' | '-' | ''
  allergies: string
  workplace: string
  note: string
  source: PatientSource | ''
  sourceNote: string
}

const EMPTY: FormState = {
  lastName: '',
  firstName: '',
  middleName: '',
  birthDate: '',
  sex: '',
  phone: '+998 ',
  address: '',
  bloodGroup: '',
  rh: '',
  allergies: '',
  workplace: '',
  note: '',
  source: '',
  sourceNote: '',
}

/** "+998 90 123 45 67" ko'rinishiga keltirish (yozish paytida). */
function formatPhoneInput(raw: string): string {
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('998')) d = d.slice(3)
  d = d.slice(0, 9)
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean)
  return `+998 ${parts.join(' ')}`.trimEnd() + (parts.length === 0 ? ' ' : '')
}

function fromPatient(p: Patient): FormState {
  return {
    lastName: p.lastName,
    firstName: p.firstName,
    middleName: p.middleName ?? '',
    birthDate: p.birthDate,
    sex: p.sex,
    phone: formatPhoneInput(p.phone),
    address: p.address,
    bloodGroup: p.bloodGroup ?? '',
    rh: p.rh ?? '',
    allergies: p.allergies ?? '',
    workplace: p.workplace ?? '',
    note: p.note ?? '',
    source: p.source ?? '',
    sourceNote: p.sourceNote ?? '',
  }
}

/** Qidiruv matnidan boshlang'ich qiymatlar: raqam bo'lsa — telefon, aks holda — F.I.O. */
function fromQuery(q: string | undefined): FormState {
  if (!q?.trim()) return EMPTY
  const digits = q.replace(/\D/g, '')
  if (digits.length >= 5) return { ...EMPTY, phone: formatPhoneInput(digits) }
  const [lastName = '', firstName = '', middleName = ''] = q.trim().split(/\s+/)
  const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
  return { ...EMPTY, lastName: cap(lastName), firstName: cap(firstName), middleName: cap(middleName) }
}

interface PatientFormProps {
  onClose: () => void
  /** berilsa — tahrirlash, aks holda yangi bemor */
  patient?: Patient
  /** qidiruv matni: telefon yoki F.I.Sh. bilan oldindan to'ldiriladi */
  initialQuery?: string
  onSaved?: (p: Patient) => void
}

/** Bemorni ro'yxatga olish / tahrirlash oynasi. Har ochilishda forma qaytadan to'ldiriladi. */
export function PatientFormModal({ open, ...props }: PatientFormProps & { open: boolean }) {
  if (!open) return null
  return <PatientFormBody {...props} />
}

function PatientFormBody({ onClose, patient, initialQuery, onSaved }: PatientFormProps) {
  const tr = useTr()
  const me = useMe()
  const [f, setF] = useState<FormState>(() => (patient ? fromPatient(patient) : fromQuery(initialQuery)))
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [busy, run] = useBusy()

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }))
  const db = useDb()
  const noteListId = useId()
  // shu manba bo'yicha avval yozilgan kanal / banner / klinika nomlari — bir nom har xil yozilib ketmasin
  const noteSuggestions = useMemo(() => (f.source ? sourceNoteSuggestions(db, f.source) : []), [db, f.source])

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const errs: Partial<Record<keyof FormState, string>> = {}
    const required = tr("To'ldirilishi shart", 'Обязательное поле')
    if (!f.lastName.trim()) errs.lastName = required
    if (!f.firstName.trim()) errs.firstName = required
    if (!f.birthDate) errs.birthDate = required
    else if (f.birthDate > todayISO() || f.birthDate < '1900-01-01') errs.birthDate = tr("Sana noto'g'ri", 'Неверная дата')
    if (!f.sex) errs.sex = tr('Jinsini tanlang', 'Выберите пол')
    const digits = f.phone.replace(/\D/g, '')
    if (digits.length !== 12) errs.phone = tr("Telefon raqami to'liq emas", 'Неполный номер телефона')
    // manba: yangi bemorda majburiy; eski bemorda (maydon qo'shilishidan oldingi) — bo'sh qoldirsa bo'ladi
    if (!f.source && (!patient || patient.source)) errs.source = tr('Qayerdan bilib kelganini tanlang', 'Выберите, откуда узнал')
    if (f.source && SOURCE_NOTE_REQUIRED.includes(f.source) && !f.sourceNote.trim()) errs.sourceNote = required
    setErrors(errs)
    if (Object.keys(errs).length) return

    const input: PatientInput = {
      lastName: f.lastName.trim(),
      firstName: f.firstName.trim(),
      middleName: f.middleName.trim() || undefined,
      birthDate: f.birthDate,
      sex: f.sex as Sex,
      phone: `+${digits}`,
      address: f.address.trim(),
      bloodGroup: f.bloodGroup || undefined,
      rh: f.rh || undefined,
      allergies: f.allergies.trim() || undefined,
      workplace: f.workplace.trim() || undefined,
      note: f.note.trim() || undefined,
      source: f.source || undefined,
      sourceNote: (f.source && f.sourceNote.trim()) || undefined,
    }
    // serverga: xato bo'lsa — xabar chiqadi, oyna ochiq qoladi
    void run(async () => {
      if (patient) {
        await updatePatient(patient.id, input)
        toast(tr("Bemor ma'lumotlari saqlandi", 'Данные пациента сохранены'))
        onSaved?.(getDb().patients.find((p) => p.id === patient.id) ?? patient)
      } else {
        const created = await createPatient(input, me.id)
        toast(tr(`Bemor ro'yxatga olindi: № ${created.cardNo}`, `Пациент зарегистрирован: № ${created.cardNo}`))
        onSaved?.(created)
      }
      onClose()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={patient ? UserRoundPen : UserPlus}
      title={patient ? tr("Bemor ma'lumotlarini tahrirlash", 'Редактирование пациента') : tr("Yangi bemorni ro'yxatga olish", 'Регистрация нового пациента')}
      subtitle={patient ? `№ ${patient.cardNo}` : tr('Karta raqami avtomatik beriladi', 'Номер карты присваивается автоматически')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Save} loading={busy} onClick={() => submit()}>
            {patient ? tr('Saqlash', 'Сохранить') : tr("Ro'yxatga olish", 'Зарегистрировать')}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
        <Field label={tr('Familiya', 'Фамилия')} required error={errors.lastName}>
          <input className="input" value={f.lastName} onChange={(e) => set('lastName', e.target.value)} autoFocus />
        </Field>
        <Field label={tr('Ism', 'Имя')} required error={errors.firstName}>
          <input className="input" value={f.firstName} onChange={(e) => set('firstName', e.target.value)} />
        </Field>
        <Field label={tr('Otasining ismi', 'Отчество')}>
          <input className="input" value={f.middleName} onChange={(e) => set('middleName', e.target.value)} />
        </Field>

        <Field label={tr("Tug'ilgan sana", 'Дата рождения')} required error={errors.birthDate}>
          <input className="input" type="date" max={todayISO()} value={f.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
        </Field>
        <Field label={tr('Jinsi', 'Пол')} required error={errors.sex} group>
          <RadioGroup<Sex> value={f.sex} options={(['M', 'F'] as Sex[]).map((s) => ({ value: s, label: sexLabel(tr, s) }))} onChange={(s) => set('sex', s)} />
        </Field>
        <Field label={tr('Telefon', 'Телефон')} required error={errors.phone}>
          <input className="input tabular-nums" value={f.phone} onChange={(e) => set('phone', formatPhoneInput(e.target.value))} inputMode="tel" />
        </Field>

        <Field label={tr('Manzil', 'Адрес')} className="sm:col-span-3" hint={tr('Viloyat/tuman, mahalla, uy', 'Область/район, махалля, дом')}>
          <input className="input" value={f.address} onChange={(e) => set('address', e.target.value)} />
        </Field>

        <Field label={tr('Qon guruhi', 'Группа крови')}>
          <select className="input" value={f.bloodGroup} onChange={(e) => set('bloodGroup', e.target.value as BloodGroup | '')}>
            <option value="">—</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </Field>
        <Field label={tr('Rezus omil', 'Резус-фактор')}>
          <select className="input" value={f.rh} onChange={(e) => set('rh', e.target.value as '+' | '-' | '')}>
            <option value="">—</option>
            <option value="+">Rh+ ({tr('musbat', 'положительный')})</option>
            <option value="-">Rh− ({tr('manfiy', 'отрицательный')})</option>
          </select>
        </Field>
        <Field label={tr('Ish joyi, kasbi', 'Место работы, профессия')}>
          <input className="input" value={f.workplace} onChange={(e) => set('workplace', e.target.value)} />
        </Field>

        <Field label={tr('Qayerdan bilib keldi', 'Откуда узнал о клинике')} required={!patient || !!patient.source} error={errors.source}>
          <select className="input" value={f.source} onChange={(e) => set('source', e.target.value as PatientSource | '')}>
            <option value="">—</option>
            {PATIENT_SOURCES.map((s) => (
              <option key={s} value={s}>
                {patientSourceLabel(tr, s)}
              </option>
            ))}
          </select>
        </Field>
        {f.source && (
          <Field label={patientSourceNoteLabel(tr, f.source)} required={SOURCE_NOTE_REQUIRED.includes(f.source)} error={errors.sourceNote} className="sm:col-span-2">
            <input
              className="input"
              list={noteListId}
              maxLength={300}
              placeholder={patientSourceNoteHint(tr, f.source)}
              value={f.sourceNote}
              onChange={(e) => set('sourceNote', e.target.value)}
            />
            <datalist id={noteListId}>
              {noteSuggestions.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Field>
        )}

        <Field
          label={tr("Allergiya (dorilarning nojo'ya ta'siri)", 'Аллергия (побочное действие лекарств)')}
          className="sm:col-span-3"
          hint={tr("Masalan: Penitsillin — toshma", 'Например: Пенициллин — сыпь')}
        >
          <input className="input" value={f.allergies} onChange={(e) => set('allergies', e.target.value)} />
        </Field>
        <Field label={tr('Izoh', 'Примечание')} className="sm:col-span-3">
          <textarea className="input min-h-16" value={f.note} onChange={(e) => set('note', e.target.value)} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}
