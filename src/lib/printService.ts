import { sessionRole } from '@/app/session'

/**
 * "Vita Med Printer" (C:\BACKEND APPS\ElectronJS_MEDPRINTER) — qabulxona kompyuterida fonda ishlaydigan chop etish
 * xizmati (NYFF'dagi "NYFF Offline" kabi). Chop etish sahifasi tayyor HTML qilib `127.0.0.1:3111` ga yuboriladi,
 * xizmat uni turiga qarab o'z printeriga oynasiz chiqaradi: chek → chek printeri, A4 → A4 printeri.
 * Faqat qabulxona xodimi (`reception`) uchun — boshqa kompyuterlarda Chrome ruxsat so'ramasin. Xizmat javob bermasa,
 * printer tanlanmagan yoki chiqmasa — brauzer orqali (`window.print()`: dialog yoki `--kiosk-printing`).
 */
export type PrintKind = 'receipt' | 'a4'

const PRINT_SERVICE = 'http://127.0.0.1:3111'
/** Chrome birinchi marta ruxsat so'raydi — xodim javob berguncha kutiladi, keyin brauzer orqali. */
const PRINT_TIMEOUT_MS = 15_000

const serviceEnabled = () => sessionRole() === 'reception'

/** Qabulxona ochilganda (`AppLayout`): Chrome lokal tarmoq ruxsatini birinchi chekda emas, shu yerda so'rasin. */
export function warmUpPrintService(): void {
  if (serviceEnabled()) fetch(`${PRINT_SERVICE}/status`, { signal: AbortSignal.timeout(PRINT_TIMEOUT_MS) }).catch(() => {})
}

/**
 * Joriy sahifa — chop etishga tayyor HTML: skriptlar va chop etilmaydigan qismlar (`.no-print`) olib tashlanadi.
 * Nisbiy manzillar (uslublar, shriftlar, logo) xizmatda shu saytdan yuklanadi; chek uzunligi — `<style data-thermal>`.
 */
function snapshot(): string {
  const root = document.documentElement.cloneNode(true) as HTMLElement
  root.querySelectorAll('script, noscript, link[rel="modulepreload"], .no-print').forEach((el) => el.remove())
  return `<!doctype html>\n${root.outerHTML}`
}

/** `true` — xizmat chop etdi. */
async function sendToService(kind: PrintKind): Promise<boolean> {
  try {
    // matn ko'rinishida — oddiy so'rov (CORS preflight'siz); xizmat Origin'ni o'zi tekshiradi
    const response = await fetch(`${PRINT_SERVICE}/print`, {
      method: 'POST',
      body: JSON.stringify({ jobs: [{ to: kind, html: snapshot() }] }),
      signal: AbortSignal.timeout(PRINT_TIMEOUT_MS),
    })
    if (!response.ok) return false
    const body = (await response.json()) as { results?: Partial<Record<PrintKind, string>> }
    return body.results?.[kind] === 'ok'
  } catch {
    return false
  }
}

function browserPrint(): Promise<boolean> {
  return new Promise((resolve) => {
    window.addEventListener('afterprint', () => resolve(true), { once: true })
    window.print()
  })
}

/** Joriy sahifani chop etadi. `true` — chop etildi (brauzerda: chop etish oynasi yopildi). */
export async function printPage(kind: PrintKind): Promise<boolean> {
  if (serviceEnabled() && (await sendToService(kind))) return true
  return browserPrint()
}
