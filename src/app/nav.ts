import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BedDouble,
  Building2,
  ChartColumn,
  ClipboardCheck,
  ClipboardPlus,
  FlaskConical,
  HandCoins,
  HandHeart,
  LayoutDashboard,
  ReceiptText,
  Settings,
  Stethoscope,
  Syringe,
  TestTubes,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react'
import type { Tr } from '@/i18n'
import { queueCategories } from '@/domain/categories'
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
}

/** "Xizmatlar navbati" (admin qo'shgan toifalar) sahifasiga kira oladigan rollar. */
export const PROCEDURE_ROLES: Role[] = ['nurse', 'doctor', 'physio', 'lab', 'diagnostics', 'admin']

/** Yon menyu. Admin (rahbar) hamma ish bo'limlarini ko'radi. */
export const NAV: NavItem[] = [
  { to: '/dashboard', label: (tr) => tr('Boshqaruv paneli', 'Панель управления'), short: (tr) => tr('Panel', 'Панель'), icon: LayoutDashboard, roles: ['admin'], group: 'work' },
  { to: '/reception', label: (tr) => tr('Qabulxona', 'Регистратура'), short: (tr) => tr('Qabulxona', 'Регистр.'), icon: ClipboardPlus, roles: ['reception', 'admin'], group: 'work' },
  { to: '/cashier', label: (tr) => tr('Kassa', 'Касса'), short: (tr) => tr('Kassa', 'Касса'), icon: Wallet, roles: ['reception', 'admin'], group: 'work' },
  { to: '/doctor', label: (tr) => tr('Mening navbatim', 'Моя очередь'), short: (tr) => tr('Navbat', 'Очередь'), icon: Stethoscope, roles: ['doctor'], group: 'work', end: true },
  { to: '/doctor/inpatients', label: (tr) => tr('Statsionar bemorlarim', 'Мои стационарные'), short: (tr) => tr('Statsionar', 'Стационар'), icon: BedDouble, roles: ['doctor'], group: 'work' },
  { to: '/nurse', label: (tr) => tr('Smena va vazifalar', 'Смена и задачи'), short: (tr) => tr('Vazifalar', 'Задачи'), icon: Syringe, roles: ['nurse'], group: 'work' },
  { to: '/patients', label: (tr) => tr('Bemorlar', 'Пациенты'), short: (tr) => tr('Bemorlar', 'Пациенты'), icon: Users, roles: ['reception', 'admin', 'doctor'], group: 'work' },
  { to: '/inpatients', label: (tr) => tr('Statsionar', 'Стационар'), short: (tr) => tr('Statsionar', 'Стационар'), icon: BedDouble, roles: ['reception', 'admin'], group: 'work' },
  { to: '/wards', label: (tr) => tr('Palatalar xaritasi', 'Карта палат'), short: (tr) => tr('Palatalar', 'Палаты'), icon: Building2, roles: ['admin', 'reception', 'doctor', 'nurse'], group: 'work' },
  { to: '/lab', label: (tr) => tr('Laboratoriya', 'Лаборатория'), short: (tr) => tr('Laboratoriya', 'Лаборатория'), icon: FlaskConical, roles: ['lab', 'admin'], group: 'work' },
  { to: '/diagnostics', label: (tr) => tr('UZI / EKG', 'УЗИ / ЭКГ', 'УЗИ / ЭКГ'), short: (tr) => tr('UZI / EKG', 'УЗИ / ЭКГ', 'УЗИ / ЭКГ'), icon: Activity, roles: ['diagnostics', 'admin'], group: 'work' },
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
  { to: '/my-earnings', label: (tr) => tr('Mening ulushim', 'Моя доля'), short: (tr) => tr('Ulushim', 'Моя доля'), icon: HandCoins, roles: ['doctor', 'diagnostics'], group: 'work' },
  { to: '/admin/payroll', label: (tr) => tr('Vrachlar ulushi', 'Доли врачей'), icon: HandCoins, roles: ['admin'], group: 'admin' },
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
