import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate, type RouteObject, useRouteError } from 'react-router'
import { AppLayout } from '@/components/layout/AppLayout'
import { RequireRole, RequireSession } from '@/components/layout/RequireRole'
import type { Role } from '@/domain/types'
import LoginPage from '@/pages/login/LoginPage'
import { PROCEDURE_ROLES } from './nav'
import { homePath, useMe } from './session'

/**
 * Yo'llar:
 *   /login                      kirish
 *   /dashboard                  rahbar paneli (admin)
 *   /reception, /cashier        qabulxona va kassa (reception, admin)
 *   /patients, /patients/:id    bemorlar va kasallik tarixi (reception, admin, doctor)
 *   /inpatients                 statsionar ro'yxati, chiqish hisob-kitobi (reception, admin)
 *   /stays/:id                  statsionar bemor kartasi (doctor, admin, reception, nurse)
 *   /wards                      palatalar xaritasi
 *   /doctor, /doctor/visit/:id, /doctor/inpatients   vrach
 *   /nurse                      hamshira smenasi va vazifalari
 *   /lab, /lab/:id              laboratoriya
 *   /diagnostics, /diagnostics/:id   UZI / EKG
 *   /devices                    apparatlar (EKG / UZI ni serverga ulash va tekshirish)
 *   /physio                     fizioterapiya va massaj
 *   /procedures                 xizmatlar navbati — admin qo'shgan toifalar (masalan, hamshira xizmatlari)
 *   /my-earnings                o'z ulushi (doctor, diagnostics, lab)
 *   /admin/*                    preyskurant, xodimlar, palatalar, tahlillar, hisobotlar, vrachlar ulushi/oylik, sozlamalar
 *   /print/*                    chop etiladigan hujjatlar (A4)
 *   /r/:id                      natijani QR orqali tekshirish (ochiq sahifa)
 */

const page = (load: () => Promise<{ default: ComponentType }>): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: (await load()).default }),
})

function guarded(roles: Role[], children: RouteObject[]): RouteObject {
  return { element: <RequireRole roles={roles} />, children }
}

function HomeRedirect() {
  const me = useMe()
  return <Navigate to={homePath(me.role)} replace />
}

function RouteError() {
  const error = useRouteError() as Error | undefined
  return (
    <div className="grid min-h-[60vh] place-items-center p-6">
      <div className="card max-w-lg p-6 text-center">
        <div className="text-lg font-semibold text-brand-950">Xatolik / Ошибка</div>
        <pre className="mt-3 overflow-auto rounded-lg bg-slate-50 p-3 text-left text-xs whitespace-pre-wrap text-rose-700">{error?.message ?? String(error)}</pre>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 cursor-pointer rounded-xl bg-leaf-500 px-4 py-2 text-sm font-semibold text-white hover:bg-leaf-600">
          Qayta yuklash / Перезагрузить
        </button>
      </div>
    </div>
  )
}

const STAFF_ALL: Role[] = ['admin', 'reception', 'doctor', 'nurse', 'head_nurse', 'lab', 'diagnostics', 'physio']

export const router = createBrowserRouter([
  { path: '/login', Component: LoginPage, ErrorBoundary: RouteError },
  // ochiq natija sahifasi (blankadagi QR) — tokensiz, o'z so'rovi bilan
  { path: '/r/:id', ...page(() => import('@/pages/public/ResultPage')), ErrorBoundary: RouteError },
  // chop etish — menyusiz, kirgan xodim uchun (yangi tab yoki ko'rinmas iframe; socket kerak emas)
  {
    element: <RequireSession live={false} />,
    ErrorBoundary: RouteError,
    children: [
      { path: '/print/receipt/:id', ...page(() => import('@/pages/print/ReceiptPrint')) },
      { path: '/print/stay-bill/:id', ...page(() => import('@/pages/print/StayBillPrint')) },
      { path: '/print/recipe/:id', ...page(() => import('@/pages/print/RecipePrint')) },
      { path: '/print/visit/:id', ...page(() => import('@/pages/print/VisitPrint')) },
      { path: '/print/stay-card/:id', ...page(() => import('@/pages/print/StayCardPrint')) },
      { path: '/print/history/:id', ...page(() => import('@/pages/print/HistoryPrint')) },
      { path: '/print/lab/:id', ...page(() => import('@/pages/print/LabPrint')) },
      { path: '/print/protocol/:id', ...page(() => import('@/pages/print/ProtocolPrint')) },
    ],
  },
  {
    path: '/',
    element: <RequireSession />,
    ErrorBoundary: RouteError,
    children: [
      {
        element: <AppLayout />,
        ErrorBoundary: RouteError,
        children: [
          { index: true, Component: HomeRedirect },
          guarded(['admin'], [{ path: 'dashboard', ...page(() => import('@/pages/admin/DashboardPage')) }]),
          guarded(
            ['reception', 'admin'],
            [
              { path: 'reception', ...page(() => import('@/pages/reception/ReceptionPage')) },
              { path: 'cashier', ...page(() => import('@/pages/reception/CashierPage')) },
              { path: 'inpatients', ...page(() => import('@/pages/reception/InpatientsPage')) },
              { path: 'follow-ups', ...page(() => import('@/pages/reception/FollowUpsPage')) },
            ],
          ),
          guarded(
            ['reception', 'admin', 'doctor'],
            [
              { path: 'patients', ...page(() => import('@/pages/patients/PatientsPage')) },
              { path: 'patients/:id', ...page(() => import('@/pages/patients/PatientCardPage')) },
            ],
          ),
          guarded(['doctor', 'admin', 'reception', 'nurse', 'head_nurse'], [{ path: 'stays/:id', ...page(() => import('@/pages/stays/StayPage')) }]),
          guarded(['admin', 'reception', 'doctor', 'nurse', 'head_nurse'], [{ path: 'wards', ...page(() => import('@/pages/wards/WardMapPage')) }]),
          guarded(
            ['doctor'],
            [
              { path: 'doctor', ...page(() => import('@/pages/doctor/DoctorQueuePage')) },
              { path: 'doctor/inpatients', ...page(() => import('@/pages/doctor/MyInpatientsPage')) },
            ],
          ),
          guarded(['doctor', 'admin'], [{ path: 'doctor/visit/:id', ...page(() => import('@/pages/doctor/VisitPage')) }]),
          guarded(['nurse'], [{ path: 'nurse', ...page(() => import('@/pages/nurse/NurseTasksPage')) }]),
          guarded(['head_nurse', 'lab', 'admin'], [{ path: 'stock', ...page(() => import('@/pages/stock/StockPage')) }]),
          guarded(['head_nurse', 'admin'], [{ path: 'nurse-control', ...page(() => import('@/pages/nurse-control/NurseControlPage')) }]),
          guarded(
            ['lab', 'admin'],
            [
              { path: 'lab', ...page(() => import('@/pages/lab/LabPage')) },
              { path: 'lab/:id', ...page(() => import('@/pages/lab/LabResultPage')) },
            ],
          ),
          guarded(
            ['diagnostics', 'admin'],
            [
              { path: 'diagnostics', ...page(() => import('@/pages/diagnostics/DiagnosticsPage')) },
              { path: 'diagnostics/:id', ...page(() => import('@/pages/diagnostics/ProtocolPage')) },
            ],
          ),
          guarded(['diagnostics', 'admin'], [{ path: 'devices', ...page(() => import('@/pages/devices/DevicesPage')) }]),
          guarded(['physio', 'admin'], [{ path: 'physio', ...page(() => import('@/pages/physio/PhysioPage')) }]),
          guarded(PROCEDURE_ROLES, [{ path: 'procedures', ...page(() => import('@/pages/procedures/ProceduresPage')) }]),
          guarded(['doctor', 'diagnostics', 'lab'], [{ path: 'my-earnings', ...page(() => import('@/pages/payroll/MyEarningsPage')) }]),
          guarded(
            ['admin'],
            [
              { path: 'admin/services', ...page(() => import('@/pages/admin/ServicesPage')) },
              { path: 'admin/staff', ...page(() => import('@/pages/admin/StaffPage')) },
              { path: 'admin/wards', ...page(() => import('@/pages/admin/WardsAdminPage')) },
              { path: 'admin/lab-tests', ...page(() => import('@/pages/admin/LabCatalogPage')) },
              { path: 'admin/reports', ...page(() => import('@/pages/admin/ReportsPage')) },
              { path: 'admin/payroll', ...page(() => import('@/pages/admin/PayrollPage')) },
              { path: 'admin/expenses', ...page(() => import('@/pages/admin/ExpensesPage')) },
              { path: 'admin/settings', ...page(() => import('@/pages/admin/SettingsPage')) },
            ],
          ),
          guarded(STAFF_ALL, [{ path: '*', element: <Navigate to="/" replace /> }]),
        ],
      },
    ],
  },
])
