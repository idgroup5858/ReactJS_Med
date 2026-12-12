import { addDays } from '@/domain/dates'
import type { ISODate } from '@/domain/types'
import type { Tr } from '@/i18n'
import type { Period } from './stats'

export type Preset = 'today' | '7d' | '30d' | 'month' | 'prevMonth' | 'custom'
export const PRESETS: Preset[] = ['today', '7d', '30d', 'month', 'prevMonth', 'custom']

export function presetLabel(tr: Tr, p: Preset): string {
  switch (p) {
    case 'today':
      return tr('Bugun', 'Сегодня')
    case '7d':
      return tr('7 kun', '7 дней')
    case '30d':
      return tr('30 kun', '30 дней')
    case 'month':
      return tr('Shu oy', 'Этот месяц')
    case 'prevMonth':
      return tr("O'tgan oy", 'Прошлый месяц')
    case 'custom':
      return tr('Tanlash', 'Период')
  }
}

export function presetPeriod(p: Preset, today: ISODate, custom: Period): Period {
  switch (p) {
    case 'today':
      return { from: today, to: today }
    case '7d':
      return { from: addDays(today, -6), to: today }
    case '30d':
      return { from: addDays(today, -29), to: today }
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: today }
    case 'prevMonth': {
      const firstThis = `${today.slice(0, 7)}-01`
      const lastPrev = addDays(firstThis, -1)
      return { from: `${lastPrev.slice(0, 7)}-01`, to: lastPrev }
    }
    case 'custom':
      return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from }
  }
}

/** 0.4 soat → "24 daq"; 5.25 → "5,3 soat"; 30 → "1,3 kun" */
export function fmtHours(tr: Tr, h: number | undefined): string {
  if (h === undefined) return '—'
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} ${tr('daq', 'мин')}`
  if (h < 48) return `${h.toFixed(1).replace('.', ',')} ${tr('soat', 'ч')}`
  return `${(h / 24).toFixed(1).replace('.', ',')} ${tr('kun', 'дн.')}`
}

export const pct = (part: number, total: number): string => (total > 0 ? `${Math.round((part / total) * 100)}%` : '—')
