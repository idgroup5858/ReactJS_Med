import { Eye, EyeOff, Save, ScanFace, UserCog } from 'lucide-react'
import { useState } from 'react'
import { renewToken, withTokenRenewal } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { cleanPercents, saveStaff } from '@/data/actions'
import { uid, useDb } from '@/data/db'
import { categoryReferralPercent, SHARE_ROLES } from '@/domain/clinic'
import { nowISO } from '@/domain/dates'
import { fmtMoney } from '@/domain/format'
import { roleLabel, ROLES } from '@/domain/labels'
import type { Role, Staff } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { StaffPhotoField } from '@/components/domain/StaffPhoto'
import { SpecialtyPicker } from './SpecialtyPicker'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'
import { parsePercentDraft, toPercentDraft, type PercentDraft } from '../shared/percentDraft'
import { ReferralPercentsGrid } from '../shared/ReferralPercentsGrid'
import { Switch } from '../shared/Switch'

interface Form {
  fullName: string
  role: Role
  login: string
  /** yangi parol (brauzer eski parolni bilmaydi): yangi xodimga majburiy, tahrirda bo'sh — o'zgarmaydi */
  password: string
  phone: string
  specialtyId?: string
  cabinet: string
  /** tabel raqami (FaceID terminali) — faqat raqam, bo'sh — yo'q */
  employeeNo: string
  /** FaceID bilan kirish — tabel raqamisiz va adminga qo'yilmaydi */
  faceId: boolean
  consultPrice: string
  sharePercent: string
  /** palata ulushi (faqat vrach; bo'sh — standart) */
  stayPercent: string
  /** yo'llanma ulushi — toifa bo'yicha (bo'sh — standart) */
  referral: PercentDraft
  active: boolean
  photo?: string
}

const WITH_SPECIALTY: Role[] = ['doctor', 'diagnostics', 'physio', 'lab', 'admin']
const NURSE_ONLY: Role[] = ['nurse']

/**
 * Xodim qo'shish / tahrirlash. O'zini nofaol qila olmaydi va admin rolini olib tashlay olmaydi. [nurseOnly] — katta
 * hamshira: faqat hamshira (rol o'zgarmaydi, ulush maydoni yo'q — admin qo'ygani serverda qoladi).
 */
export function StaffModal({
  open,
  onClose,
  staff,
  meId,
  defaultRole,
  nurseOnly,
}: {
  open: boolean
  onClose: () => void
  staff?: Staff
  meId: string
  defaultRole?: Role
  nurseOnly?: boolean
}) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const isSelf = staff?.id === meId
  const [showPass, setShowPass] = useState(!staff)
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()
  const [form, setForm] = useState<Form>(() => ({
    fullName: staff?.fullName ?? '',
    role: nurseOnly ? 'nurse' : (staff?.role ?? defaultRole ?? 'doctor'),
    login: staff?.login ?? '',
    password: '',
    phone: staff?.phone ?? '+998 ',
    specialtyId: staff?.specialtyId,
    cabinet: staff?.cabinet ?? '',
    employeeNo: staff?.employeeNo != null ? String(staff.employeeNo) : '',
    faceId: !!staff?.faceId,
    consultPrice: staff?.consultPrice != null ? String(staff.consultPrice) : '',
    sharePercent: staff?.sharePercent != null ? String(staff.sharePercent) : '',
    stayPercent: staff?.stayPercent != null ? String(staff.stayPercent) : '',
    referral: toPercentDraft(staff?.referralPercents),
    active: staff?.active ?? true,
    photo: staff?.photo,
  }))
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  const login = form.login.trim().toLowerCase()
  const loginTaken = !!login && db.staff.some((s) => s.id !== staff?.id && s.login.toLowerCase() === login)
  const pctNum = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')))
  const badPct = (n: number | undefined) => n !== undefined && (!Number.isFinite(n) || n < 0 || n > 100)
  const shareNum = pctNum(form.sharePercent)
  const stayNum = form.role === 'doctor' ? pctNum(form.stayPercent) : undefined
  const referral = parsePercentDraft(form.role === 'doctor' ? form.referral : {})
  const employeeNo = form.employeeNo === '' ? undefined : Number(form.employeeNo)
  const employeeNoOwner = employeeNo === undefined ? undefined : db.staff.find((s) => s.id !== staff?.id && s.employeeNo === employeeNo)
  const errors = {
    fullName: form.fullName.trim().split(/\s+/).length < 2 ? tr('Familiya va ismini kiriting', 'Введите фамилию и имя') : undefined,
    login: !login
      ? tr('Login kiriting', 'Введите логин')
      : !/^[a-z0-9._-]{3,}$/.test(login)
        ? tr('Kamida 3 belgi: lotin harf, raqam, . _ -', 'Минимум 3 символа: латиница, цифры, . _ -')
        : loginTaken
          ? tr('Bu login band', 'Логин занят')
          : undefined,
    // yangi xodimga — majburiy; tahrirda bo'sh qoldirilsa parol o'zgarmaydi
    password: (!staff || form.password) && form.password.length < 4 ? tr('Kamida 4 belgi', 'Минимум 4 символа') : undefined,
    sharePercent: badPct(shareNum) ? tr("0–100 oralig'ida", 'От 0 до 100') : undefined,
    stayPercent: badPct(stayNum) ? tr("0–100 oralig'ida", 'От 0 до 100') : undefined,
    referral: referral.bad.length ? tr("Foiz 0–100 oralig'ida bo'lsin", 'Процент — от 0 до 100') : undefined,
    employeeNo:
      employeeNo !== undefined && (employeeNo < 1 || employeeNo > 999_999_999)
        ? tr('1 dan 999 999 999 gacha', 'От 1 до 999 999 999')
        : employeeNoOwner
          ? tr(`Bu raqam boshqa xodimda: ${employeeNoOwner.fullName}`, `Этот номер у другого сотрудника: ${employeeNoOwner.fullName}`)
          : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined)
  // FaceID — terminal xodimni tabel raqami bilan yuboradi; admin tekshirilmaydi (avariyada FaceID ni o'chira olsin)
  const role = isSelf ? staff.role : form.role
  const faceIdBlock = role === 'admin' ? 'admin' : employeeNo === undefined ? 'no-number' : undefined
  const faceIdOn = form.faceId && !faceIdBlock

  const isDoctor = form.role === 'doctor'
  const shareDefault = SHARE_ROLES.includes(form.role)
  const spec = WITH_SPECIALTY.includes(form.role) ? db.specialties.find((s) => s.id === form.specialtyId) : undefined

  const save = () => {
    setTried(true)
    if (!valid) return
    const price = Number(form.consultPrice.replace(/\D/g, ''))
    const item: Staff = {
      id: staff?.id ?? uid('u'),
      fullName: form.fullName.trim().replace(/\s+/g, ' '),
      role: isSelf ? staff.role : form.role,
      login,
      phone: form.phone.trim(),
      active: isSelf ? true : form.active,
      specialtyId: spec?.id,
      specialty: spec ? { ...spec.name } : undefined,
      cabinet: form.cabinet.trim() || undefined,
      employeeNo,
      faceId: faceIdOn || undefined,
      consultPrice: isDoctor && form.consultPrice.replace(/\D/g, '') !== '' ? price : undefined,
      sharePercent: shareNum,
      stayPercent: stayNum,
      referralPercents: cleanPercents(referral.percents),
      photo: form.photo,
      createdAt: staff?.createdAt ?? nowISO(),
    }
    // server xatosi (login band, o'zini nofaol qilish, oxirgi admin, ...) — oyna chiqadi, modal ochiq qoladi
    void run(async () => {
      const password = form.password || undefined
      if (isSelf && password) {
        // o'z paroli: server barcha eski tokenlarni bekor qiladi — shu tab yangi parol bilan qayta kiradi (sessiya
        // uzilmaydi). Qayta kirib bo'lmasa (tarmoq) — keyingi so'rovda kirish sahifasiga o'tadi, yangi parol bilan kiriladi.
        await withTokenRenewal(async () => {
          await saveStaff({ ...item, password })
          await renewToken(login, password).catch(() => undefined)
        })
      } else await saveStaff({ ...item, password })
      toast(staff ? tr('Xodim saqlandi', 'Сотрудник сохранён') : tr("Xodim qo'shildi", 'Сотрудник добавлен'))
      onClose()
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={UserCog}
      title={staff ? tr('Xodimni tahrirlash', 'Редактирование сотрудника') : tr('Yangi xodim', 'Новый сотрудник')}
      subtitle={staff ? staff.fullName : tr("Login va parol bilan tizimga kiradi", 'Входит в систему по логину и паролю')}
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
        <Field className="sm:col-span-2" label={tr('F.I.Sh.', 'Ф.И.О.')} required error={err('fullName')}>
          <input className="input" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} placeholder={tr('Familiya Ism Otasining ismi', 'Фамилия Имя Отчество')} autoFocus={!staff} />
        </Field>
        <Field label={tr('Lavozim (rol)', 'Должность (роль)')} required hint={isSelf ? tr("O'z rolingizni o'zgartira olmaysiz", 'Нельзя изменить свою роль') : undefined}>
          <select className="input" value={form.role} disabled={isSelf || nurseOnly} onChange={(e) => set('role', e.target.value as Role)}>
            {(nurseOnly ? NURSE_ONLY : ROLES).map((r) => (
              <option key={r} value={r}>
                {roleLabel(tr, r)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={tr('Telefon', 'Телефон')}>
          <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" />
        </Field>
        <Field label={tr('Login', 'Логин')} required error={err('login')}>
          <input className="input" value={form.login} onChange={(e) => set('login', e.target.value.replace(/\s/g, ''))} autoComplete="off" />
        </Field>
        <Field label={tr('Parol', 'Пароль')} required={!staff} error={err('password')} hint={staff ? tr("Bo'sh qoldirilsa — o'zgarmaydi", 'Оставьте пустым — не изменится') : undefined}>
          <div className="relative">
            <input className="input pr-10" type={showPass ? 'text' : 'password'} value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-slate-100"
              title={showPass ? tr('Yashirish', 'Скрыть') : tr("Ko'rsatish", 'Показать')}
            >
              {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </Field>

        {WITH_SPECIALTY.includes(form.role) && <SpecialtyPicker role={form.role} value={form.specialtyId} onChange={(id) => set('specialtyId', id)} />}
        <Field label={tr('Kabinet', 'Кабинет')}>
          <input className="input" value={form.cabinet} onChange={(e) => set('cabinet', e.target.value)} placeholder="101" />
        </Field>
        <Field label={tr('Tabel raqami (FaceID)', 'Табельный номер (FaceID)')} error={err('employeeNo')} hint={tr('Terminal va HR tizimidagi raqam bilan bir xil', 'Как в терминале и в системе HR')}>
          <input className="input tabular-nums" inputMode="numeric" value={form.employeeNo} onChange={(e) => set('employeeNo', e.target.value.replace(/\D/g, '').slice(0, 9))} placeholder="17" />
        </Field>
        <div className={cx('flex items-start gap-3 rounded-xl border px-3.5 py-3 sm:col-span-2', faceIdOn ? 'border-brand-200 bg-brand-50' : 'border-slate-200')}>
          <span className={cx('grid size-9 shrink-0 place-items-center rounded-lg', faceIdOn ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-400')}>
            <ScanFace size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-brand-950">{tr('FaceID bilan kirish', 'Вход через FaceID')}</div>
            <div className="mt-0.5 text-xs text-slate-500">
              {faceIdBlock === 'admin'
                ? tr("Administrator tekshirilmaydi — terminal ishlamasa FaceID ni o'chira olishi uchun", 'Администратор не проверяется — чтобы мог отключить FaceID, если терминал не работает')
                : faceIdBlock === 'no-number'
                  ? tr('Avval tabel raqamini kiriting — terminal xodimni shu raqam bilan yuboradi', 'Сначала укажите табельный номер — терминал передаёт сотрудника по нему')
                  : role === 'nurse'
                    ? tr("Tizimga kirish va smenani ochish / yopish — faqat terminaldan o'tgandan keyin", 'Вход в систему и открытие / закрытие смены — только после терминала')
                    : tr("Tizimga faqat terminalda «Kirish» bosgandan keyin kiradi", 'Входит в систему только после «Вход» на терминале')}
            </div>
            {faceIdOn && !db.settings.faceIdRequired && (
              <div className="mt-1 text-xs font-medium text-amber-700">
                {tr("Sozlamalar → FaceID'da umumiy tugma o'chiq — hozircha tekshirilmaydi", 'В Настройках → FaceID общий переключатель выключен — пока не проверяется')}
              </div>
            )}
          </div>
          <Switch checked={faceIdOn} disabled={!!faceIdBlock} onChange={(v) => set('faceId', v)} />
        </div>
        {isDoctor && (
          <Field label={tr("Ko'rik narxi", 'Цена приёма')} hint={tr(`Bo'sh — standart (${fmtMoney(db.settings.defaultConsultPrice)} so'm)`, `Пусто — стандарт (${fmtMoney(db.settings.defaultConsultPrice)} сум)`)}>
            <input className="input tabular-nums" inputMode="numeric" value={form.consultPrice} onChange={(e) => set('consultPrice', e.target.value.replace(/\D/g, ''))} />
          </Field>
        )}
        {!nurseOnly && (
          <Field
            label={isDoctor ? tr('Xizmat ulushi, %', 'Доля за услуги, %') : tr('Ulush, %', 'Доля, %')}
            error={err('sharePercent')}
            hint={
              isDoctor
                ? tr("Qabul, bajargan. Bo'sh — standart", 'Приём, выполнение. Пусто — стандарт')
                : shareDefault
                  ? tr("Bo'sh — standart foiz (Sozlamalar)", 'Пусто — стандартный процент (Настройки)')
                  : tr('Ixtiyoriy: faqat bajargan xizmatlaridan', 'Необязательно: только с выполненных услуг')
            }
          >
            <input
              className="input tabular-nums"
              inputMode="decimal"
              value={form.sharePercent}
              onChange={(e) => set('sharePercent', e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder={shareDefault ? tr(`${db.settings.defaultSharePercent}% (standart)`, `${db.settings.defaultSharePercent}% (стандарт)`) : '0'}
            />
          </Field>
        )}
        {isDoctor && (
          <Field
            label={tr('Palata ulushi, %', 'Доля за палату, %')}
            error={err('stayPercent')}
            hint={tr("O'zi yotqizgan bemorning palata pulidan. Bo'sh — standart", 'С оплаты палаты своего пациента. Пусто — стандарт')}
          >
            <input
              className="input tabular-nums"
              inputMode="decimal"
              value={form.stayPercent}
              onChange={(e) => set('stayPercent', e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder={tr(`${db.settings.defaultStayPercent ?? 0}% (standart)`, `${db.settings.defaultStayPercent ?? 0}% (стандарт)`)}
            />
          </Field>
        )}
        {isDoctor && (
          <div className="sm:col-span-2">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="label mb-0">{tr("Yo'llanma ulushi — toifalar bo'yicha, %", 'Доля за направление — по категориям, %')}</span>
              <span className="text-[11.5px] text-slate-400">{tr("Bo'sh — standart (kulrang raqam, Sozlamalardan)", 'Пусто — стандарт (серое число, из Настроек)')}</span>
            </div>
            <div className="rounded-xl border border-slate-200 p-2">
              <ReferralPercentsGrid value={form.referral} onChange={(v) => set('referral', v)} standardOf={(c) => categoryReferralPercent(db, c)} bad={referral.bad} />
            </div>
            {err('referral') && <div className="mt-1.5 text-xs text-rose-600">{err('referral')}</div>}
          </div>
        )}
        <div className="sm:col-span-2">
          <span className="label">{tr('Rasm', 'Фото')}</span>
          <StaffPhotoField
            name={form.fullName.trim() || tr('Yangi xodim', 'Новый сотрудник')}
            sub={`${spec ? loc(spec.name) : roleLabel(tr, form.role)}${form.cabinet.trim() ? ` · ${tr('kabinet', 'кабинет')} ${form.cabinet.trim()}` : ''}`}
            photo={form.photo}
            onChange={(p) => set('photo', p)}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" className="size-4 accent-brand-600" checked={isSelf ? true : form.active} disabled={isSelf} onChange={(e) => set('active', e.target.checked)} />
          {tr('Faol (tizimga kira oladi)', 'Активен (может входить в систему)')}
        </label>
      </div>
    </Modal>
  )
}
