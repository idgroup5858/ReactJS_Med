import { CheckCheck, FileCheck2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useToday } from '@/app/useNow'
import { ResultActions } from '@/components/domain/ResultView'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { useDb } from '@/data/db'
import { getSeenResults, markResultsSeen, useSeenResults } from '@/data/seenResults'
import { fmtTime, patientName, patientShort, shortName } from '@/domain/format'
import { readyResults } from '@/domain/readyResults'
import { getLang, localize, trNow, useLoc, useTr } from '@/i18n'
import { notify } from '@/lib/swal'

/** Ro'yxatda dastlab ko'rsatiladigan qatorlar (qolgani — "yana N ta"). */
const ROWS = 6

/**
 * Qabulxona bosh sahifasi: bugun tayyor bo'lgan natijalar (tahlil, IFA, UZI, EKG) — chop etib bemorga berish uchun.
 * Hali ochilmaganlari belgili; "Ko'rish" yoki "Chop etish" bosilsa — ko'rilgan bo'ladi (shu kompyuterda).
 * Bugun natija bo'lmasa — ko'rinmaydi.
 */
export function ReadyResults() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const today = useToday()
  const seen = useSeenResults()
  const [all, setAll] = useState(false)
  const list = useMemo(() => readyResults(db, today), [db, today])
  if (!list.length) return null
  const unseen = list.filter((o) => !seen.has(o.id)).length
  const rows = all ? list : list.slice(0, ROWS)

  return (
    <Card>
      <CardHeader
        icon={FileCheck2}
        title={tr('Tayyor natijalar', 'Готовые результаты')}
        subtitle={tr(`Bugun: ${list.length} ta${unseen ? `, yangi — ${unseen} ta` : ''}`, `Сегодня: ${list.length}${unseen ? `, новых — ${unseen}` : ''}`)}
        band
        actions={
          unseen > 0 && (
            <Button size="sm" variant="ghost" icon={CheckCheck} onClick={() => markResultsSeen(list.map((o) => o.id))}>
              {tr("Hammasi ko'rildi", 'Все просмотрены')}
            </Button>
          )
        }
      />
      <div className="divide-y divide-slate-100">
        {rows.map((o) => {
          const p = db.patients.find((x) => x.id === o.patientId)
          const executor = db.staff.find((s) => s.id === o.executorId)
          const fresh = !seen.has(o.id)
          return (
            <div key={o.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5', fresh && 'bg-amber-50/60')}>
              <span className={cx('size-2 shrink-0 rounded-full', fresh ? 'bg-amber-500' : 'bg-transparent')} title={fresh ? tr('Yangi', 'Новый') : undefined} />
              <span className="w-11 shrink-0 text-[13px] font-semibold text-brand-800 tabular-nums">{fmtTime(o.doneAt)}</span>
              <div className="min-w-0 flex-1 basis-48">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link to={`/patients/${o.patientId}`} className="font-medium break-words text-slate-800 hover:text-brand-600">
                    {patientName(p)}
                  </Link>
                  {o.stayId && <Badge tone="violet">{tr('Statsionar', 'Стационар')}</Badge>}
                </div>
                <div className="text-xs text-slate-500">
                  {loc(o.title)}
                  {executor && ` · ${shortName(executor.fullName)}`}
                </div>
              </div>
              {/* ko'rish yoki chop etish — ko'rilgan deb belgilanadi */}
              <span onClickCapture={() => markResultsSeen([o.id])}>
                <ResultActions order={o} />
              </span>
            </div>
          )
        })}
        {list.length > ROWS && (
          <button type="button" onClick={() => setAll((v) => !v)} className="block w-full cursor-pointer px-4 py-2 text-left text-[13px] font-semibold text-brand-600 hover:underline">
            {all ? tr('Yig‘ish', 'Свернуть') : tr(`yana ${list.length - ROWS} ta`, `ещё ${list.length - ROWS}`)}
          </button>
        )}
      </div>
    </Card>
  )
}

/**
 * Qabulxonaga xabarnoma: ishlayotgan paytda yangi natija tayyor bo'lsa — burchakda "Natija tayyor: bemor — xizmat".
 * Sahifa ochilganda bor natijalar uchun chiqmaydi (ular "Tayyor natijalar" ro'yxatida va menyudagi sonda).
 */
export function ResultsNotifier() {
  const db = useDb()
  const today = useToday()
  const known = useRef<Set<string> | null>(null)

  useEffect(() => {
    const list = readyResults(db, today)
    if (!known.current) {
      known.current = new Set(list.map((o) => o.id))
      return
    }
    const fresh = list.filter((o) => !known.current!.has(o.id) && !getSeenResults().has(o.id))
    for (const o of list) known.current.add(o.id)
    if (!fresh.length) return
    const line = (o: (typeof fresh)[number]) => `${patientShort(db.patients.find((p) => p.id === o.patientId))} — ${localize(getLang(), o.title)}`
    notify(
      fresh.length === 1 ? trNow('Natija tayyor', 'Результат готов') : trNow(`${fresh.length} ta natija tayyor`, `Готово результатов: ${fresh.length}`),
      fresh.slice(0, 3).map(line).join('; '),
    )
  }, [db, today])

  return null
}
