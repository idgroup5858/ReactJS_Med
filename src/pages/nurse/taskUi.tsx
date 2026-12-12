import { Droplet, Hand, Pill, Syringe, Wind } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { RxRoute } from '@/domain/types'
import type { Tr } from '@/i18n'

/** Yuborish usuli ikonkasi (ukol / kapelnitsa / ichish / muolaja). */
export function routeIcon(route: RxRoute): LucideIcon {
  switch (route) {
    case 'im':
    case 'iv':
    case 'sc':
      return Syringe
    case 'drip':
      return Droplet
    case 'oral':
      return Pill
    case 'inhalation':
      return Wind
    default:
      return Hand
  }
}

/** "2-qavat · 9-palata · 1-o'rin" */
export function locationText(tr: Tr, floor: number | undefined, room: string | undefined, bed: number | undefined): string {
  if (!room) return tr('Joy aniqlanmagan', 'Место не указано')
  return tr(`${floor ?? '?'}-qavat · ${room}-palata · ${bed ?? '?'}-o'rin`, `${floor ?? '?'} этаж · пал. ${room} · койка ${bed ?? '?'}`)
}

/** "1 soat 20 daq" / "25 daq" */
export function durationText(tr: Tr, minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  const rest = m % 60
  if (h === 0) return tr(`${rest} daq`, `${rest} мин`)
  return rest ? tr(`${h} soat ${rest} daq`, `${h} ч ${rest} мин`) : tr(`${h} soat`, `${h} ч`)
}
