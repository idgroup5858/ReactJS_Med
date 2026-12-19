import { ArrowLeft, Printer } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { useDb } from '@/data/db'
import { useTr } from '@/i18n'
import { printPage } from '@/lib/printService'
import logoWide from '@/assets/logo-wide.png'

/**
 * Chop etiladigan A4 sahifa: tepada (chop etilmaydigan) asboblar paneli, varaqda — klinika sarlavhasi (logo,
 * nom, manzil, telefon) va hujjat nomi. `/print/...` yo'llari shu komponentdan foydalanadi.
 * Qabulxonada "Vita Med Printer" ishlasa, "Chop etish" — A4 printeriga dialogsiz (`lib/printService.ts`).
 *   <PrintPage title="Тахлил натижаси">...</PrintPage>
 */
export function PrintPage({
  title,
  subtitle,
  children,
  footer,
  header = true,
  className,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** klinika sarlavhasi (false — davlat shakli kabi o'z sarlavhasi bo'lgan hujjatlar uchun) */
  header?: boolean
  className?: string
}) {
  const tr = useTr()
  const navigate = useNavigate()
  return (
    <div className="min-h-screen bg-slate-200/70 pb-10 print:bg-white print:pb-0">
      <div className="no-print sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur">
        <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => (window.history.length > 1 ? navigate(-1) : window.close())}>
          {tr('Orqaga', 'Назад')}
        </Button>
        <div className="flex-1" />
        <LanguageSwitcher />
        <Button size="sm" variant="primary" icon={Printer} onClick={() => void printPage('a4')}>
          {tr('Chop etish', 'Печать')}
        </Button>
      </div>
      <div className={cx('print-sheet mx-auto mt-6 min-h-[297mm] w-[210mm] bg-white px-[14mm] py-[12mm] text-[12.5px] text-slate-900 shadow-pop', className)}>
        {header && <ClinicHeader />}
        {title && (
          <div className="mt-4 mb-3 text-center">
            <div className="text-[16px] font-bold tracking-wide text-brand-900 uppercase">{title}</div>
            {subtitle && <div className="mt-0.5 text-[12px] text-slate-500">{subtitle}</div>}
          </div>
        )}
        {children}
        {footer && <div className="mt-8">{footer}</div>}
      </div>
    </div>
  )
}

export function ClinicHeader() {
  const db = useDb()
  const s = db.settings
  return (
    <div className="flex items-center gap-4 border-b-2 border-brand-500 pb-3">
      <img src={logoWide} alt="Vita Med" className="h-16 w-auto" />
      <div className="flex-1 text-right text-[11.5px] leading-relaxed text-slate-600">
        <div className="text-[14px] font-bold text-brand-800">{s.legalName}</div>
        <div>{s.address}</div>
        <div>{s.phone}</div>
      </div>
    </div>
  )
}

/**
 * Imzo qatori: "Vrach: ________ Karimov B.A.". Tor ustunda (ikki ustunli imzolar) yorliq va ism qatorga bo'linmaydi —
 * faqat chiziq qisqaradi.
 */
export function SignLine({ label, name }: { label: string; name?: string }) {
  return (
    <div className="flex items-end gap-3 text-[12.5px]">
      <span className="shrink-0 font-semibold whitespace-nowrap">{label}:</span>
      <span className="mb-0.5 h-px w-40 min-w-10 shrink bg-slate-400" />
      {name && <span className="shrink-0 whitespace-nowrap">{name}</span>}
    </div>
  )
}
