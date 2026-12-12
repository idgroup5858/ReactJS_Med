import { Navigate, Outlet, useLocation } from 'react-router'
import { loginRedirectState, useHasSession, useSession } from '@/app/session'
import type { Role } from '@/domain/types'
import { DataGate } from './DataGate'

/** /login ga — qaytish manzili bilan (xodim o'zi chiqqan bo'lsa — manzilsiz). */
function ToLogin() {
  const location = useLocation()
  return <Navigate to="/login" replace state={loginRedirectState(location.pathname + location.search)} />
}

/**
 * Ilova ildizi: kirmagan bo'lsa — /login (qaytish manzili bilan), aks holda baza yuklanadi (DataGate, socket bilan).
 * `live={false}` — chop etish sahifalari (yangi tab yoki ko'rinmas iframe'da ochiladi).
 */
export function RequireSession({ live = true }: { live?: boolean }) {
  const hasSession = useHasSession()
  if (!hasSession) return <ToLogin />
  return (
    <DataGate live={live}>
      <SessionCheck />
    </DataGate>
  )
}

/** Baza yuklangach: xodim nofaol qilingan bo'lsa — /login. */
function SessionCheck() {
  const me = useSession()
  if (!me) return <ToLogin />
  return <Outlet />
}

/** Roli mos kelmasa — o'z bosh sahifasiga (RequireSession ichida). */
export function RequireRole({ roles }: { roles?: Role[] }) {
  const me = useSession()
  if (!me) return <ToLogin />
  if (roles && !roles.includes(me.role)) return <Navigate to="/" replace />
  return <Outlet />
}
