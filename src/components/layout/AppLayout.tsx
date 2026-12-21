import { ArrowLeft, CalendarDays, LogOut, Menu, UserCog, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { navFor } from '@/app/nav'
import { logout, useMe, useSession } from '@/app/session'
import { useNow } from '@/app/useNow'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/misc'
import type { Role } from '@/domain/types'
import { cx } from '@/components/ui/cx'
import { useDb } from '@/data/db'
import { useSeenResults } from '@/data/seenResults'
import { openShift } from '@/domain/clinic'
import { fmtDate, fmtDateLong, fmtTime, shortName } from '@/domain/format'
import { roleLabel } from '@/domain/labels'
import { useLang, useLoc, useTr } from '@/i18n'
import { warmUpPrintService } from '@/lib/printService'
import { ResultsNotifier } from '@/pages/reception/readyResultsUi'
import logoWide from '@/assets/logo-wide.png'
import { LanguageSwitcher } from './LanguageSwitcher'
import { LogoWatermarks, type Watermark } from './LogoWatermarks'
import { ProfileModal } from './ProfileModal'

/** menyu: bitta katta oq siluet pastda */
const SIDEBAR_MARKS: Watermark[] = [{ kind: 'mark', w: 22, at: { bottom: '-6%', left: '-28%' }, rotate: -12, opacity: 0.07 }]
/** ish maydoni foni: rangli, juda xira, kontent orqasida */
const PAGE_MARKS: Watermark[] = [
  { kind: 'wide', w: 66, at: { top: '10%', right: '-22%' }, rotate: -10, opacity: 0.05 },
  { kind: 'mark', w: 30, at: { bottom: '-12%', left: '4%' }, rotate: 12, opacity: 0.06 },
  { kind: 'mark', w: 15, at: { top: '-3%', left: '30%' }, rotate: -7, opacity: 0.05 },
  { kind: 'wide', w: 34, at: { bottom: '5%', right: '6%' }, rotate: 6, opacity: 0.045 },
]

function Sidebar({ onNavigate, onProfile }: { onNavigate?: () => void; onProfile: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const me = useMe()
  const db = useDb()
  // qabulxona: natija ochilganda menyudagi "yangi natijalar" soni yangilansin
  useSeenResults()
  const navigate = useNavigate()
  const items = navFor(me.role, db)
  const work = items.filter((i) => i.group === 'work')
  const admin = items.filter((i) => i.group === 'admin')

  const link = (it: (typeof items)[number]) => {
    const badge = it.badge?.(db, me.role) ?? 0
    return (
      <NavLink
        key={it.to}
        to={it.to}
        end={it.end}
        onClick={onNavigate}
        className={({ isActive }) =>
          cx(
            'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition',
            isActive ? 'bg-white text-brand-700 shadow-[0_6px_18px_-8px_rgb(0_0_0/0.35)]' : 'text-white/85 hover:bg-white/12 hover:text-white',
          )
        }
      >
        {({ isActive }) => (
          <>
            <it.icon size={18} className={isActive ? 'text-brand-500' : 'text-white/70 group-hover:text-white'} />
            <span className="truncate">{it.label(tr)}</span>
            {badge > 0 && (
              <span title={it.badgeTitle?.(tr)} className="ml-auto min-w-5 rounded-full bg-amber-400 px-1.5 text-center text-[11px] leading-5 font-bold text-brand-950 tabular-nums">
                {badge}
              </span>
            )}
          </>
        )}
      </NavLink>
    )
  }

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-sidebar text-white">
      {/* dekorativ yumaloq yorug'lik */}
      <div className="pointer-events-none absolute top-[38%] -right-16 size-44 rounded-full bg-[image:radial-gradient(circle,rgb(116_215_222/0.3)_0%,transparent_70%)]" />
      <div className="pointer-events-none absolute -bottom-10 left-6 size-40 rounded-full bg-[image:radial-gradient(circle,rgb(255_255_255/0.14)_0%,transparent_70%)]" />
      <LogoWatermarks tone="white" marks={SIDEBAR_MARKS} />

      <div className="relative px-4 pt-5 pb-3">
        <img src={logoWide} alt="Vita Med" className="logo-stroke mx-auto h-14 w-auto" />
      </div>

      <nav className="relative flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {work.map(link)}
        {admin.length > 0 && (
          <>
            <div className="px-3 pt-4 pb-1 text-[11px] font-bold tracking-widest text-white/50 uppercase">{tr('Boshqaruv', 'Управление')}</div>
            {admin.map(link)}
          </>
        )}
      </nav>

      <div className="relative border-t border-white/15 p-3">
        <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1.5">
          <button
            type="button"
            title={tr('Mening profilim', 'Мой профиль')}
            onClick={onProfile}
            className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-1 text-left hover:bg-white/10"
          >
            <Avatar name={me.fullName} size={36} className="ring-2 ring-white/40" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold">{shortName(me.fullName)}</div>
              <div className="truncate text-[11.5px] text-white/70">{me.specialty ? loc(me.specialty) : roleLabel(tr, me.role)}</div>
            </div>
            <UserCog size={16} className="shrink-0 text-white/60 group-hover:text-white" />
          </button>
          <button
            type="button"
            title={tr('Chiqish', 'Выйти')}
            onClick={() => {
              logout()
              navigate('/login', { replace: true })
            }}
            className="grid size-8 cursor-pointer place-items-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

function NurseShiftChip() {
  const tr = useTr()
  const me = useMe()
  const db = useDb()
  if (me.role !== 'nurse') return null
  const shift = openShift(db, me.id)
  return shift ? (
    <span className="hidden items-center gap-2 rounded-full bg-aqua-50 px-3 py-1 text-xs font-semibold text-aqua-700 ring-1 ring-aqua-200 sm:inline-flex">
      <span className="pulse-ring size-2 rounded-full bg-aqua-500" />
      {tr(`Smena ochiq · ${fmtTime(shift.openedAt)} dan`, `Смена открыта · с ${fmtTime(shift.openedAt)}`)}
    </span>
  ) : (
    <span className="hidden items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500 sm:inline-flex">
      <span className="size-2 rounded-full bg-slate-400" />
      {tr('Smena yopiq', 'Смена закрыта')}
    </span>
  )
}

/** Ichki (detal) sahifalar va tarix bo'lmasa qaytiladigan joy. */
const DETAIL_ROUTES: { re: RegExp; parent: (role: Role) => string }[] = [
  { re: /^\/patients\/[^/]+$/, parent: () => '/patients' },
  { re: /^\/stays\/[^/]+$/, parent: (r) => (r === 'doctor' ? '/doctor/inpatients' : r === 'nurse' ? '/nurse' : r === 'head_nurse' ? '/nurse-control' : '/inpatients') },
  { re: /^\/doctor\/visit\/[^/]+$/, parent: (r) => (r === 'doctor' ? '/doctor' : '/patients') },
  { re: /^\/lab\/[^/]+$/, parent: () => '/lab' },
  { re: /^\/diagnostics\/[^/]+$/, parent: () => '/diagnostics' },
]

/** Yuqori paneldagi "Orqaga": oldingi sahifaga, ilova ichida tarix bo'lmasa — bo'limning ro'yxatiga. */
function BackButton() {
  const tr = useTr()
  const me = useMe()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const route = DETAIL_ROUTES.find((d) => d.re.test(pathname))
  if (!route) return null
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(route.parent(me.role))
  }
  return (
    <>
      <Button size="sm" variant="secondary" icon={ArrowLeft} onClick={back}>
        {tr('Orqaga', 'Назад')}
      </Button>
      <span className="hidden h-6 w-px bg-slate-200 sm:block" />
    </>
  )
}

/** Telefon/planshet: pastki doimiy panel (vrach, hamshira bir qo'l bilan ishlaydi). 5 tadan ko'p bo'lsa — 4 ta + "Menyu". */
function MobileTabBar({ onMenu }: { onMenu: () => void }) {
  const tr = useTr()
  const me = useMe()
  const db = useDb()
  useSeenResults()
  const items = navFor(me.role, db).filter((i) => i.group === 'work')
  const more = items.length > 5
  const shown = more ? items.slice(0, 4) : items
  const tab = 'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-1 pt-1.5 pb-1 text-[10.5px] font-semibold transition'
  const pill = (on: boolean) => cx('relative grid h-7 w-14 place-items-center rounded-full transition', on ? 'bg-brand-100 text-brand-700' : 'text-slate-500')
  return (
    <nav
      aria-label={tr('Asosiy menyu', 'Основное меню')}
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_rgb(3_86_146/0.35)] lg:hidden"
    >
      <div className="mx-auto flex max-w-xl">
        {shown.map((it) => {
          const badge = it.badge?.(db, me.role) ?? 0
          return (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cx(tab, isActive ? 'text-brand-700' : 'text-slate-500')}>
              {({ isActive }) => (
                <>
                  <span className={pill(isActive)}>
                    <it.icon size={19} />
                    {badge > 0 && (
                      <span className="absolute -top-1 right-1.5 min-w-4 rounded-full bg-amber-400 px-1 text-center text-[10px] leading-4 font-bold text-brand-950 tabular-nums">{badge}</span>
                    )}
                  </span>
                  <span className="max-w-full truncate">{(it.short ?? it.label)(tr)}</span>
                </>
              )}
            </NavLink>
          )
        })}
        {more && (
          <button type="button" onClick={onMenu} className={cx(tab, 'text-slate-500')}>
            <span className={pill(false)}>
              <Menu size={19} />
            </span>
            {tr('Menyu', 'Меню')}
          </button>
        )}
      </div>
    </nav>
  )
}

/** Fon: havorang yumaloq gradientlar (kontent orqasida, qotib turadi). Harakatsiz va filtrsiz — kuchsiz kompyuterda ham qotmasin. */
function BackgroundOrbs() {
  return (
    <div aria-hidden className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:left-64">
      <div className="orb orb-aqua -top-48 -right-40 size-[36rem]" />
      <div className="orb orb-ice top-[12%] left-[18%] size-56" />
      <div className="orb orb-sky top-[38%] left-[46%] size-[22rem]" />
      <div className="orb orb-ice -bottom-40 right-[8%] size-[30rem]" />
      <div className="orb orb-aqua -bottom-24 -left-28 size-[26rem]" />
      <div className="orb orb-sky top-[64%] right-[34%] size-40" />
      <LogoWatermarks marks={PAGE_MARKS} />
    </div>
  )
}

/** Telefon: yuqori paneldagi avatar — profilga tez kirish. */
function HeaderAvatar({ onClick }: { onClick: () => void }) {
  const tr = useTr()
  const me = useMe()
  return (
    <button type="button" title={tr('Mening profilim', 'Мой профиль')} onClick={onClick} className="shrink-0 cursor-pointer rounded-full ring-2 ring-white transition hover:ring-brand-200 lg:hidden">
      <Avatar name={me.fullName} size={32} />
    </button>
  )
}

export function AppLayout() {
  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState(false)
  const openProfile = () => {
    setOpen(false)
    setProfile(true)
  }
  const location = useLocation()
  const lang = useLang()
  const now = useNow(15_000)
  const tr = useTr()
  const role = useSession()?.role

  useEffect(() => setOpen(false), [location.pathname])
  // qabulxona: "Vita Med Printer" ga ruxsatni Chrome shu yerda so'rasin (birinchi chekda emas)
  useEffect(() => {
    if (role === 'reception') warmUpPrintService()
  }, [role])
  // ichki sahifalarda (bemor kartasi, qabul...) pastki panel yo'q — o'z amallar paneli bor
  const tabBar = !DETAIL_ROUTES.some((d) => d.re.test(location.pathname))

  return (
    <div className="relative isolate min-h-screen lg:pl-64">
      <BackgroundOrbs />
      {/* katta ekran: doimiy menyu */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar onProfile={openProfile} />
      </aside>
      {/* kichik ekran: chiquvchi menyu */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-brand-950/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-pop">
            <Sidebar onNavigate={() => setOpen(false)} onProfile={openProfile} />
          </aside>
          <button type="button" onClick={() => setOpen(false)} className="absolute top-4 left-[18.5rem] grid size-9 place-items-center rounded-full bg-white text-slate-600">
            <X size={18} />
          </button>
        </div>
      )}

      <header className="no-print sticky top-0 z-20 border-b border-slate-200/70 bg-white/95">
        <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-6">
          <button type="button" onClick={() => setOpen(true)} className="grid size-9 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden">
            <Menu size={20} />
          </button>
          <BackButton />
          {/* telefonda ichki sahifada ("Orqaga" bor) sana joy olmasin */}
          <div className={cx('flex min-w-0 items-center gap-2 text-[13px] text-slate-500', !tabBar && 'max-sm:hidden')}>
            <CalendarDays size={16} className="shrink-0 text-brand-500" />
            <span className="hidden truncate first-letter:uppercase sm:inline">{fmtDateLong(now.toISOString(), lang, true)}</span>
            <span className="tabular-nums sm:hidden">{fmtDate(now.toISOString()).slice(0, 5)}</span>
            <span className="font-semibold text-brand-800 tabular-nums">{fmtTime(now.toISOString())}</span>
          </div>
          <div className="flex-1" />
          <NurseShiftChip />
          <LanguageSwitcher />
          <HeaderAvatar onClick={openProfile} />
        </div>
        <div className="h-0.5 bg-brand-gradient opacity-70" />
      </header>

      <main className={cx('px-3 py-4 sm:px-6 sm:py-6', tabBar && 'pb-24 lg:pb-6')} aria-label={tr('Asosiy qism', 'Основная часть')}>
        <Outlet />
      </main>
      {tabBar && <MobileTabBar onMenu={() => setOpen(true)} />}
      {/* qabulxona: yangi natija tayyor bo'lsa — xabarnoma */}
      {role === 'reception' && <ResultsNotifier />}
      {profile && <ProfileModal onClose={() => setProfile(false)} />}
    </div>
  )
}
