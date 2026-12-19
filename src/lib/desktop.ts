/**
 * "Vita Med Printer" desktop dasturi (C:\BACKEND APPS\ElectronJS_MEDPRINTER) ichida ochilganda — `window.medPrinter`:
 * chop etish dialogsiz va hujjat turiga qarab o'z printeriga (chek → chek printeri, A4 → A4 printeri). Xato oynasini
 * dastur o'zi ko'rsatadi. Oddiy brauzerda ko'prik yo'q — `window.print()` (dialog yoki `--kiosk-printing`).
 */
export type PrintKind = 'receipt' | 'a4'

interface PrintResult {
  ok: boolean
  error?: string
}

interface MedPrinterBridge {
  version: number
  /** sahifani ko'rinmas oynada `?auto=1` bilan ochib chop etadi */
  print(path: string, kind: PrintKind): Promise<PrintResult>
  /** joriy sahifani chop etadi */
  printThis(kind: PrintKind): Promise<PrintResult>
  openSettings(): void
}

declare global {
  interface Window {
    medPrinter?: MedPrinterBridge
  }
}

/** Joriy sahifani chop etadi. `true` — chop etildi (brauzerda: chop etish oynasi yopildi). */
export function printPage(kind: PrintKind): Promise<boolean> {
  const bridge = window.medPrinter
  if (bridge) return bridge.printThis(kind).then((r) => r.ok, () => false)
  return new Promise((resolve) => {
    window.addEventListener('afterprint', () => resolve(true), { once: true })
    window.print()
  })
}
