import { Eye, EyeOff, KeyRound, Save, UserRound } from 'lucide-react'
import { useState } from 'react'
import { errorText, isApiError } from '@/api/errors'
import { useMe } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { StaffPhotoField } from '@/components/domain/StaffPhoto'
import { changePassword, updateProfile } from '@/data/actions'
import { roleLabel } from '@/domain/labels'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'

function PassInput({ value, onChange, show, onToggle, autoComplete }: { value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void; autoComplete: string }) {
  const tr = useTr()
  return (
    <div className="relative">
      <input className="input pr-10" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
      <button
        type="button"
        onClick={onToggle}
        className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-slate-100"
        title={show ? tr('Yashirish', 'Скрыть') : tr("Ko'rsatish", 'Показать')}
      >
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  )
}

/** Server rad etgan parol (maydon ostida ko'rsatiladi). Maydondagi qiymat o'zgarsa — xato yo'qoladi. */
interface Rejected {
  field: 'current' | 'next'
  value: string
  text: string
}

/**
 * Har bir xodim o'z profilini tahrirlaydi: F.I.Sh., telefon, parol.
 * Rol, login, ulush, narx — faqat administrator (Xodimlar sahifasi).
 * Joriy parolni server tekshiradi (brauzer parolni bilmaydi).
 */
export function ProfileModal({ onClose }: { onClose: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const me = useMe()
  const [fullName, setFullName] = useState(me.fullName)
  const [phone, setPhone] = useState(me.phone)
  const [photo, setPhoto] = useState(me.photo)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [show, setShow] = useState(false)
  const [tried, setTried] = useState(false)
  const [rejected, setRejected] = useState<Rejected | null>(null)
  const [busy, run] = useBusy()

  const name = fullName.trim().replace(/\s+/g, ' ')
  const changingPass = !!(current || next || repeat)
  const rejectedText = (field: Rejected['field'], value: string) => (rejected?.field === field && rejected.value === value ? rejected.text : undefined)
  const errors = {
    fullName: name.split(' ').length < 2 ? tr('Familiya va ismini kiriting', 'Введите фамилию и имя') : undefined,
    current: changingPass ? (current ? rejectedText('current', current) : tr('Joriy parolni kiriting', 'Введите текущий пароль')) : undefined,
    next: changingPass
      ? next.length < 4
        ? tr('Kamida 4 belgi', 'Минимум 4 символа')
        : next === current
          ? tr('Yangi parol eskisidan farq qilsin', 'Новый пароль должен отличаться от старого')
          : rejectedText('next', next)
      : undefined,
    repeat: changingPass && repeat !== next ? tr('Parollar mos kelmadi', 'Пароли не совпадают') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined)
  const profileChanged = name !== me.fullName || phone.trim() !== me.phone || photo !== me.photo
  const dirty = profileChanged || changingPass

  const save = () => {
    setTried(true)
    if (!valid) return
    if (!dirty) return onClose()
    // avval profil, keyin parol (faqat o'zgarganlari); oyna faqat ikkalasi ham saqlansa yopiladi
    void run(async () => {
      if (profileChanged) await updateProfile({ fullName: name, phone: phone.trim(), photo })
      if (changingPass) {
        try {
          await changePassword({ current, next })
        } catch (e) {
          // parol xatosi — tegishli maydon ostida, boshqasi — oyna (run)
          if (isApiError(e, 'wrong_password')) setRejected({ field: 'current', value: current, text: errorText(e) })
          else if (isApiError(e, 'weak_password') || isApiError(e, 'same_password')) setRejected({ field: 'next', value: next, text: errorText(e) })
          else throw e
          return
        }
      }
      toast(changingPass ? tr("Profil saqlandi, parol o'zgartirildi", 'Профиль сохранён, пароль изменён') : tr('Profil saqlandi', 'Профиль сохранён'))
      onClose()
    })
  }

  const passProps = { show, onToggle: () => setShow((v) => !v) }

  return (
    <Modal
      open
      onClose={onClose}
      icon={UserRound}
      title={tr('Mening profilim', 'Мой профиль')}
      subtitle={tr("Ism, telefon va parolni o'zingiz o'zgartirasiz", 'Имя, телефон и пароль меняете сами')}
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
      <StaffPhotoField
        name={name || me.fullName}
        sub={`${me.specialty ? loc(me.specialty) : roleLabel(tr, me.role)}${me.cabinet ? ` · ${tr('kabinet', 'кабинет')} ${me.cabinet}` : ''}`}
        extra={
          <>
            {tr('Login', 'Логин')}: <span className="font-semibold text-slate-700">{me.login}</span>
          </>
        }
        photo={photo}
        onChange={setPhoto}
      />

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label={tr('F.I.Sh.', 'Ф.И.О.')} required error={err('fullName')}>
          <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={tr('Familiya Ism Otasining ismi', 'Фамилия Имя Отчество')} />
        </Field>
        <Field className="sm:col-span-2" label={tr('Telefon', 'Телефон')}>
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        </Field>
      </div>

      <div className="mt-6 mb-3 flex items-center gap-2 border-t border-slate-100 pt-5">
        <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600">
          <KeyRound size={16} />
        </span>
        <div>
          <div className="text-[14px] font-semibold text-brand-950">{tr("Parolni o'zgartirish", 'Смена пароля')}</div>
          <div className="text-xs text-slate-400">{tr("O'zgartirmasangiz — bo'sh qoldiring", 'Если не меняете — оставьте пустым')}</div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label={tr('Joriy parol', 'Текущий пароль')} error={err('current')}>
          <PassInput value={current} onChange={setCurrent} autoComplete="current-password" {...passProps} />
        </Field>
        <Field label={tr('Yangi parol', 'Новый пароль')} error={err('next')}>
          <PassInput value={next} onChange={setNext} autoComplete="new-password" {...passProps} />
        </Field>
        <Field label={tr('Yangi parolni takrorlang', 'Повторите новый пароль')} error={err('repeat')}>
          <PassInput value={repeat} onChange={setRepeat} autoComplete="new-password" {...passProps} />
        </Field>
      </div>
    </Modal>
  )
}
