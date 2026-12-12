import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { cx } from '@/components/ui/cx'

/**
 * QR-kod rasmi (chop etiladigan blankalar uchun).
 *   <QrCode value={`${location.origin}/r/${order.id}`} size={92} />
 */
export function QrCode({ value, size = 96, className }: { value: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(value, { margin: 0, width: size * 3, errorCorrectionLevel: 'M', color: { dark: '#071f33', light: '#ffffff' } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(undefined))
    return () => {
      alive = false
    }
  }, [value, size])
  return src ? (
    <img src={src} alt="QR" width={size} height={size} className={cx('block', className)} />
  ) : (
    <div className={cx('rounded bg-slate-100', className)} style={{ width: size, height: size }} />
  )
}

