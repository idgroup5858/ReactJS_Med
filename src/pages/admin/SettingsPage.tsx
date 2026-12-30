import { BadgePercent, Building2, Database, HandCoins, HandHeart, Plus, RotateCcw, Save, ScanFace, Server, Settings, Trash2, TriangleAlert, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { http } from '@/api/http'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { cx } from '@/components/ui/cx'
import { InfoRow, PageHeader } from '@/components/ui/misc'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { cleanPercents, updateSettings } from '@/data/actions'
import { getDb, resetDb, useDb } from '@/data/db'
import { DEFAULT_REFERRAL_PERCENT } from '@/domain/clinic'
import { fmtMoney } from '@/domain/format'
import { DEFAULT_MAX_DISCOUNT } from '@/domain/payments'
import type { LoginInfo } from '@/domain/api'
import type { SettingsPatch } from '@/domain/inputs'
import type { ClinicSettings } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'
import { FaceIdCard } from './FaceIdCard'
import { parsePercentDraft, sameDraft, toPercentDraft, type PercentDraft } from './shared/percentDraft'
import { ReferralPercentsGrid } from './shared/ReferralPercentsGrid'
import { Switch } from './shared/Switch'

const digits = (s: string) => s.replace(/\D/g, '')

function MoneyField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const tr = useTr()
  return (
    <div className="relative">
      <input className="input pr-14 text-right font-semibold tabular-nums" inputMode="numeric" value={fmtMoney(value)} onChange={(e) => onChange(Number(digits(e.target.value) || 0))} />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">{tr("so'm", 'сум')}</span>
    </div>
  )
}

/** "12" / "12,5" / "12." → son (0–100); bo'sh, ikki ajratkich, 100 dan katta — `undefined` (xato). */
function parsePercent(raw: string): number | undefined {
  const t = raw.trim().replace(',', '.')
  if (!/^\d+(\.\d*)?$/.test(t)) return undefined
  const n = Number(t)
  return n >= 0 && n <= 100 ? n : undefined
}

/**
 * Foiz (kasr bo'lishi mumkin): yozilayotganda matn holida turadi — "12," / "12." yozish paytida yo'qolmaydi;
 * maydondan chiqqanda son ko'rinishiga qaytadi. Noto'g'ri matn jimgina 0 / 100 ga aylanmaydi: maydon qizil bo'ladi,
 * forma oxirgi to'g'ri qiymatni saqlaydi va saqlash to'xtatiladi ([onBad]).
 */
function PercentInput({ value, onChange, onBad }: { value: number; onChange: (v: number) => void; onBad: (bad: boolean) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const bad = draft !== null && parsePercent(draft) === undefined
  return (
    <div className="relative">
      <input
        className="input pr-8 text-right font-semibold tabular-nums"
        inputMode="decimal"
        aria-invalid={bad}
        value={draft ?? String(value)}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.,]/g, '')
          setDraft(raw)
          const v = parsePercent(raw)
          onBad(v === undefined)
          if (v !== undefined) onChange(v)
        }}
        onBlur={() => {
          if (!bad) setDraft(null)
        }}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">%</span>
    </div>
  )
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const TABS = ['clinic', 'reception', 'share', 'massage', 'faceid', 'system'] as const
type TabId = (typeof TABS)[number]

/** Tablar va ulardagi maydonlar (o'zgarish nuqtasi uchun). */
const TAB_KEYS: Record<TabId, (keyof ClinicSettings)[]> = {
  clinic: ['name', 'phone', 'legalName', 'address', 'chiefDoctor'],
  reception: ['freeFollowUpDays', 'defaultConsultPrice', 'maxDiscountPercent', 'autoCashier'],
  share: ['defaultSharePercent', 'defaultStayPercent', 'defaultReferralPercent'],
  massage: ['massageUnitPrice', 'massageMinutes'],
  faceid: ['faceIdRequired'],
  system: [],
}

function SettingsForm({ settings, demo }: { settings: ClinicSettings; demo: boolean }) {
  const tr = useTr()
  const db = useDb()
  // forma qaysi server qiymatlaridan boshlangan: o'zgarishlar shunga nisbatan (saqlashda — faqat o'zgartirilganlari)
  const [base, setBase] = useState(settings)
  const [form, setForm] = useState<ClinicSettings>(() => structuredClone(settings))
  const baseRef = useMemo(() => toPercentDraft(base.referralPercents), [base])
  const [refDraft, setRefDraft] = useState<PercentDraft>(baseRef)
  const refParsed = parsePercentDraft(refDraft)
  const refDefault = form.defaultReferralPercent ?? DEFAULT_REFERRAL_PERCENT
  const stayDefault = form.defaultStayPercent ?? 0
  const set = <K extends keyof ClinicSettings>(k: K, v: ClinicSettings[K]) => setForm((f) => ({ ...f, [k]: v }))
  // FaceID: hech qachon yoqilmagan bo'lsa (maydon yo'q), yoqib-o'chirish "o'zgarish" bo'lib qolmasin
  const setFaceId = (on: boolean) =>
    setForm((f) => {
      const { faceIdRequired: _, ...rest } = f
      return on || base.faceIdRequired !== undefined ? { ...rest, faceIdRequired: on } : rest
    })
  // kassaga avtomatik o'tish: standart — yoqiq; hech qachon o'zgartirilmagan bo'lsa (maydon yo'q), qayta yoqish "o'zgarish" emas
  const autoCashier = form.autoCashier !== false
  const setAutoCashier = (on: boolean) =>
    setForm((f) => {
      const { autoCashier: _, ...rest } = f
      return !on || base.autoCashier !== undefined ? { ...rest, autoCashier: on } : rest
    })
  const dirty = !sameJson(form, base) || !sameDraft(refDraft, baseRef)
  const nameMissing = !form.name.trim()
  // saqlash va demo ma'lumotlarni qayta yaratish — alohida holat (har biri o'z tugmasida)
  const [saving, runSave] = useBusy()
  const [resetting, runReset] = useBusy()

  // foiz maydonlaridagi noto'g'ri matn (maydon → xato bormi); "Bekor qilish" da maydonlar qayta ochiladi (`inputsKey`)
  const [badPct, setBadPct] = useState<Record<string, boolean>>({})
  const [inputsKey, setInputsKey] = useState(0)
  const pctBad = Object.values(badPct).some(Boolean)
  const markBad = (field: string) => (bad: boolean) => setBadPct((cur) => (cur[field] === bad ? cur : { ...cur, [field]: bad }))

  // tab — manzilda (?tab=), sahifa yangilansa ham o'sha tab ochiladi. Yopiq tablar ham joyida turadi (faqat
  // yashiriladi): yozilayotgan foiz matni va xato belgisi tab almashganda yo'qolmaydi
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab: TabId = (TABS as readonly string[]).includes(rawTab ?? '') ? (rawTab as TabId) : 'clinic'
  const setTab = (t: TabId) => {
    const next = new URLSearchParams(params)
    next.set('tab', t)
    setParams(next, { replace: true })
  }
  const show = (t: TabId) => (tab === t ? undefined : 'hidden')
  const tabChanged = (t: TabId) => TAB_KEYS[t].some((k) => !sameJson(form[k], base[k]))
  const shareBad = !!badPct.share || !!badPct.stay || !!badPct.referral || refParsed.bad.length > 0
  const dot = (t: TabId, bad = false, extraChanged = false): TabItem<TabId>['dot'] => (bad ? 'rose' : tabChanged(t) || extraChanged ? 'amber' : undefined)
  const tabItems: TabItem<TabId>[] = [
    { id: 'clinic', label: tr('Klinika', 'Клиника'), icon: Building2, dot: dot('clinic', nameMissing) },
    { id: 'reception', label: tr('Qabulxona va kassa', 'Регистратура и касса'), icon: Wallet, dot: dot('reception') },
    { id: 'share', label: tr('Vrach ulushi', 'Доля врача'), icon: HandCoins, dot: dot('share', shareBad, !sameDraft(refDraft, baseRef)) },
    { id: 'massage', label: tr('Massaj', 'Массаж'), icon: HandHeart, dot: dot('massage') },
    { id: 'faceid', label: 'FaceID', icon: ScanFace, dot: dot('faceid') },
    { id: 'system', label: tr('Tizim', 'Система'), icon: Server },
  ]

  const restart = (next: ClinicSettings) => {
    setBase(next)
    setForm(structuredClone(next))
    setRefDraft(toPercentDraft(next.referralPercents))
  }
  const cancel = () => {
    restart(settings)
    setBadPct({})
    setInputsKey((k) => k + 1)
  }
  // serverdagi sozlamalar o'zgardi (boshqa admin / boshqa tab): forma tahrirlanmagan bo'lsa — yangilariga o'tadi,
  // tahrirlanayotgan bo'lsa — yozilgani qoladi (saqlashda faqat shu formada o'zgartirilgan maydonlar yuboriladi)
  if (settings !== base && !dirty) restart(settings)
  const changedElsewhere = dirty && !sameJson(settings, base)

  const save = () => {
    if (nameMissing) return
    if (pctBad) {
      setTab('share')
      alertError(tr("Ulush foizi 0 dan 100 gacha son bo'lsin — qizil maydonni tuzating", 'Процент доли — число от 0 до 100: исправьте поле, отмеченное красным'))
      return
    }
    if (refParsed.bad.length) {
      setTab('share')
      alertError(tr("Yo'llanma foizi 0 dan 100 gacha bo'lsin", 'Процент за направление — от 0 до 100'))
      return
    }
    const minutes = form.massageMinutes.filter((m) => m.units > 0 && m.minutes > 0).sort((a, b) => a.units - b.units)
    const next: SettingsPatch = {
      ...form,
      name: form.name.trim(),
      legalName: form.legalName.trim(),
      freeFollowUpDays: Math.max(0, Math.round(form.freeFollowUpDays)),
      defaultSharePercent: Math.min(100, Math.max(0, form.defaultSharePercent)),
      defaultStayPercent: Math.min(100, Math.max(0, stayDefault)),
      defaultReferralPercent: Math.min(100, Math.max(0, refDefault)),
      maxDiscountPercent: Math.min(100, Math.max(0, Math.round(form.maxDiscountPercent ?? DEFAULT_MAX_DISCOUNT))),
      massageMinutes: minutes,
    }
    // faqat shu formada o'zgartirilgan maydonlar: shu orada boshqa admin saqlagani ustidan yozilmaydi, tegilmagan
    // ixtiyoriy maydon (masalan, chegirma chegarasi) standart qiymat bilan to'ldirilib qolmaydi
    const changed: Record<string, unknown> = {}
    for (const k of Object.keys(next) as (keyof ClinicSettings)[]) if (k !== 'referralPercents' && !sameJson(form[k], base[k])) changed[k] = next[k]
    if (!sameDraft(refDraft, baseRef)) changed.referralPercents = cleanPercents(refParsed.percents)
    if (!Object.keys(changed).length) return restart(settings)
    const sent = form
    const sentRef = refDraft
    void runSave(async () => {
      await updateSettings(changed as SettingsPatch)
      const fresh = getDb().settings
      const freshRef = toPercentDraft(fresh.referralPercents)
      setBase(fresh)
      // forma serverdagi qiymatlarga o'tadi; faqat saqlash davomida yana o'zgartirilgan maydonlar yozilgancha qoladi —
      // aks holda boshqa admin o'zgartirgan maydondagi eski qiymat keyingi saqlashda "o'zgarish" bo'lib ketardi
      setForm((cur) => {
        if (cur === sent) return structuredClone(fresh)
        const out = structuredClone(fresh) as unknown as Record<string, unknown>
        for (const k of Object.keys(cur) as (keyof ClinicSettings)[]) if (!sameJson(cur[k], sent[k])) out[k] = cur[k]
        return out as unknown as ClinicSettings
      })
      setRefDraft((cur) => {
        if (cur === sentRef) return freshRef
        const out: PercentDraft = { ...freshRef }
        for (const c of new Set([...Object.keys(cur), ...Object.keys(sentRef)])) {
          if ((cur[c] ?? '') !== (sentRef[c] ?? '')) {
            if (cur[c] === undefined) delete out[c]
            else out[c] = cur[c]
          }
        }
        return out
      })
      toast(tr('Sozlamalar saqlandi', 'Настройки сохранены'))
    })
  }

  const reset = async () => {
    const ok = await confirmDialog(
      tr("Demo ma'lumotlar qayta yaratilsinmi?", 'Пересоздать демо-данные?'),
      tr(
        "Barcha bemorlar, qabullar, to'lovlar, statsionar va o'zgartirilgan narxlar o'chib, boshlang'ich test ma'lumotlari qayta yaratiladi. Bu amalni qaytarib bo'lmaydi.",
        'Все пациенты, приёмы, оплаты, стационар и изменённые цены будут удалены, тестовые данные создадутся заново. Действие необратимо.',
      ),
      tr('Ha, qayta yaratish', 'Да, пересоздать'),
      true,
    )
    if (!ok) return
    // faqat demo rejimida (server: DEMO=1) — aks holda server matni bilan oyna chiqadi
    await runReset(async () => {
      await resetDb()
      toast(tr("Demo ma'lumotlar qayta yaratildi", 'Демо-данные пересозданы'))
    })
  }

  return (
    <div>
      <PageHeader
        icon={Settings}
        title={tr('Sozlamalar', 'Настройки')}
        subtitle={tr('Klinika rekvizitlari, qoidalar va tizim', 'Реквизиты клиники, правила и система')}
        actions={
          <>
            {dirty && (
              <Button variant="ghost" icon={RotateCcw} onClick={cancel}>
                {tr('Bekor qilish', 'Отменить')}
              </Button>
            )}
            <Button variant="primary" icon={Save} disabled={!dirty || nameMissing} loading={saving} onClick={save}>
              {tr('Saqlash', 'Сохранить')}
            </Button>
          </>
        }
      />

      {dirty && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] font-medium text-amber-800">
          {tr("Saqlanmagan o'zgarishlar bor", 'Есть несохранённые изменения')}
          {changedElsewhere &&
            ` — ${tr(
              "sozlamalar boshqa joyda ham o'zgartirildi: saqlasangiz, faqat siz o'zgartirgan maydonlar yoziladi",
              'настройки изменены и в другом месте: при сохранении запишутся только изменённые вами поля',
            )}`}
        </div>
      )}

      <Tabs className="mb-5" items={tabItems} value={tab} onChange={setTab} />

      <div className="max-w-4xl">
        <Card className={show('clinic')}>
          <CardHeader band icon={Building2} title={tr('Klinika', 'Клиника')} subtitle={tr('Chek, blanka va hujjatlar sarlavhasida chiqadi', 'Выводится в чеках, бланках и документах')} />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label={tr('Nomi', 'Название')} required error={nameMissing ? tr('Nomini kiriting', 'Введите название') : undefined}>
              <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field label={tr('Telefon', 'Телефон')}>
              <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </Field>
            <Field className="sm:col-span-2" label={tr('Yuridik nomi (blanka sarlavhasi)', 'Юридическое название (шапка бланка)')}>
              <input className="input" value={form.legalName} onChange={(e) => set('legalName', e.target.value)} />
            </Field>
            <Field className="sm:col-span-2" label={tr('Manzil', 'Адрес')}>
              <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
            <Field label={tr('Bosh shifokor', 'Главный врач')} hint={tr("Ko'chirma va blankalarda imzo uchun", 'Для подписи в выписках и бланках')}>
              <input className="input" value={form.chiefDoctor} onChange={(e) => set('chiefDoctor', e.target.value)} />
            </Field>
          </CardBody>
        </Card>

        <Card className={show('reception')}>
          <CardHeader
            band
            icon={Wallet}
            title={tr('Qabulxona va kassa', 'Регистратура и касса')}
            subtitle={tr("Ko'rik narxi, qayta ko'rik, chegirma va kassaga o'tish", 'Цена приёма, повторный приём, скидка и переход в кассу')}
          />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("Bepul qayta ko'rik, kun", 'Бесплатный повторный приём, дней')}>
              <input
                className="input tabular-nums"
                inputMode="numeric"
                value={String(form.freeFollowUpDays)}
                onChange={(e) => set('freeFollowUpDays', Number(digits(e.target.value) || 0))}
              />
            </Field>
            <Field label={tr("Standart ko'rik narxi", 'Стандартная цена приёма')}>
              <MoneyField value={form.defaultConsultPrice} onChange={(v) => set('defaultConsultPrice', v)} />
            </Field>
            <div className="rounded-xl bg-sky-soft px-4 py-3 text-[13px] text-slate-600 sm:col-span-2">
              {form.freeFollowUpDays > 0
                ? tr(
                    `Shu vrachga oxirgi pullik ko'rikdan keyin 1–${form.freeFollowUpDays}-kun ichida qayta ko'rik bepul, ${form.freeFollowUpDays + 1}-kundan boshlab pullik.`,
                    `Повторный приём у того же врача в течение 1–${form.freeFollowUpDays} дней после платного — бесплатно, с ${form.freeFollowUpDays + 1}-го дня — платно.`,
                  )
                : tr("Qayta ko'rik har doim pullik.", 'Повторный приём всегда платный.')}{' '}
              {tr("Vrach o'z narxi kiritilmagan bo'lsa — standart narx olinadi.", 'Если у врача нет своей цены — берётся стандартная.')}
            </div>
            <Field label={tr('Kassir chegirmasi chegarasi, %', 'Предел скидки кассира, %')}>
              <div className="relative">
                <input
                  className="input pr-8 text-right font-semibold tabular-nums"
                  inputMode="numeric"
                  value={String(form.maxDiscountPercent ?? DEFAULT_MAX_DISCOUNT)}
                  onChange={(e) => set('maxDiscountPercent', Math.min(100, Number(digits(e.target.value) || 0)))}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">%</span>
              </div>
            </Field>
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-100 bg-amber-50/60 px-3.5 py-2.5 text-[12.5px] text-slate-600">
              <BadgePercent size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                {tr(
                  "Qabulxona kassada shu foizgacha chegirma bera oladi, sababi majburiy. Administrator uchun chegara yo'q.",
                  'Регистратура может дать скидку до этого процента, причина обязательна. Для администратора без ограничений.',
                )}
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 px-3.5 py-3 sm:col-span-2">
              <Wallet size={18} className="mt-0.5 shrink-0 text-brand-600" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-brand-900">{tr("Ro'yxatga olgach — kassaga avtomatik o'tish", 'После записи — автоматически в кассу')}</div>
                <div className="mt-0.5 text-[12.5px] text-slate-500">
                  {autoCashier
                    ? tr(
                        "Qabulxonada «Ro'yxatga olish» bosilganda to'lov bo'lsa — kassa shu bemor bilan ochiladi, to'langach qabulxonaga qaytadi. Qabulxona va kassa bitta xodim bo'lsa.",
                        'После «Записать» при наличии оплаты открывается касса с этим пациентом, после оплаты — возврат в регистратуру. Если регистратура и касса — один сотрудник.',
                      )
                    : tr(
                        "O'chiq: qabulxona ro'yxatga olgach keyingi bemorga o'tadi, to'lovni kassadagi kassir oladi. Kassada alohida kassir o'tirsa.",
                        'Выключено: после записи регистратура переходит к следующему пациенту, оплату принимает кассир. Если в кассе отдельный кассир.',
                      )}
                </div>
              </div>
              <Switch checked={autoCashier} onChange={setAutoCashier} />
            </div>
          </CardBody>
        </Card>

        <Card className={show('share')}>
          <CardHeader
            band
            icon={HandCoins}
            title={tr('Vrach ulushi', 'Доля врача')}
            subtitle={tr("Kassaga tushgan to'lovdan foiz — standartlar (har bir vrachga alohida — Xodimlar bo'limida)", 'Процент от поступившей оплаты — стандарты (индивидуально — в разделе «Сотрудники»)')}
          />
          <CardBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                label={tr('Xizmat ulushi, %', 'Доля за услуги, %')}
                hint={tr("O'zi qabul qilgan, bajargan", 'Свой приём, выполнение')}
                error={badPct.share ? tr("0 dan 100 gacha son", 'Число от 0 до 100') : undefined}
              >
                <PercentInput key={`share-${inputsKey}`} value={form.defaultSharePercent} onChange={(v) => set('defaultSharePercent', v)} onBad={markBad('share')} />
              </Field>
              <Field
                label={tr('Palata ulushi, %', 'Доля за палату, %')}
                hint={tr("O'zi yotqizgan bemorning palata pulidan", 'С оплаты палаты своего пациента')}
                error={badPct.stay ? tr("0 dan 100 gacha son", 'Число от 0 до 100') : undefined}
              >
                <PercentInput key={`stay-${inputsKey}`} value={stayDefault} onChange={(v) => set('defaultStayPercent', v)} onBad={markBad('stay')} />
              </Field>
              <Field
                label={tr("Yo'llanma ulushi — umumiy, %", 'Доля за направление — общая, %')}
                hint={tr("Toifaga alohida foiz qo'yilmagan bo'lsa", 'Если для категории не задан свой процент')}
                error={badPct.referral ? tr("0 dan 100 gacha son", 'Число от 0 до 100') : undefined}
              >
                <PercentInput key={`referral-${inputsKey}`} value={refDefault} onChange={(v) => set('defaultReferralPercent', v)} onBad={markBad('referral')} />
              </Field>
            </div>
            <div>
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-[13px] font-semibold text-brand-900">{tr("Yo'llanma ulushi — toifalar bo'yicha", 'Доля за направление — по категориям')}</span>
                <span className="text-[11.5px] text-slate-400">{tr(`Bo'sh — umumiy (${refDefault}%)`, `Пусто — общая (${refDefault}%)`)}</span>
              </div>
              <div className="rounded-xl border border-slate-200 p-2">
                <ReferralPercentsGrid value={refDraft} onChange={setRefDraft} standardOf={() => refDefault} bad={refParsed.bad} />
              </div>
              {refParsed.bad.length > 0 && <div className="mt-1.5 text-xs text-rose-600">{tr("Foiz 0 dan 100 gacha bo'lsin", 'Процент от 0 до 100')}</div>}
            </div>
            <div className="flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50/60 px-3.5 py-2.5 text-[12.5px] text-slate-600">
              <HandCoins size={16} className="mt-0.5 shrink-0 text-brand-600" />
              <div>
                {tr(
                  `Vrachga yoziladi: o'z qabuli va bajargan tekshiruvidan — ${form.defaultSharePercent}%, o'zi yotqizgan bemorning palata pulidan — ${stayDefault}%, boshqa xizmatga yo'llaganidan — shu xizmat toifasining foizi. UZI/EKG vrachi va laborantga — bajargan tekshiruvidan ${form.defaultSharePercent}%. Oylik — shu ulushlar yig'indisi.`,
                  `Врачу начисляется: со своего приёма и выполненного исследования — ${form.defaultSharePercent}%, с оплаты палаты своего пациента — ${stayDefault}%, с направления на другие услуги — процент категории этой услуги. Врачу УЗИ/ЭКГ и лаборанту — ${form.defaultSharePercent}% с выполненного исследования. Зарплата — сумма этих долей.`,
                )}{' '}
                <Link to="/admin/payroll" className="font-semibold text-brand-600 hover:text-brand-800">
                  {tr('Ulush va oylik', 'Доля и зарплата')} →
                </Link>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card className={show('massage')}>
          <CardHeader band icon={HandHeart} title={tr('Massaj', 'Массаж')} subtitle={tr('Birlik narxi va davomiyligi (preyskurant jadvali)', 'Цена единицы и длительность (таблица прейскуранта)')} />
          <CardBody>
            <Field className="mb-4 max-w-56" label={tr('1 birlik narxi', 'Цена 1 единицы')}>
              <MoneyField value={form.massageUnitPrice} onChange={(v) => set('massageUnitPrice', v)} />
            </Field>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Birlik', 'Единиц')}</th>
                    <th>{tr('Daqiqa', 'Минут')}</th>
                    <th className="text-right">{tr('1 seans narxi', 'Цена 1 сеанса')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {form.massageMinutes.map((m, i) => (
                    <tr key={i}>
                      <td>
                        <input
                          className="input input-sm w-20 tabular-nums"
                          inputMode="numeric"
                          value={m.units || ''}
                          onChange={(e) => set('massageMinutes', form.massageMinutes.map((x, j) => (j === i ? { ...x, units: Number(digits(e.target.value) || 0) } : x)))}
                        />
                      </td>
                      <td>
                        <input
                          className="input input-sm w-20 tabular-nums"
                          inputMode="numeric"
                          value={m.minutes || ''}
                          onChange={(e) => set('massageMinutes', form.massageMinutes.map((x, j) => (j === i ? { ...x, minutes: Number(digits(e.target.value) || 0) } : x)))}
                        />
                      </td>
                      <td className="text-right font-medium text-slate-700 tabular-nums">{fmtMoney(m.units * form.massageUnitPrice)}</td>
                      <td className="text-right">
                        <Button
                          size="xs"
                          variant="ghost"
                          icon={Trash2}
                          className="hover:text-rose-600"
                          title={tr("O'chirish", 'Удалить')}
                          onClick={() => set('massageMinutes', form.massageMinutes.filter((_, j) => j !== i))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button
              className="mt-3"
              size="sm"
              variant="soft"
              icon={Plus}
              onClick={() => {
                const last = form.massageMinutes[form.massageMinutes.length - 1]
                set('massageMinutes', [...form.massageMinutes, { units: (last?.units ?? 0) + 1, minutes: (last?.minutes ?? 0) + 5 }])
              }}
            >
              {tr("Qator qo'shish", 'Добавить строку')}
            </Button>
          </CardBody>
        </Card>

        <div className={show('faceid')}>
          <FaceIdCard enabled={!!form.faceIdRequired} onChange={setFaceId} />
        </div>

        <div className={cx('space-y-5', show('system'))}>
          <Card>
            <CardHeader icon={Server} title={tr('Tizim', 'Система')} />
            <CardBody>
              <InfoRow label={tr('Versiya', 'Версия')}>0.2 — {tr('server bilan (sinov)', 'с сервером (тест)')}</InfoRow>
              <InfoRow label={tr("Ma'lumotlar", 'Данные')}>{tr('Server (PostgreSQL)', 'Сервер (PostgreSQL)')}</InfoRow>
              <InfoRow label={tr('Bemorlar / qabullar', 'Пациенты / приёмы')}>
                {db.patients.length} / {db.visits.length}
              </InfoRow>
              <InfoRow label={tr("Yo'llanmalar / to'lovlar", 'Направления / оплаты')}>
                {db.orders.length} / {db.payments.length}
              </InfoRow>
              <InfoRow label={tr('Statsionar yozuvlari', 'Записи стационара')}>{db.stays.length}</InfoRow>
              <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-sky-soft px-3.5 py-2.5 text-[12.5px] text-slate-600">
                <Database size={16} className="mt-0.5 shrink-0 text-brand-600" />
                {tr(
                  "NestJS_Med backend — ma'lumotlar serverdagi bazada saqlanadi, barcha kompyuterlar bitta bazada ishlaydi.",
                  'Backend NestJS_Med — данные хранятся в базе на сервере, все компьютеры работают с одной базой.',
                )}
              </div>
            </CardBody>
          </Card>

          {demo && (
            <Card className="border-rose-200">
              <CardHeader icon={TriangleAlert} title={tr('Xavfli amallar', 'Опасные действия')} className="border-rose-100" />
              <CardBody className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1 text-[13px] text-slate-600">
                  {tr(
                    "Test ma'lumotlarini boshlang'ich holatga qaytarish: barcha kiritilganlar o'chadi va demo ma'lumotlar qayta yaratiladi.",
                    'Сброс тестовых данных: всё введённое удалится, демо-данные создадутся заново.',
                  )}
                </div>
                <Button variant="danger" icon={RotateCcw} loading={resetting} onClick={reset}>
                  {tr("Demo ma'lumotlarni qayta yaratish", 'Пересоздать демо-данные')}
                </Button>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

/** Server demo rejimidami (`DEMO=1`) — "Demo ma'lumotlarni qayta yaratish" faqat shunda ko'rinadi. */
function useDemoMode(): boolean {
  const [demo, setDemo] = useState(false)
  useEffect(() => {
    let alive = true
    http
      .get<LoginInfo>('/auth/login-info')
      .then((info) => alive && setDemo(info.demo))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  return demo
}

export default function SettingsPage() {
  const db = useDb()
  const demo = useDemoMode()
  // demo qayta yaratilganda (boshqa baza) forma boshidan ochiladi; oddiy o'zgarishlarni forma o'zi kuzatadi
  return <SettingsForm key={db.seed} settings={db.settings} demo={demo} />
}
