import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BedDouble,
  Building2,
  Cable,
  CalendarClock,
  ChartColumn,
  ClipboardCheck,
  ClipboardPlus,
  FlaskConical,
  HandCoins,
  HandHeart,
  LayoutDashboard,
  Package,
  PiggyBank,
  ReceiptText,
  Settings,
  ShieldCheck,
  Stethoscope,
  Syringe,
  TestTubes,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react'
import type { Tr } from '@/i18n'
import { queueCategories } from '@/domain/categories'
import { todayISO } from '@/domain/dates'
import { getSeenResults } from '@/data/seenResults'
import { followUpAlertCount } from '@/domain/followUps'
import { unseenResultCount } from '@/domain/readyResults'
import { nurseAlertCount } from '@/domain/nurseControl'
import { lowStockCount } from '@/domain/stock'
import type { Db, Role } from '@/domain/types'

export interface NavItem {
  to: string
  label: (tr: Tr) => string
  /** telefon pastki panelidagi qisqa nom */
  short?: (tr: Tr) => string
  icon: LucideIcon
  roles: Role[]
  group: 'work' | 'admin'
  end?: boolean
  /** qo'shimcha shart (bazaga qarab): masalan, rolga xizmat toifasi biriktirilgan bo'lsa */
  when?: (db: Db, role: Role) => boolean
  /** menyudagi eslatma soni (0 — ko'rinmaydi) */
  badge?: (db: Db, role: Role) => number
  /** belgining izohi (sichqoncha ustida) */
  badgeTitle?: (tr: Tr) => string
}

/** "Xizmatlar navbati" (admin qo'shgan toifalar) sahifasiga kira oladigan rollar. */
export const PROCEDURE_ROLES: Role[] = ['nurse', 'doctor', 'physio', 'lab', 'diagnostics', 'admin']

/** Yon menyu. Admin (rahbar) hamma ish bo'limlarini ko'radi. */
export const NAV: NavItem[] = [
  { to: '/dashboard', label: (tr) => tr('Boshqaruv paneli', 'Панель управления'), short: (tr) => tr('Panel', 'Панель'), icon: LayoutDashboard, roles: ['admin'], group: 'work' },
  {
    to: '/reception',
    label: (tr) => tr('Qabulxona', 'Регистратура'),
    short: (tr) => tr('Qabulxona', 'Регистр.'),
    icon: ClipboardPlus,
    roles: ['reception', 'admin'],
    group: 'work',
    // qabulxonachiga: bugun tayyor bo'lib hali ochilmagan natijalar (shu kompyuterda)
    badge: (db, role) => (role === 'reception' ? unseenResultCount(db, todayISO(), getSeenResults()) : 0),
    badgeTitle: (tr) => tr('Yangi tayyor natijalar', 'Новые готовые результаты'),
  },
  { to: '/cashier', label: (tr) => tr('Kassa', 'Касса'), short: (tr) => tr('Kassa', 'Касса'), icon: Wallet, roles: ['reception', 'admin'], group: 'work' },
  { to: '/doctor', label: (tr) => tr('Mening navbatim', 'Моя очередь'), short: (tr) => tr('Navbat', 'Очередь'), icon: Stethoscope, roles: ['doctor'], group: 'work', end: true },
  { to: '/doctor/inpatients', label: (tr) => tr('Statsionar bemorlarim', 'Мои стационарные'), short: (tr) => tr('Statsionar', 'Стационар'), icon: BedDouble, roles: ['doctor'], group: 'work' },
  { to: '/nurse', label: (tr) => tr('Smena va vazifalar', 'Смена и задачи'), short: (tr) => tr('Vazifalar', 'Задачи'), icon: Syringe, roles: ['nurse'], group: 'work' },
  {
    to: '/nurse-control',
    label: (tr) => tr('Hamshiralar nazorati', 'Контроль медсестёр'),
    short: (tr) => tr('Nazorat', 'Контроль'),
    icon: ShieldCheck,
    roles: ['head_nurse', 'admin'],
    group: 'work',
    badge: (db) => nurseAlertCount(db),
    badgeTitle: (tr) => tr("Kechikkan vazifalar va yopilmay qolgan smenalar", 'Просроченные задачи и незакрытые смены'),
  },
  { to: '/patients', label: (tr) => tr('Bemorlar', 'Пациенты'), short: (tr) => tr('Bemorlar', 'Пациенты'), icon: Users, roles: ['reception', 'admin', 'doctor'], group: 'work' },
  {
    to: '/follow-ups',
    label: (tr) => tr("Qayta ko'riklar", 'Повторные приёмы'),
    short: (tr) => tr("Qayta ko'rik", 'Повторные'),
    icon: CalendarClock,
    roles: ['reception', 'admin'],
    group: 'work',
    badge: (db) => followUpAlertCount(db, todayISO()),
    badgeTitle: (tr) => tr("Eslatish kerak: ertaga keladiganlar va bugun hali kelmaganlar", 'Напомнить: завтрашние и ещё не пришедшие сегодня'),
  },
  { to: '/inpatients', label: (tr) => tr('Statsionar', 'Стационар'), short: (tr) => tr('Statsionar', 'Стационар'), icon: BedDouble, roles: ['reception', 'admin'], group: 'work' },
  { to: '/wards', label: (tr) => tr('Palatalar xaritasi', 'Карта палат'), short: (tr) => tr('Palatalar', 'Палаты'), icon: Building2, roles: ['admin', 'reception', 'doctor', 'nurse', 'head_nurse'], group: 'work' },
  { to: '/lab', label: (tr) => tr('Laboratoriya', 'Лаборатория'), short: (tr) => tr('Laboratoriya', 'Лаборатория'), icon: FlaskConical, roles: ['lab', 'admin'], group: 'work' },
  { to: '/diagnostics', label: (tr) => tr('UZI / EKG', 'УЗИ / ЭКГ', 'УЗИ / ЭКГ'), short: (tr) => tr('UZI / EKG', 'УЗИ / ЭКГ', 'УЗИ / ЭКГ'), icon: Activity, roles: ['diagnostics', 'admin'], group: 'work' },
  // «Apparatlar» (EKG / UZI ulash) — alohida bo'lim, olib tashlash oson
  { to: '/devices', label: (tr) => tr('Apparatlar', 'Аппараты'), short: (tr) => tr('Apparatlar', 'Аппараты'), icon: Cable, roles: ['diagnostics', 'admin'], group: 'work' },
  { to: '/physio', label: (tr) => tr('Fizioterapiya', 'Физиотерапия'), short: (tr) => tr('Fizio', 'Физио'), icon: HandHeart, roles: ['physio', 'admin'], group: 'work' },
  {
    to: '/procedures',
    label: (tr) => tr('Xizmatlar navbati', 'Очередь услуг'),
    short: (tr) => tr('Xizmatlar', 'Услуги'),
    icon: ClipboardCheck,
    roles: PROCEDURE_ROLES,
    group: 'work',
    when: (db, role) => queueCategories(db, role).length > 0,
  },
  { to: '/my-earnings', label: (tr) => tr('Mening ulushim', 'Моя доля'), short: (tr) => tr('Ulushim', 'Моя доля'), icon: HandCoins, roles: ['doctor', 'diagnostics', 'lab'], group: 'work' },
  {
    to: '/stock',
    label: (tr) => tr('Sklad', 'Склад'),
    short: (tr) => tr('Sklad', 'Склад'),
    icon: Package,
    roles: ['head_nurse', 'lab', 'admin'],
    group: 'work',
    // kam qolgan materiallar — kirim kiritadiganlarga (laborant faqat qoldiqni ko'radi)
    badge: (db, role) => (role === 'lab' ? 0 : lowStockCount(db)),
    badgeTitle: (tr) => tr('Kam qolgan yoki tugagan materiallar', 'Заканчивающиеся или закончившиеся материалы'),
  },
  { to: '/admin/payroll', label: (tr) => tr('Vrachlar ulushi', 'Доли врачей'), icon: HandCoins, roles: ['admin'], group: 'admin' },
  { to: '/admin/expenses', label: (tr) => tr('Xarajatlar', 'Расходы'), icon: PiggyBank, roles: ['admin'], group: 'admin' },
  { to: '/admin/services', label: (tr) => tr('Preyskurant', 'Прейскурант'), icon: ReceiptText, roles: ['admin'], group: 'admin' },
  { to: '/admin/staff', label: (tr) => tr('Xodimlar', 'Сотрудники'), icon: UserCog, roles: ['admin'], group: 'admin' },
  { to: '/admin/wards', label: (tr) => tr('Qavat va palatalar', 'Этажи и палаты'), icon: Building2, roles: ['admin'], group: 'admin' },
  { to: '/admin/lab-tests', label: (tr) => tr('Tahlillar katalogi', 'Каталог анализов'), icon: TestTubes, roles: ['admin'], group: 'admin' },
  { to: '/admin/reports', label: (tr) => tr('Hisobotlar', 'Отчёты'), icon: ChartColumn, roles: ['admin'], group: 'admin' },
  { to: '/admin/settings', label: (tr) => tr('Sozlamalar', 'Настройки'), icon: Settings, roles: ['admin'], group: 'admin' },
]

export function navFor(role: Role, db: Db): NavItem[] {
  return NAV.filter((n) => n.roles.includes(role) && (!n.when || n.when(db, role)))
}
