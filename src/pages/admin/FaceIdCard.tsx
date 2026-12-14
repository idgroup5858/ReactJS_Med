import { Copy, Eye, KeyRound, LogIn, LogOut, RefreshCw, ScanFace, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { errorText } from '@/api/errors'
import { faceIdApi } from '@/api/faceid'
import { SERVER_URL } from '@/api/http'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { useDb } from '@/data/db'
import type { FaceIdState } from '@/domain/api'
import { fmtDateTime, shortName } from '@/domain/format'
import { useTr, type Tr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'

/** HR "tirikman" har 5 daqiqada keladi — shundan uzoq jim bo'lsa, ulanish yo'q deb ko'rsatiladi. */
const HR_ALIVE_MS = 12 * 60_000
const POLL_MS = 30_000

function agoText(tr: Tr, iso: string, now: number): string {
  const min = Math.floor((now - Date.parse(iso)) / 60_000)
  if (min < 1) return tr('hozirgina', 'только что')
  if (min < 60) return tr(`${min} daqiqa oldin`, `${min} мин. назад`)
  if (min < 24 * 60) return tr(`${Math.floor(min / 60)} soat oldin`, `${Math.floor(min / 60)} ч. назад`)
  return fmtDateTime(iso)
}

/**
 * Sozlamalar → FaceID. Yoqish / o'chirish — forma bilan birga "Saqlash" da (`enabled`, `onChange`); HR holati, oxirgi
 * o'tishlar va HR kaliti — alohida so'rovlar (snapshot'ga kirmaydi).
 */
export function FaceIdCard({ enabled, onChange }: { enabled: boolean; onChange: (value: boolean) => void }) {
  const tr = useTr()
  const db = useDb()
  const [state, setState] = useState<FaceIdState | null>(null)
  const [loadError, setLoadError] = useState('')
  const [key, setKey] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [busy, run] = useBusy()

  useEffect(() => {
    let alive = true
    const load = () =>
      faceIdApi
        .state()
        .then((s) => {
          if (!alive) return
          setState(s)
          setLoadError('')
          setNow(Date.now())
        })
        .catch((e: unknown) => alive && setLoadError(errorText(e)))
    void load()
    const timer = setInterval(load, POLL_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  const staffName = (id: string) => {
    const s = db.staff.find((x) => x.id === id)
    return s ? shortName(s.fullName) : id
  }
  // tekshiriladiganlar: Xodimlar bo'limida «FaceID bilan kirish» belgilangan faol xodimlar (administrator tekshirilmaydi)
  const flagged = db.staff.filter((s) => s.active && s.faceId && s.role !== 'admin')
  const seen = state?.hrSeenAt ?? null
  const alive = !!seen && now - Date.parse(seen) <= HR_ALIVE_MS
  const serverUrl = SERVER_URL || window.location.origin

  const showKey = () =>
    run(async () => {
      setKey((await faceIdApi.key()).key)
      setState(await faceIdApi.state())
    })

  const regenerate = async () => {
    const ok = await confirmDialog(
      tr('HR kaliti yangilansinmi?', 'Обновить ключ HR?'),
      tr(
        "Eski kalit bilan HR tizimi endi ulana olmaydi — yangisini Vita Med HR → Sozlamalar → «Vita Med» ga kiritish kerak.",
        'Со старым ключом HR больше не подключится — новый нужно ввести в Vita Med HR → Настройки → «Vita Med».',
      ),
      tr('Ha, yangilash', 'Да, обновить'),
      true,
    )
    if (!ok) return
    await run(async () => {
      setKey((await faceIdApi.regenerate()).key)
      setState(await faceIdApi.state())
      toast(tr('Yangi HR kaliti yaratildi', 'Создан новый ключ HR'))
    })
  }

  const copy = async () => {
    if (!key) return
    try {
      await navigator.clipboard.writeText(key)
      toast(tr('Nusxalandi', 'Скопировано'))
    } catch {
      alertError(tr("Nusxalab bo'lmadi — kalitni belgilab, qo'lda nusxalang", 'Не удалось скопировать — выделите ключ и скопируйте вручную'))
    }
  }

  return (
    <Card>
      <CardHeader
        band
        icon={ScanFace}
        title="FaceID"
        subtitle={tr("Tizimga terminal orqali kirish (klinikadagi Vita Med HR)", 'Вход в систему через терминал (Vita Med HR в клинике)')}
      />
      <CardBody className="space-y-4">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5">
          <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={enabled} onChange={(e) => onChange(e.target.checked)} />
          <span>
            <span className="block text-sm font-semibold text-brand-950">{tr('FaceID tekshiruvi (umumiy tugma)', 'Проверка FaceID (общий переключатель)')}</span>
            <span className="mt-1 block text-[12.5px] leading-relaxed text-slate-500">
              {tr(
                "Faqat Xodimlar bo'limida «FaceID bilan kirish» belgilangan xodimlar tekshiriladi: terminalda «Kirish» bosgandan keyin 16 soat ichida login va parol bilan kiradi. Hamshira smenani «Kirish» dan, yopishni «Chiqish» dan keyin 10 daqiqa ichida qiladi. Terminal yoki HR ishlamay qolsa — shu yerda o'chiring: hech kim tekshirilmaydi.",
                'Проверяются только сотрудники с отметкой «Вход через FaceID» (раздел «Сотрудники»): входят по логину и паролю в течение 16 часов после «Вход» на терминале. Медсестра открывает смену в течение 10 минут после «Вход», закрывает — после «Выход». Если терминал или HR не работает — выключите здесь: никто не проверяется.',
              )}
            </span>
          </span>
        </label>

        <div className="flex items-start gap-2.5 rounded-xl bg-sky-soft px-3.5 py-2.5 text-[12.5px] text-slate-600">
          <ScanFace size={16} className="mt-0.5 shrink-0 text-brand-600" />
          {flagged.length > 0 ? (
            <div>
              <span className="font-semibold text-brand-950">{tr(`FaceID belgilangan: ${flagged.length}`, `С отметкой FaceID: ${flagged.length}`)}</span> —{' '}
              {flagged
                .slice(0, 8)
                .map((s) => shortName(s.fullName))
                .join(', ')}
              {flagged.length > 8 && ' …'}
            </div>
          ) : (
            <div>{tr("Hali hech kimga belgilanmagan — Xodimlar → xodim oynasida «FaceID bilan kirish» ni yoqing (tabel raqami bilan).", 'Пока ни у кого нет отметки — включите «Вход через FaceID» в окне сотрудника (раздел «Сотрудники», с табельным номером).')}</div>
          )}
        </div>

        {enabled && flagged.length > 0 && !alive && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-800">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            {tr("HR tizimi hozir ulanmagan — terminal o'tishlari kelmaydi, FaceID belgilangan xodimlar tizimga kira olmaydi.", 'HR сейчас не подключён — проходы не поступают, сотрудники с отметкой FaceID не смогут войти.')}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-sky-soft px-3.5 py-3">
            <div className="text-[11.5px] font-semibold text-slate-500">{tr('HR tizimi', 'Система HR')}</div>
            <div className="mt-1.5">
              {loadError ? (
                <span className="text-[12.5px] text-rose-600">{loadError}</span>
              ) : !state ? (
                <span className="text-[12.5px] text-slate-400">…</span>
              ) : seen ? (
                <Badge tone={alive ? 'aqua' : 'amber'} dot>
                  {alive ? tr('Ulangan', 'Подключён') : tr('Aloqa yo‘q', 'Нет связи')} · {agoText(tr, seen, now)}
                </Badge>
              ) : (
                <Badge tone="gray">{tr('Hali ulanmagan', 'Ещё не подключался')}</Badge>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-sky-soft px-3.5 py-3">
            <div className="text-[11.5px] font-semibold text-slate-500">{tr('Server manzili (HR uchun)', 'Адрес сервера (для HR)')}</div>
            <div className="mt-1.5 truncate font-mono text-[13px] text-brand-950">{serverUrl}</div>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center gap-2 text-[12.5px] font-semibold text-slate-600">
            <KeyRound size={15} /> {tr('HR kaliti', 'Ключ HR')}
            {!key && state?.keyHint && <span className="font-mono font-normal text-slate-500">{state.keyHint}</span>}
          </div>
          {key ? (
            <div className="flex flex-wrap gap-2">
              <input className="input min-w-0 flex-1 font-mono text-[13px]" readOnly value={key} onFocus={(e) => e.target.select()} />
              <Button variant="secondary" icon={Copy} onClick={copy}>
                {tr('Nusxalash', 'Копировать')}
              </Button>
              <Button variant="ghost" icon={RefreshCw} loading={busy} onClick={regenerate}>
                {tr('Yangilash', 'Обновить')}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" icon={Eye} loading={busy} onClick={showKey}>
              {state?.keyHint ? tr("Kalitni ko'rsatish", 'Показать ключ') : tr('Kalit yaratish', 'Создать ключ')}
            </Button>
          )}
          <div className="mt-1.5 text-[12px] text-slate-500">
            {tr(
              "Vita Med HR → Sozlamalar → «Vita Med»: server manzili va shu kalitni kiriting. Xodimning tabel raqami — Xodimlar bo'limida (HR'dagi raqam bilan bir xil).",
              'Vita Med HR → Настройки → «Vita Med»: введите адрес сервера и этот ключ. Табельный номер сотрудника — в разделе «Сотрудники» (как в HR).',
            )}
          </div>
        </div>

        {state && state.recent.length > 0 && (
          <div>
            <div className="mb-1.5 text-[12.5px] font-semibold text-slate-600">{tr("Oxirgi o'tishlar", 'Последние проходы')}</div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {state.recent.map((e) => (
                <div key={`${e.staffId}|${e.occurredAt}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                  {e.status === 'checkIn' ? <LogIn size={15} className="shrink-0 text-aqua-600" /> : <LogOut size={15} className="shrink-0 text-slate-400" />}
                  <span className="min-w-0 flex-1 truncate font-medium text-brand-950">
                    {staffName(e.staffId)} <span className="font-normal text-slate-400">#{e.employeeNo}</span>
                  </span>
                  <span className="text-slate-500">{e.status === 'checkIn' ? tr('Kirish', 'Вход') : tr('Chiqish', 'Выход')}</span>
                  <span className="text-slate-400 tabular-nums">{fmtDateTime(e.occurredAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
