import { ArrowLeft, Printer, ReceiptText } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { useTr } from '@/i18n'
import { printPage } from '@/lib/printService'

const PAPER_MM = 80
const PX_PER_MM = 96 / 25.4

/**
 * 80 mm termal chek printer uchun sahifa. Qog'oz kengligi 80 mm, lekin printer faqat ~72 mm ga bosadi: chek mazmuni
 * 72 mm (yon chekka 1 mm), chapga yopishgan (NYFF'dagidek). Avval 80 mm (yon chekka 4 mm) edi — "Vita Med Printer"
 * orqali oynasiz chop etilganda o'ng tomoni (72 mm dan keyingisi) kesilib qolardi.
 * `@page` balandligi chek uzunligiga qarab o'lchanadi — bitta sahifa, ortiqcha bo'sh qog'oz chiqmaydi.
 * `?auto=1` — rasm/shriftlar yuklangach o'zi chop etadi. Kassa buni ko'rinmas iframe'da ochadi (`printInFrame`).
 * Qabulxonada "Vita Med Printer" ishlasa — chek printeriga dialogsiz (`lib/printService.ts`).
 */
export function ThermalPage({ children, ready = true }: { children: ReactNode; ready?: boolean }) {
  const tr = useTr()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const sheet = useRef<HTMLDivElement>(null)
  const fit = useRef<(() => void) | undefined>(undefined)
  const auto = params.get('auto') === '1'

  // chop etishdan oldin chek uzunligi qayta o'lchanadi (`@page` — chop etish xizmatiga ham shu o'lcham ketadi)
  const print = () => {
    fit.current?.()
    return printPage('receipt')
  }

  useLayoutEffect(() => {
    const el = sheet.current
    if (!el) return
    const style = document.createElement('style')
    style.dataset.thermal = ''
    document.head.appendChild(style)
    const update = () => {
      const mm = Math.ceil(el.offsetHeight / PX_PER_MM) + 2
      style.textContent = `@page { size: ${PAPER_MM}mm ${mm}mm; margin: 0; }`
    }
    update()
    fit.current = update
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      ro.disconnect()
      style.remove()
      fit.current = undefined
    }
  }, [])

  useEffect(() => {
    if (!auto || !ready) return
    let cancelled = false
    const imgs = Array.from(sheet.current?.querySelectorAll('img') ?? [])
    void Promise.all([document.fonts.ready, ...imgs.map((i) => (i.complete ? undefined : i.decode().catch(() => undefined)))]).then(() => {
      if (cancelled) return
      // qayta yuklanganda yana chop etmasin
      setParams({}, { replace: true })
      const framed = window.parent !== window
      void print().then((printed) => {
        if (!printed) return
        // kassa ichidagi ko'rinmas iframe (printInFrame) — ota sahifaga xabar; alohida tab — yopiladi
        if (framed) window.parent.postMessage('thermal:printed', window.location.origin)
        else if (window.opener) window.close()
      })
    })
    return () => {
      cancelled = true
    }
  }, [auto, ready, setParams])

  return (
    <div className="min-h-screen bg-slate-200/70 pb-10 print:min-h-0 print:bg-white print:p-0">
      <div className="no-print sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
        <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => (window.history.length > 1 ? navigate(-1) : window.close())}>
          {tr('Orqaga', 'Назад')}
        </Button>
        <div className="flex-1" />
        <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex">
          <ReceiptText size={14} /> {tr('Chek printer · 80 mm', 'Чековый принтер · 80 мм')}
        </span>
        <LanguageSwitcher />
        <Button size="sm" variant="primary" icon={Printer} onClick={() => void print()}>
          {tr('Chop etish', 'Печать')}
        </Button>
      </div>
      <div
        ref={sheet}
        className={cx('mx-auto mt-6 w-[72mm] bg-white px-[1mm] pt-[3mm] pb-[5mm] text-[12px] leading-snug font-medium text-black shadow-pop', 'print:m-0 print:shadow-none')}
      >
        {children}
      </div>
    </div>
  )
}

/** Chek ichidagi ajratuvchi chiziq. */
export function Cut({ double }: { double?: boolean }) {
  return <div className={cx('my-2 border-black', double ? 'border-t-2 border-double pt-px' : 'border-t border-dashed')} />
}

/** "Nomi ........ qiymati" qatori. */
export function Row({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-3', className)}>
      <span className="min-w-0">{label}</span>
      <span className="text-right whitespace-nowrap tabular-nums">{value}</span>
    </div>
  )
}
