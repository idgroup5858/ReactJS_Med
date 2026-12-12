import { useCallback, useRef, useState } from 'react'
import { errorText } from '@/api/errors'
import { trNow } from '@/i18n'
import { alertError } from './swal'

/**
 * Serverga amal yuborish (UI tomoni): xato bo'lsa — xodimga oyna (serverning o'z matni, joriy tilda).
 *
 *   const [busy, run] = useBusy()
 *   <Button loading={busy} onClick={() => run(async () => { await pay(...); toast(...); onClose() })}>
 *
 * Muvaffaqiyat yo'li to'liq callback ichida — xato bo'lsa keyingi qatorlar bajarilmaydi (oyna yopilmaydi va h.k.).
 */

export function showError(error: unknown, title?: string): void {
  console.warn(error)
  alertError(title ?? trNow('Amal bajarilmadi', 'Действие не выполнено'), errorText(error))
}

/** Hook'siz variant (busy holati kerak bo'lmagan joyda). `true` — muvaffaqiyatli. */
export async function runAction(fn: () => unknown, title?: string): Promise<boolean> {
  try {
    await fn()
    return true
  } catch (error) {
    showError(error, title)
    return false
  }
}

/** `[busy, run]`: so'rov davomida `busy` (tugmada `loading`), ikki marta bosish e'tiborsiz. */
export function useBusy(): [boolean, (fn: () => unknown, title?: string) => Promise<boolean>] {
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const run = useCallback(async (fn: () => unknown, title?: string) => {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      return await runAction(fn, title)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }, [])
  return [busy, run]
}
