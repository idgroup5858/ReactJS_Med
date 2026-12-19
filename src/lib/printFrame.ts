/**
 * Chekni alohida sahifa ochmasdan chop etish: chek sahifasi ko'rinmas iframe'da yuklanadi va o'zi `print()` qiladi
 * (ThermalPage, `?auto=1`). Kassa sahifasi joyida qoladi.
 *
 * "Vita Med Printer" desktop dasturida — iframe'siz: dastur chekni o'zi ko'rinmas oynada ochib, chek printeriga
 * dialogsiz chop etadi (`lib/desktop.ts`).
 * Brauzer `--kiosk-printing` bilan ishga tushirilgan bo'lsa — dialogsiz, to'g'ridan-to'g'ri standart printerga (Xprinter).
 * Aks holda — joriy sahifa ustida chop etish oynasi chiqadi.
 */

let frame: HTMLIFrameElement | null = null

function drop(f: HTMLIFrameElement) {
  f.remove()
  if (frame === f) frame = null
}

window.addEventListener('message', (e) => {
  if (e.origin !== window.location.origin || e.data !== 'thermal:printed') return
  const f = frame
  // spool tugashiga vaqt beramiz, keyin olib tashlaymiz
  if (f && e.source === f.contentWindow) window.setTimeout(() => drop(f), 3000)
})

export function printInFrame(path: string): void {
  if (window.medPrinter) {
    void window.medPrinter.print(path, 'receipt').catch(() => undefined)
    return
  }
  if (frame) drop(frame)
  const f = document.createElement('iframe')
  f.setAttribute('aria-hidden', 'true')
  f.tabIndex = -1
  f.title = 'print'
  // ekrandan tashqarida, lekin o'lchami bor (display:none bo'lsa ba'zi brauzerlar chop etmaydi)
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:420px;height:800px;border:0;'
  f.src = `${path}${path.includes('?') ? '&' : '?'}auto=1`
  document.body.appendChild(f)
  frame = f
}
