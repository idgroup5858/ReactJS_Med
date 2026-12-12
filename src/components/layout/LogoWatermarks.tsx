import type { CSSProperties } from 'react'
import logoMark from '@/assets/logo-mark.png'
import logoWide from '@/assets/logo-wide.png'
import { cx } from '@/components/ui/cx'

export type Watermark = {
  /** `wide` — to'liq logo (yozuvi bilan), `mark` — faqat xoch belgisi */
  kind: 'wide' | 'mark'
  /** kenglik (rem) */
  w: number
  /** joylashuv: top/left/right/bottom (CSS qiymatlari) */
  at: Pick<CSSProperties, 'top' | 'left' | 'right' | 'bottom'>
  rotate?: number
  opacity?: number
}

/** Fon uchun katta, xira (past opacity) logotiplar. `white` — ko'k fon ustida oq siluet. */
export function LogoWatermarks({ marks, tone = 'color', className }: { marks: Watermark[]; tone?: 'color' | 'white'; className?: string }) {
  return (
    <div aria-hidden className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      {marks.map((m, i) => (
        <img
          key={i}
          src={m.kind === 'wide' ? logoWide : logoMark}
          alt=""
          draggable={false}
          className={cx('watermark', tone === 'white' && 'watermark-white')}
          style={{ ...m.at, width: `${m.w}rem`, opacity: m.opacity ?? 0.06, transform: m.rotate ? `rotate(${m.rotate}deg)` : undefined }}
        />
      ))}
    </div>
  )
}
