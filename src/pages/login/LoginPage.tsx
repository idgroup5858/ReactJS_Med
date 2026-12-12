import { BedDouble, FlaskConical, HeartPulse, Loader2, Lock, LogIn, ScanFace, ShieldCheck, Stethoscope, User } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { errorText } from '@/api/errors'
import { http } from '@/api/http'
import { homePath, login, useSession } from '@/app/session'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Avatar } from '@/components/ui/misc'
import type { LoginInfo } from '@/domain/api'
import { shortName } from '@/domain/format'
import { ROLES, roleLabel } from '@/domain/labels'
import type { Role } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import logoWide from '@/assets/logo-wide.png'
import { LogoWatermarks, type Watermark } from '@/components/layout/LogoWatermarks'

/** demo xodimlarning hammasida shu parol (serverdagi seed qo'yadi) — tezkor kirish tugmalari shu bilan kiradi */
const DEMO_PASSWORD = '1234'

/** chap ko'k panel: oq siluetlar */
const PANEL_MARKS: Watermark[] = [
  { kind: 'wide', w: 64, at: { top: '-9%', left: '-34%' }, rotate: -12, opacity: 0.07 },
  { kind: 'mark', w: 32, at: { bottom: '-12%', right: '-9%' }, rotate: 14, opacity: 0.09 },
  { kind: 'mark', w: 13, at: { top: '7%', right: '7%' }, rotate: -9, opacity: 0.08 },
  { kind: 'wide', w: 40, at: { bottom: '3%', left: '-16%' }, rotate: 7, opacity: 0.06 },
]
/** o'ng och fon: rangli, juda xira */
const FORM_MARKS: Watermark[] = [
  { kind: 'wide', w: 58, at: { top: '-14%', right: '-36%' }, rotate: 10, opacity: 0.06 },
  { kind: 'mark', w: 28, at: { bottom: '-10%', left: '-12%' }, rotate: -14, opacity: 0.07 },
  { kind: 'mark', w: 11, at: { top: '34%', left: '3%' }, rotate: 8, opacity: 0.06 },
  { kind: 'wide', w: 30, at: { bottom: '4%', right: '-6%' }, rotate: -6, opacity: 0.05 },
]

export default function LoginPage() {
  const tr = useTr()
  const loc = useLoc()
  const me = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState<LoginInfo | null>(null)
  const [busy, run] = useBusy()
  /** tezkor kirishda bosilgan xodim — kartochkasida aylanuvchi belgi */
  const [quickId, setQuickId] = useState<string>()

  // baza kirishdan keyin yuklanadi — klinika nomi/manzili va (demo rejimida) tezkor kirish ro'yxati alohida so'rov bilan
  useEffect(() => {
    let alive = true
    http
      .get<LoginInfo>('/auth/login-info', null)
      .then((res) => {
        if (alive) setInfo(res)
      })
      .catch((e: unknown) => console.warn(e))
    return () => {
      alive = false
    }
  }, [])

  // kirgandan keyin: qaytish manzili (sessiyasiz ochilgan sahifa), bo'lmasa — rolning bosh sahifasi
  const from = (location.state as { from?: string } | null)?.from
  const nextPath = (role: Role) => (from && !from.startsWith('/login') ? from : homePath(role))

  if (me) return <Navigate to={nextPath(me.role)} replace />

  const enter = (loginName: string, pass: string, quick?: string) =>
    run(async () => {
      setError('')
      setQuickId(quick)
      try {
        const s = await login(loginName, pass)
        navigate(nextPath(s.role), { replace: true })
      } catch (e) {
        setError(errorText(e))
        setQuickId(undefined)
      }
    })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void enter(name, password)
  }

  const clinic = info?.clinic
  const staff = info?.demo ? (info.staff ?? []) : []

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* chap: brend */}
      <div className="relative hidden overflow-hidden bg-brand-gradient text-white lg:flex lg:flex-col lg:p-12">
        <div className="pointer-events-none absolute -top-32 -right-32 size-[28rem] rounded-full bg-aqua-300/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 size-[26rem] rounded-full bg-brand-300/25 blur-3xl" />
        <LogoWatermarks tone="white" marks={PANEL_MARKS} />
        <div className="relative flex flex-1 flex-col items-center justify-center text-center">
          <img src={logoWide} alt="Vita Med" className="logo-stroke h-28 w-auto" />
          <h1 className="mt-10 text-4xl leading-tight font-bold tracking-tight">{tr('Klinika boshqaruv tizimi', 'Система управления клиникой')}</h1>
          <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/85">
            {tr(
              "Qabulxona, kassa, vrach qabuli, statsionar, hamshira postlari, laboratoriya va diagnostika — hammasi bitta tizimda.",
              'Регистратура, касса, приём врача, стационар, сестринский пост, лаборатория и диагностика — в одной системе.',
            )}
          </p>
          <div className="mt-8 grid w-full max-w-lg grid-cols-2 gap-3 text-left">
            {[
              { icon: Stethoscope, t: tr('Elektron kasallik tarixi', 'Электронная история болезни') },
              { icon: BedDouble, t: tr('Palatalar va o‘rinlar nazorati', 'Контроль палат и коек') },
              { icon: HeartPulse, t: tr('Hamshira vazifalari real vaqtda', 'Задачи медсестёр в реальном времени') },
              { icon: FlaskConical, t: tr('Tahlil va UZI blankalari', 'Бланки анализов и УЗИ') },
            ].map((f) => (
              <div key={f.t} className="flex items-center gap-3 rounded-2xl bg-white/12 p-3 ring-1 ring-white/20 backdrop-blur-sm">
                <f.icon size={20} className="shrink-0" />
                <span className="text-[13px] font-medium">{f.t}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-center text-xs text-white/70">
          {clinic && (
            <>
              {clinic.legalName} · {clinic.address} · {clinic.phone}
            </>
          )}
        </div>
      </div>

      {/* o'ng: kirish */}
      <div className="relative isolate flex flex-col overflow-hidden">
        <LogoWatermarks marks={FORM_MARKS} className="-z-10" />
        <div className="flex items-center justify-between p-5">
          <img src={logoWide} alt="Vita Med" className="h-10 w-auto lg:invisible" />
          <LanguageSwitcher />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-10">
          <div className="w-full max-w-md">
            <div className="card overflow-hidden">
              <div className="h-1.5 bg-brand-gradient" />
              <form onSubmit={submit} className="space-y-4 p-7">
                <div>
                  <div className="flex items-center gap-2 text-brand-600">
                    <ShieldCheck size={18} />
                    <span className="text-xs font-bold tracking-widest uppercase">{tr('Xodimlar uchun', 'Для сотрудников')}</span>
                  </div>
                  <h2 className="mt-1 text-2xl font-bold text-brand-950">{tr('Tizimga kirish', 'Вход в систему')}</h2>
                </div>
                <Field label={tr('Login', 'Логин')}>
                  <div className="relative">
                    <User size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                    <input className="input pl-9" value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="username" />
                  </div>
                </Field>
                <Field label={tr('Parol', 'Пароль')} error={error}>
                  <div className="relative">
                    <Lock size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                    <input className="input pl-9" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                  </div>
                </Field>
                {info?.faceIdRequired && (
                  <div className="flex items-start gap-2.5 rounded-xl bg-sky-soft px-3.5 py-2.5 text-[12.5px] text-slate-600">
                    <ScanFace size={16} className="mt-0.5 shrink-0 text-brand-600" />
                    {tr(
                      "FaceID yoqilgan: avval terminalda «Kirish» tugmasini bosib, yuzingizni ko'rsating — keyin login va parol bilan kiring.",
                      'Включён FaceID: сначала нажмите «Вход» на терминале и покажите лицо — затем войдите по логину и паролю.',
                    )}
                  </div>
                )}
                <Button type="submit" variant="primary" size="lg" icon={LogIn} block loading={busy && !quickId} disabled={busy}>
                  {tr('Kirish', 'Войти')}
                </Button>
              </form>
            </div>

            {/* demo: bir bosishda kirish (faqat server demo rejimida bo'lsa) */}
            {staff.length > 0 && (
              <div className="mt-6">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span className="h-px flex-1 bg-slate-200" />
                  {tr(`Sinov uchun tezkor kirish (parol: ${DEMO_PASSWORD})`, `Быстрый вход для теста (пароль: ${DEMO_PASSWORD})`)}
                  <span className="h-px flex-1 bg-slate-200" />
                </div>
                <div className="grid max-h-[22rem] grid-cols-2 gap-2 overflow-y-auto pr-1">
                  {ROLES.flatMap((role) => staff.filter((s) => s.role === role)).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void enter(s.login, DEMO_PASSWORD, s.id)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-brand-300 hover:bg-brand-50/60 hover:shadow-card disabled:cursor-wait"
                    >
                      {quickId === s.id ? (
                        <span className="grid size-8 shrink-0 place-items-center">
                          <Loader2 size={18} className="animate-spin text-brand-500" />
                        </span>
                      ) : (
                        <Avatar name={s.fullName} size={32} />
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-semibold text-slate-800">{shortName(s.fullName)}</div>
                        <div className="truncate text-[11px] text-slate-500">
                          {s.specialty ? loc(s.specialty) : roleLabel(tr, s.role)} · <span className="font-mono">{s.login}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
