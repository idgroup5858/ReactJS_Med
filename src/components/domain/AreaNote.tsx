import { MapPin, MessageSquareText } from 'lucide-react'
import { cx } from '@/components/ui/cx'
import { useTr, type Tr } from '@/i18n'

/** Fizio / massaj muolajasi sohalari — tez tanlash uchun (izohga vrach tilida yoziladi). */
const areaList = (tr: Tr) => [
  tr('bosh', 'голова'),
  tr("bo'yin", 'шея'),
  tr('yelka', 'плечо'),
  tr('tirsak', 'локоть'),
  tr("qo'l panjasi", 'кисть'),
  tr("ko'krak", 'грудная клетка'),
  tr('orqa', 'спина'),
  tr('bel', 'поясница'),
  tr('qorin', 'живот'),
  tr("son bo'g'imi", 'тазобедренный сустав'),
  tr('tizza', 'колено'),
  tr('boldir', 'голень'),
  tr("to'piq", 'голеностоп'),
  tr('oyoq panjasi', 'стопа'),
  tr('burun-halqum', 'носоглотка'),
]

const sideList = (tr: Tr) => [tr("o'ng", 'справа'), tr('chap', 'слева'), tr('ikki tomon', 'с двух сторон')]

// izoh — vergul bilan ajratilgan sohalar; tomoni qavsda: "tizza (o'ng), bel"
const tokens = (s: string) =>
  s
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
const SIDE = /\s*\(([^)]*)\)\s*$/
const baseOf = (t: string) => t.replace(SIDE, '')
const sideOf = (t: string | undefined) => (t ? SIDE.exec(t)?.[1] : undefined)
const same = (a: string, b: string) => baseOf(a).toLocaleLowerCase() === b.toLocaleLowerCase()

const chip = (on: boolean) =>
  cx(
    'h-6 cursor-pointer rounded-md border px-2 text-[11.5px] font-semibold transition disabled:cursor-default disabled:opacity-40',
    on ? 'border-brand-200 bg-brand-100 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300',
  )

/**
 * Yo'llanma izohi. [areas] — fizio / massaj: muolaja qilinadigan soha (bosish bilan qo'shiladi / olinadi; tomoni —
 * oxirgi tanlangan sohaga). [open] — tez tanlash tugmalari ko'rinadi (fokusda yoki yangi qo'shilganda).
 */
export function AreaNote({
  value,
  onChange,
  areas,
  open,
  onOpen,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  areas: boolean
  open: boolean
  onOpen: () => void
  autoFocus?: boolean
}) {
  const tr = useTr()
  const list = tokens(value)
  const lastSide = sideOf(list[list.length - 1])

  const toggleArea = (a: string) => {
    const i = list.findIndex((t) => same(t, a))
    onChange((i >= 0 ? list.filter((_, j) => j !== i) : [...list, a]).join(', '))
  }
  const setSide = (side: string) => {
    if (!list.length) return
    const last = list[list.length - 1]
    const next = lastSide === side ? baseOf(last) : `${baseOf(last)} (${side})`
    onChange([...list.slice(0, -1), next].join(', '))
  }
  const Icon = areas ? MapPin : MessageSquareText

  return (
    <div className="mt-2">
      <div className="relative">
        <Icon size={13} className={cx('pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2', areas ? 'text-brand-500' : 'text-slate-400')} />
        <input
          className="input input-sm pl-7"
          value={value}
          maxLength={500}
          autoFocus={autoFocus}
          onFocus={onOpen}
          onChange={(e) => onChange(e.target.value)}
          placeholder={areas ? tr("Muolaja sohasi: bel, tizza (o'ng)…", 'Область: поясница, колено (справа)…') : tr("Izoh (vrach ko'rsatmasi)", 'Примечание (указание врача)')}
        />
      </div>
      {areas && open && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {areaList(tr).map((a) => (
            <button key={a} type="button" className={chip(list.some((t) => same(t, a)))} onClick={() => toggleArea(a)}>
              {a}
            </button>
          ))}
          <span className="mx-0.5 my-auto h-4 w-px bg-slate-200" />
          {sideList(tr).map((s) => (
            <button
              key={s}
              type="button"
              disabled={!list.length}
              title={tr('Oxirgi tanlangan sohaning tomoni', 'Сторона последней выбранной области')}
              className={chip(lastSide === s)}
              onClick={() => setSide(s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
