import type { LucideIcon } from 'lucide-react'
import { Activity, Cable, Copy, Download, ExternalLink, FileText, Info, KeyRound, RefreshCw, RotateCw, ScanLine, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { deviceFileUrl, devicesApi, type DeviceEvent, type DeviceFile, type DevicesState, type ListenerStatus } from '@/api/devices'
import { errorText } from '@/api/errors'
import { useMe } from '@/app/session'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/misc'
import { fmtDateTime } from '@/domain/format'
import { useTr, type Tr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'

/**
 * «Apparatlar»: EKG (EDAN SE-601 → FTP orqali PDF) va UZI (Esaote MyLab40 → DICOM) ni serverga ulash va tekshirish.
 * Alohida bo'lim — protokol sahifalariga tegmaydi; kelgan fayllar shu yerda ko'rinadi.
 */

const POLL_MS = 5000

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

async function copyText(tr: Tr, text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast(tr('Nusxalandi', 'Скопировано'))
  } catch {
    alertError(tr("Nusxalab bo'lmadi — belgilab, qo'lda nusxalang", 'Не удалось скопировать — выделите и скопируйте вручную'))
  }
}

/** Faylni yangi oynada ochadi (oyna darhol ochiladi — brauzer bloklamasin, fayl keyin yuklanadi). */
async function openFile(id: string, preview = false, downloadName?: string): Promise<void> {
  const win = downloadName ? null : window.open('', '_blank')
  try {
    const url = await deviceFileUrl(id, preview)
    if (win) win.location.href = url
    else {
      const a = document.createElement('a')
      a.href = url
      a.download = downloadName ?? id
      a.click()
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (e) {
    win?.close()
    alertError(errorText(e))
  }
}

function StatusBadge({ status }: { status: ListenerStatus }) {
  const tr = useTr()
  if (status.state === 'listening')
    return (
      <Badge tone="aqua" dot>
        {tr('Ishlayapti — kutmoqda', 'Работает — ожидает')}
      </Badge>
    )
  if (status.state === 'error')
    return (
      <Badge tone="red" dot>
        {tr('Xato', 'Ошибка')}
      </Badge>
    )
  return <Badge tone="gray">{tr("O'chiq", 'Выключен')}</Badge>
}

function Field({ label, value, copy, children }: { label: string; value?: string; copy?: boolean; children?: ReactNode }) {
  const tr = useTr()
  return (
    <div className="min-w-0 rounded-xl bg-sky-soft px-3.5 py-2.5">
      <div className="text-[11.5px] font-semibold text-slate-500">{label}</div>
      <div className="mt-1 flex items-center gap-1.5">
        {value !== undefined && <span className="min-w-0 truncate font-mono text-[13.5px] text-brand-950">{value}</span>}
        {copy && value && (
          <button type="button" className="shrink-0 text-slate-400 hover:text-brand-600" title={tr('Nusxalash', 'Копировать')} onClick={() => void copyText(tr, value)}>
            <Copy size={14} />
          </button>
        )}
        {children}
      </div>
    </div>
  )
}

function Steps({ title, steps }: { title: string; steps: ReactNode[] }) {
  return (
    <div className="rounded-xl border border-slate-200 px-4 py-3">
      <div className="mb-1.5 text-[12.5px] font-semibold text-slate-600">{title}</div>
      <ol className="list-decimal space-y-1 pl-5 text-[12.5px] leading-relaxed text-slate-600">
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </div>
  )
}

function StatusError({ status, port }: { status: ListenerStatus; port: number }) {
  const tr = useTr()
  if (status.state !== 'error') return null
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-700">
      <TriangleAlert size={16} className="mt-0.5 shrink-0" />
      <div>
        <div>{status.error}</div>
        {status.code === 'EACCES' && port < 1024 && (
          <div className="mt-1 font-mono text-[12px]">sudo setcap 'cap_net_bind_service=+ep' $(readlink -f $(which node))</div>
        )}
        <div className="mt-1 text-rose-600/80">{tr("Tuzatgandan keyin — «Qayta ishga tushirish» (admin).", 'После исправления — «Перезапустить» (админ).')}</div>
      </div>
    </div>
  )
}

const b = (text: string) => <b className="font-semibold text-brand-950">{text}</b>

function EkgCard({ state, admin, onState }: { state: DevicesState; admin: boolean; onState: (s: DevicesState) => void }) {
  const tr = useTr()
  const [busy, run] = useBusy()
  const { ekg } = state
  const ip = state.addresses[0] ?? tr('server IP', 'IP сервера')

  const regenerate = async () => {
    const ok = await confirmDialog(
      tr('FTP parol yangilansinmi?', 'Обновить пароль FTP?'),
      tr('Apparatda ham yangi parolni kiritish kerak bo‘ladi — aks holda EKG kelmaydi.', 'На аппарате тоже нужно ввести новый пароль — иначе ЭКГ не придут.'),
      tr('Ha, yangilash', 'Да, обновить'),
      true,
    )
    if (!ok) return
    await run(async () => {
      onState(await devicesApi.regeneratePassword())
      toast(tr('Yangi parol yaratildi', 'Создан новый пароль'))
    })
  }

  return (
    <Card>
      <CardHeader band icon={Activity} title={tr('EKG — EDAN SE-601', 'ЭКГ — EDAN SE-601')} subtitle={tr('LAN kabel, FTP orqali PDF', 'LAN-кабель, PDF по FTP')} actions={<StatusBadge status={ekg.status} />} />
      <CardBody className="space-y-4">
        <StatusError status={ekg.status} port={ekg.port} />

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label={tr('Server IP (FTP Server IP)', 'IP сервера (FTP Server IP)')} value={state.addresses.join(', ') || '—'} copy={state.addresses.length === 1} />
          <Field label={tr('Port (apparatda o‘zgarmaydi)', 'Порт (на аппарате не меняется)')} value={String(ekg.port)} />
          <Field label={tr('FTP foydalanuvchi (FTP User)', 'Пользователь FTP (FTP User)')} value={ekg.user} copy />
          <Field label={tr('FTP parol (FTP Password)', 'Пароль FTP (FTP Password)')} value={admin ? (ekg.password ?? '—') : undefined} copy={admin}>
            {!admin && <span className="text-[12.5px] text-slate-500">{tr('faqat admin ko‘radi', 'видит только админ')}</span>}
            {admin && !ekg.passwordFromEnv && state.enabled && (
              <Button size="xs" variant="ghost" icon={RefreshCw} loading={busy} onClick={regenerate}>
                {tr('Yangilash', 'Обновить')}
              </Button>
            )}
          </Field>
          <Field label={tr('FTP papka (FTP Path)', 'Папка FTP (FTP Path)')} value="ekg" copy />
          <Field label={tr('Passiv portlar (brandmauer)', 'Пассивные порты (брандмауэр)')} value={ekg.pasv} />
        </div>

        <Steps
          title={tr('EDAN apparatida sozlash', 'Настройка на аппарате EDAN')}
          steps={[
            <>
              {tr('LAN kabelni apparatdan klinika tarmog‘iga (switch / router) ulang.', 'Подключите LAN-кабель от аппарата к сети клиники (switch / роутер).')}
            </>,
            <>
              {b('Shift + F1')} ({tr('asosiy sozlamalar', 'основные настройки')}): {b('Auto Transmission — On')}, {b('Transmission Mode — Wired')}.
            </>,
            <>
              {b(`Server IP — ${ip}`)}, {b(`FTP User — ${ekg.user}`)}, {b('FTP Password')} — {tr('yuqoridagi parol', 'пароль выше')}, {b('FTP Path — ekg')}.
            </>,
            <>
              {tr('Fayl sozlamasi:', 'Настройка файла:')} {b(tr('format — PDF', 'формат — PDF'))} {tr('(standart DAT — PDF ga o‘zgartiring).', '(по умолчанию DAT — смените на PDF).')}
            </>,
            <>
              {tr('Saqlash joyi — ichki xotira. «Внешнее запоминающее устройство не готово» xatosi — saqlash USB ga qo‘yilgani uchun.', 'Место сохранения — внутренняя память. Ошибка «Внешнее запоминающее устройство не готово» — из-за сохранения на USB.')}
            </>,
            <>
              {tr('Sinov: bitta EKG yozib, chop eting (AUTO) — fayl pastda paydo bo‘ladi, jurnalda «EKG qabul qilindi».', 'Проверка: снимите и распечатайте одну ЭКГ (AUTO) — файл появится ниже, в журнале «EKG qabul qilindi».')}
            </>,
          ]}
        />

        <div>
          <div className="mb-1.5 text-[12.5px] font-semibold text-slate-600">
            {tr('Kelgan EKG fayllari', 'Полученные файлы ЭКГ')} <span className="font-normal text-slate-400">({ekg.files.length})</span>
          </div>
          {ekg.files.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-[12.5px] text-slate-400">{tr('Hali fayl kelmadi', 'Файлов ещё нет')}</div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {ekg.files.slice(0, 30).map((f) => (
                <div key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[13px]">
                  <FileText size={15} className="shrink-0 text-brand-500" />
                  <span className="min-w-0 flex-1 truncate font-medium text-brand-950" title={f.ftpPath}>
                    {f.name}
                  </span>
                  {!f.isPdf && <Badge tone="amber">{tr('PDF emas', 'Не PDF')}</Badge>}
                  {f.incomplete && <Badge tone="red">{tr('to‘liq emas', 'неполный')}</Badge>}
                  <span className="text-slate-400 tabular-nums">{fmtSize(f.size)}</span>
                  <span className="text-slate-400 tabular-nums">{fmtDateTime(f.receivedAt)}</span>
                  <Button size="xs" variant="soft" icon={f.isPdf ? ExternalLink : Download} onClick={() => void openFile(f.id, false, f.isPdf ? undefined : `${f.name}`)}>
                    {f.isPdf ? tr('Ochish', 'Открыть') : tr('Yuklab olish', 'Скачать')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  )
}

/** UZI rasmining kichik ko'rinishi (token bilan yuklanadi). */
function Thumb({ file }: { file: DeviceFile }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file.preview) return
    let alive = true
    let made: string | null = null
    deviceFileUrl(file.id, true)
      .then((u) => {
        made = u
        if (alive) setUrl(u)
        else URL.revokeObjectURL(u)
      })
      .catch(() => {})
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [file.id, file.preview])
  if (!file.preview) return <div className="grid aspect-[4/3] place-items-center bg-slate-100 text-slate-400"><ScanLine size={22} /></div>
  return url ? <img src={url} alt="" className="aspect-[4/3] w-full bg-black object-contain" /> : <div className="aspect-[4/3] animate-pulse bg-slate-100" />
}

function UziCard({ state }: { state: DevicesState }) {
  const tr = useTr()
  const { uzi } = state
  const ip = state.addresses[0] ?? tr('server IP', 'IP сервера')

  return (
    <Card>
      <CardHeader band icon={ScanLine} title={tr('UZI — Esaote MyLab40', 'УЗИ — Esaote MyLab40')} subtitle={tr('LAN kabel, DICOM (apparatda DICOM opsiyasi kerak)', 'LAN-кабель, DICOM (на аппарате нужна опция DICOM)')} actions={<StatusBadge status={uzi.status} />} />
      <CardBody className="space-y-4">
        <StatusError status={uzi.status} port={uzi.port} />

        <div className="grid gap-2.5 sm:grid-cols-3">
          <Field label={tr('Server IP', 'IP сервера')} value={state.addresses.join(', ') || '—'} copy={state.addresses.length === 1} />
          <Field label={tr('Port', 'Порт')} value={String(uzi.port)} copy />
          <Field label="AE Title" value={uzi.aeTitle} copy />
        </div>

        <Steps
          title={tr('MyLab40 apparatida sozlash', 'Настройка на аппарате MyLab40')}
          steps={[
            <>
              {tr('DICOM opsiyasi borligini tekshiring:', 'Проверьте, есть ли опция DICOM:')} {b('MENU → LICENSES → APPLICATIONS')}. {tr('Yo‘q bo‘lsa — tarmoq orqali yubora olmaydi (Esaote dilerdan opsiya kerak).', 'Если нет — по сети отправлять не сможет (опция у дилера Esaote).')}
            </>,
            <>
              {b('MENU → DICOM CONFIGURATION')}: {tr('yangi server (Storage / Archive):', 'новый сервер (Storage / Archive):')} {b(`IP — ${ip}`)}, {b(`Port — ${uzi.port}`)}, {b(`AE Title — ${uzi.aeTitle}`)}.
            </>,
            <>
              {b('Verify / Echo')} {tr('bosing — pastdagi jurnalda «sinov (Echo) muvaffaqiyatli» chiqishi kerak.', '— в журнале ниже должно появиться «sinov (Echo) muvaffaqiyatli».')}
            </>,
            <>
              {tr('Tekshiruvni yopgach:', 'После завершения исследования:')} {b('ARCHIVE → ARCHIVE TO DICOM SERVER')} — {tr('rasmlar pastda paydo bo‘ladi.', 'снимки появятся ниже.')}
            </>,
            <>{tr('Bemor ID sifatida apparatda karta raqamini kiriting — keyin bemorga bog‘lash oson bo‘ladi.', 'В качестве ID пациента вводите номер карты — потом легче привязать к пациенту.')}</>,
          ]}
        />

        <div>
          <div className="mb-1.5 text-[12.5px] font-semibold text-slate-600">
            {tr('Kelgan UZI rasmlari', 'Полученные снимки УЗИ')} <span className="font-normal text-slate-400">({uzi.files.length})</span>
          </div>
          {uzi.files.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-[12.5px] text-slate-400">{tr('Hali rasm kelmadi', 'Снимков ещё нет')}</div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {uzi.files.slice(0, 24).map((f) => (
                <div key={f.id} className="overflow-hidden rounded-xl border border-slate-200">
                  <button type="button" className="block w-full" title={tr('Kattalashtirish', 'Увеличить')} disabled={!f.preview} onClick={() => void openFile(f.id, true)}>
                    <Thumb file={f} />
                  </button>
                  <div className="space-y-0.5 px-2.5 py-2 text-[12px]">
                    {/* bemor ismi — apparatda qanday yozilgan bo'lsa, shunday */}
                    <div className="truncate font-semibold text-brand-950">{f.dicom?.patientName ?? '—'}</div>
                    <div className="truncate text-slate-500">
                      ID: {f.dicom?.patientId ?? '—'}
                      {f.dicom?.frames && f.dicom.frames > 1 ? ` · ${f.dicom.frames} ${tr('kadr', 'кадр.')}` : ''}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-400 tabular-nums">
                      <span>{fmtDateTime(f.receivedAt)}</span>
                      <button type="button" className="text-slate-400 hover:text-brand-600" title={tr('DICOM faylni yuklab olish', 'Скачать файл DICOM')} onClick={() => void openFile(f.id, false, `${f.id}.dcm`)}>
                        <Download size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  )
}

const LEVEL: Record<DeviceEvent['level'], { tone: 'gray' | 'amber' | 'red'; icon: LucideIcon }> = {
  info: { tone: 'gray', icon: Info },
  warn: { tone: 'amber', icon: TriangleAlert },
  error: { tone: 'red', icon: TriangleAlert },
}

function EventsCard({ events }: { events: DeviceEvent[] }) {
  const tr = useTr()
  return (
    <Card>
      <CardHeader icon={Info} title={tr('Hodisalar jurnali', 'Журнал событий')} subtitle={tr('Ulanishlar, sinovlar, xatolar (server qayta ishga tushsa — tozalanadi)', 'Подключения, проверки, ошибки (очищается при перезапуске сервера)')} />
      <CardBody className="p-0">
        {events.length === 0 ? (
          <div className="px-5 py-6 text-center text-[12.5px] text-slate-400">{tr('Hali hodisa yo‘q', 'Событий ещё нет')}</div>
        ) : (
          <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
            {events.map((e, i) => {
              const L = LEVEL[e.level]
              return (
                <div key={`${e.at}|${i}`} className="flex items-start gap-3 px-4 py-2 text-[12.5px] sm:px-5">
                  <L.icon size={15} className={e.level === 'info' ? 'mt-0.5 shrink-0 text-slate-400' : e.level === 'warn' ? 'mt-0.5 shrink-0 text-amber-500' : 'mt-0.5 shrink-0 text-rose-500'} />
                  <Badge tone={L.tone}>{e.kind === 'ekg' ? 'EKG' : 'UZI'}</Badge>
                  <span className="min-w-0 flex-1 text-slate-700">
                    {e.text}
                    {e.remote && <span className="ml-1.5 font-mono text-slate-400">{e.remote}</span>}
                  </span>
                  <span className="shrink-0 text-slate-400 tabular-nums">{fmtDateTime(e.at)}</span>
                </div>
              )
            })}
          </div>
        )}
      </CardBody>
    </Card>
  )
}

export default function DevicesPage() {
  const tr = useTr()
  const me = useMe()
  const admin = me.role === 'admin'
  const [state, setState] = useState<DevicesState | null>(null)
  const [loadError, setLoadError] = useState('')
  const [busy, run] = useBusy()

  useEffect(() => {
    let alive = true
    const load = () =>
      devicesApi
        .state()
        .then((s) => {
          if (!alive) return
          setState(s)
          setLoadError('')
        })
        .catch((e: unknown) => alive && setLoadError(errorText(e)))
    void load()
    const timer = setInterval(load, POLL_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  const restart = () =>
    run(async () => {
      setState(await devicesApi.restart())
      toast(tr('Qayta ishga tushirildi', 'Перезапущено'))
    })

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Cable}
        title={tr('Apparatlar', 'Аппараты')}
        subtitle={tr('EKG va UZI apparatlarini serverga ulash va tekshirish', 'Подключение и проверка аппаратов ЭКГ и УЗИ')}
        actions={
          admin &&
          state?.enabled && (
            <Button variant="secondary" icon={RotateCw} loading={busy} onClick={restart}>
              {tr('Qayta ishga tushirish', 'Перезапустить')}
            </Button>
          )
        }
      />

      {loadError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-700">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" />
          {loadError}
        </div>
      )}

      {!state ? (
        !loadError && <div className="py-10 text-center text-sm text-slate-400">…</div>
      ) : (
        <>
          {!state.enabled && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-800">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" />
              {tr("Serverda qabul qilish o'chirilgan (.env: DEVICES=off). Yoqish: shu qatorni olib tashlab, backend'ni qayta ishga tushiring.", 'Приём на сервере выключен (.env: DEVICES=off). Включить: уберите эту строку и перезапустите backend.')}
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl bg-sky-soft px-3.5 py-2.5 text-[12.5px] text-slate-600">
            <KeyRound size={16} className="mt-0.5 shrink-0 text-brand-600" />
            <div>
              {tr('Apparat, server va kompyuterlar bitta tarmoqda bo‘lishi kerak. Server brandmauerida ochiq portlar:', 'Аппараты, сервер и компьютеры должны быть в одной сети. На брандмауэре сервера открыть порты:')}{' '}
              <span className="font-mono text-brand-950">
                {state.ekg.port}, {state.ekg.pasv} (EKG), {state.uzi.port} (UZI)
              </span>
              {state.allow.length > 0 && (
                <>
                  {' '}
                  · {tr('Faqat shu IP lardan:', 'Только с IP:')} <span className="font-mono text-brand-950">{state.allow.join(', ')}</span>
                </>
              )}
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <EkgCard state={state} admin={admin} onState={setState} />
            <UziCard state={state} />
          </div>

          <EventsCard events={state.events} />
        </>
      )}
    </div>
  )
}
