import { Loader2, RotateCcw, WifiOff } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { errorText } from '@/api/errors'
import { useRealtime } from '@/api/realtime'
import { logout, recheckSession, useSessionToken } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/misc'
import { applyPatch, noteServerRev, openDb, refreshDb, useDbState } from '@/data/db'
import { useTr } from '@/i18n'
import logoWide from '@/assets/logo-wide.png'

/** jonli ulanish shuncha uzilib tursa — ogohlantirish */
const OFFLINE_NOTICE_MS = 5000
/** uzilish davomida (masalan, proxy websocket'ni o'tkazmaydi) boshqalarning o'zgarishlari shu oraliqda olinadi */
const OFFLINE_POLL_MS = 30_000

/**
 * Kirgandan keyin: baza (snapshot) yuklanguncha — kutish ekrani, xato bo'lsa — qayta urinish tugmasi. Yuklangach
 * socket ulanadi (`live`): boshqa ekrandagi o'zgarishlar patch bo'lib keladi. Chop etish sahifalarida `live={false}`
 * (bir martalik ko'rinish, ortiqcha ulanish kerak emas).
 */
export function DataGate({ children, live = true }: { children: ReactNode; live?: boolean }) {
  const tr = useTr()
  const state = useDbState()
  const token = useSessionToken()
  const hasSession = token !== null

  useEffect(() => {
    if (hasSession) void openDb()
  }, [hasSession])

  // parol almashgach token yangilanadi — socket yangi token bilan qayta ochiladi
  const { connected } = useRealtime(live ? token : null, {
    onPatch: applyPatch,
    onReady: noteServerRev,
    onAuthError: recheckSession,
  })
  const offline = useOffline(live && hasSession && state.status === 'ready' && !connected)

  if (state.status === 'ready') {
    return (
      <>
        {children}
        {offline && (
          <div
            role="status"
            className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 shadow-lg ring-1 ring-amber-200 print:hidden"
          >
            <WifiOff size={16} className="shrink-0" />
            {tr('Jonli yangilanish uzildi — qayta ulanmoqda…', 'Нет связи с сервером — переподключение…')}
          </div>
        )}
      </>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="grid min-h-screen place-items-center bg-page p-4">
        <div className="card w-full max-w-md">
          <EmptyState
            icon={WifiOff}
            title={tr("Ma'lumotlarni yuklab bo'lmadi", 'Не удалось загрузить данные')}
            text={errorText(state.error)}
            action={
              <div className="flex justify-center gap-2">
                <Button variant="primary" icon={RotateCcw} onClick={() => void refreshDb()}>
                  {tr('Qayta urinish', 'Повторить')}
                </Button>
                <Button variant="ghost" onClick={logout}>
                  {tr('Chiqish', 'Выйти')}
                </Button>
              </div>
            }
          />
        </div>
      </div>
    )
  }
  return (
    <div className="grid min-h-screen place-items-center bg-page p-4">
      <div className="flex flex-col items-center gap-4 text-slate-500">
        <img src={logoWide} alt="Vita Med" className="h-10 w-auto opacity-90" />
        <div className="flex items-center gap-2 text-sm">
          <Loader2 size={16} className="animate-spin text-brand-500" />
          {tr("Ma'lumotlar yuklanmoqda…", 'Загрузка данных…')}
        </div>
      </div>
    </div>
  )
}

/**
 * Jonli ulanish uzilgan ([down]): biroz kutib ogohlantirish ko'rsatiladi (qisqa uzilishlarda miltillamasin), shu
 * davomida snapshot vaqti-vaqti bilan qayta olinadi. Qayta ulanganda server `ready` da rev'ni aytadi — yetishmagani
 * baribir yuklanadi.
 */
function useOffline(down: boolean): boolean {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!down) return
    const notice = window.setTimeout(() => setShown(true), OFFLINE_NOTICE_MS)
    const poll = window.setInterval(() => void refreshDb(), OFFLINE_POLL_MS)
    return () => {
      window.clearTimeout(notice)
      window.clearInterval(poll)
      setShown(false)
    }
  }, [down])
  return down && shown
}
