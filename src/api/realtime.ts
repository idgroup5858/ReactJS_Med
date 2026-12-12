import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import type { Patch } from '@/domain/api'
import { SERVER_URL } from './http'

/**
 * Jonli yangilanish (Socket.IO): server har bir o'zgarishdan keyin `patch` yuboradi (buyruqlar — REST).
 * Ulanganda (va qayta ulanganda) server joriy `rev` ni aytadi (`ready`) — brauzerdagisi orqada qolgan bo'lsa
 * (uzilish paytida patch'lar o'tib ketgan), snapshot qaytadan olinadi.
 */
interface Handlers {
  onPatch: (patch: Patch) => void
  onReady: (rev: number) => void
  /**
   * Server ulanishni rad etdi (token eskirgan / bekor qilingan, xodim nofaol qilingan). [token] — shu socket ochilgan
   * token. `true` qaytsa — token hali yaroqli (vaqtinchalik holat): socket birozdan keyin qayta ulanadi.
   */
  onAuthError: (token: string) => boolean | Promise<boolean>
}

/** rad etilgandan keyin (token yaroqli chiqsa) qayta ulanishgacha */
const RETRY_MS = 3000

export function useRealtime(token: string | null, handlers: Handlers): { connected: boolean } {
  const [connected, setConnected] = useState(false)
  const handlersRef = useRef(handlers)
  useLayoutEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    if (!token) return
    let closed = false
    let retry: number | undefined
    const socket = io(SERVER_URL || window.location.origin, { auth: { token }, transports: ['websocket'] })
    socket.on('ready', (payload: { rev?: number }) => {
      setConnected(true)
      handlersRef.current.onReady(Number(payload?.rev ?? 0))
    })
    socket.on('patch', (patch: Patch) => handlersRef.current.onPatch(patch))
    socket.on('disconnect', () => setConnected(false))
    socket.on('auth_error', () => {
      // server o'zi uzganda socket.io qayta ulanmaydi — kerak bo'lsa (token yaroqli chiqsa) qo'lda ulanadi
      socket.disconnect()
      setConnected(false)
      void Promise.resolve(handlersRef.current.onAuthError(token)).then(
        (again) => {
          if (again && !closed) {
            window.clearTimeout(retry)
            retry = window.setTimeout(() => {
              if (!closed) socket.connect()
            }, RETRY_MS)
          }
        },
        () => {},
      )
    })
    return () => {
      closed = true
      window.clearTimeout(retry)
      socket.disconnect()
      setConnected(false)
    }
  }, [token])

  return { connected }
}
