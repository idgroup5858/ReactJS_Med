import {
  AlertTriangle,
  BedDouble,
  CalendarClock,
  CheckCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  History,
  HeartPulse,
  NotebookPen,
  Pencil,
  Pill,
  Plus,
  Printer,
  Save,
  Send,
  Stethoscope,
  Wand2,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMe } from '@/app/session'
import { AdmitModal } from '@/components/domain/AdmitModal'
import { IcdPicker } from '@/components/domain/IcdPicker'
import { PatientHeader } from '@/components/domain/PatientHeader'
import { PrescriptionForm } from '@/components/domain/PrescriptionForm'
import { VisitPaymentBadge, VisitStatusBadge } from '@/components/domain/StatusBadge'
import { diagnosisText, mainDiagnosis } from '@/components/domain/diagnosis'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { EmptyState, SectionTitle } from '@/components/ui/misc'
import { finishVisit, saveVisit, startVisit, type VisitPatch } from '@/data/actions'
import { useDb } from '@/data/db'
import { addDays, diffDays } from '@/domain/dates'
import { fmtDate, fmtDateLong, shortName } from '@/domain/format'
import type { Diagnosis, Prescription, Visit, Vitals } from '@/domain/types'
import { useLang, useTr } from '@/i18n'
import { runAction, useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'
import { LabFlagList, OrderModal, OrdersList, latestLabFlags } from './orders'
import { RxTable } from './rx'

export default function VisitPage() {
  const { id } = useParams()
  const db = useDb()
  const tr = useTr()
  const visit = db.visits.find((v) => v.id === id)
  if (!visit) return <EmptyState icon={Stethoscope} title={tr('Qabul topilmadi', 'Приём не найден')} action={<Link to="/doctor">{tr('Navbatga qaytish', 'К очереди')}</Link>} />
  return <VisitEditor key={visit.id} visit={visit} />
}

const NORMAL_EXAM_UZ =
  "Umumiy ahvoli qoniqarli. Es-hushi joyida. Teri qoplamalari va ko'rinadigan shilliq qavatlar odatiy rangda, toza. " +
  "O'pkada vezikulyar nafas, xirillashlar yo'q. Yurak tonlari aniq, ritmik. Qorni yumshoq, og'riqsiz. Shishlar yo'q."
const NORMAL_EXAM_RU =
  'Общее состояние удовлетворительное. Сознание ясное. Кожные покровы и видимые слизистые обычной окраски, чистые. ' +
  'В лёгких везикулярное дыхание, хрипов нет. Тоны сердца ясные, ритмичные. Живот мягкий, безболезненный. Отёков нет.'

function bmi(v: Vitals): number | undefined {
  if (!v.weight || !v.height) return undefined
  const m = v.height / 100
  return Math.round((v.weight / (m * m)) * 10) / 10
}

type VitalKey = Exclude<keyof Vitals, 'bp'>
/** son ko'rsatkichlar va ularning yuqori chegarasi (server bilan bir xil — VitalsDto) */
const VITAL_MAX: Record<VitalKey, number> = { pulse: 400, temp: 50, spo2: 100, weight: 700, height: 300 }
const VITAL_KEYS = Object.keys(VITAL_MAX) as VitalKey[]

/** Ko'rsatkichlar yozilayotgan ko'rinishda (matn): "36," / "36." yozish paytida yo'qolmasin. */
type VitalsDraft = Record<keyof Vitals, string>

function toVitalsDraft(v: Vitals | undefined): VitalsDraft {
  const s = (n: number | undefined) => (n == null ? '' : String(n))
  return { bp: v?.bp ?? '', pulse: s(v?.pulse), temp: s(v?.temp), spo2: s(v?.spo2), weight: s(v?.weight), height: s(v?.height) }
}

/** Matndan ko'rsatkichlar ("36,6" ham, "36.6" ham); son emas yoki chegaradan tashqari maydonlar — `bad`. */
function parseVitals(d: VitalsDraft): { vitals: Vitals; bad: VitalKey[] } {
  const vitals: Vitals = {}
  const bad: VitalKey[] = []
  const bp = d.bp.trim()
  if (bp) vitals.bp = bp
  for (const k of VITAL_KEYS) {
    const raw = d[k].trim().replace(',', '.')
    if (!raw) continue
    const n = Number(raw)
    if (Number.isFinite(n) && n >= 0 && n <= VITAL_MAX[k]) vitals[k] = n
    else bad.push(k)
  }
  return { vitals, bad }
}

function Section({ icon: Icon, title, action, children }: { icon: typeof Pill; title: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader icon={Icon} title={title} actions={action} />
      <CardBody>{children}</CardBody>
    </Card>
  )
}

function VisitEditor({ visit }: { visit: Visit }) {
  const tr = useTr()
  const lang = useLang()
  const me = useMe()
  const db = useDb()
  const navigate = useNavigate()
  const patient = db.patients.find((p) => p.id === visit.patientId)
  const doctor = db.staff.find((s) => s.id === visit.doctorId)

  const [complaints, setComplaints] = useState(visit.complaints ?? '')
  const [anamnesis, setAnamnesis] = useState(visit.anamnesis ?? '')
  const [examination, setExamination] = useState(visit.examination ?? '')
  const [vitalsDraft, setVitalsDraft] = useState<VitalsDraft>(() => toVitalsDraft(visit.vitals))
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>(visit.diagnoses ?? [])
  const [recommendations, setRecommendations] = useState(visit.recommendations ?? '')
  const [nextVisitDate, setNextVisitDate] = useState(visit.nextVisitDate ?? '')
  const [dirty, setDirty] = useState(false)
  // har bir tahrirda +1: saqlash davomida yana yozilgan bo'lsa — "saqlanmagan o'zgarishlar bor" belgisi qoladi
  const edits = useRef(0)
  const [editDone, setEditDone] = useState(false)
  const [rxOpen, setRxOpen] = useState(false)
  /** tahrirlanayotgan dori (undefined — yangisi qo'shiladi) */
  const [rxEdit, setRxEdit] = useState<Prescription>()
  const openRx = (rx?: Prescription) => {
    setRxEdit(rx)
    setRxOpen(true)
  }
  const [orderOpen, setOrderOpen] = useState(false)
  const [admitOpen, setAdmitOpen] = useState(false)
  // "Saqlash" (va chop etishdan oldingi saqlash) · yakunlash / "Saqlab yopish" — har biri o'z tugmasida spinner
  const [saving, runSave] = useBusy()
  const [finishing, runFinish] = useBusy()

  const isOwner = me.role === 'doctor' && me.id === visit.doctorId
  const canEdit = isOwner && visit.status !== 'cancelled' && visit.payment !== 'unpaid' && (visit.status !== 'done' || editDone)
  const ro = !canEdit

  // vrach ochganda — qabul avtomatik boshlanadi (so'rov shu qabul uchun bir marta: javob kelguncha effekt qayta ishlashi mumkin)
  const startSent = useRef('')
  useEffect(() => {
    if (!isOwner || visit.status !== 'waiting' || visit.payment === 'unpaid' || startSent.current === visit.id) return
    startSent.current = visit.id
    void runAction(() => startVisit(visit.id))
  }, [isOwner, visit.id, visit.status, visit.payment])

  if (!patient) return <EmptyState icon={Stethoscope} title={tr('Bemor topilmadi', 'Пациент не найден')} />

  const activeStay = db.stays.find((s) => s.patientId === patient.id && s.status === 'active')
  const linkedStay = visit.stayId ? db.stays.find((s) => s.id === visit.stayId) : undefined
  const stayLink = linkedStay ?? activeStay
  const rxList = db.prescriptions.filter((r) => r.visitId === visit.id && !r.stayId)
  const orders = db.orders.filter((o) => o.visitId === visit.id).sort((a, b) => a.no - b.no)
  const history = db.visits
    .filter((v) => v.patientId === patient.id && v.id !== visit.id && v.status === 'done')
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
  const flags = latestLabFlags(db, patient)
  const freeUntil = addDays(visit.date, db.settings.freeFollowUpDays)
  const { vitals, bad: badVitals } = parseVitals(vitalsDraft)
  const b = bmi(vitals)

  const markDirty = () => {
    edits.current += 1
    setDirty(true)
  }
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    markDirty()
  }
  const setVital = (k: keyof Vitals, raw: string) => {
    markDirty()
    setVitalsDraft((cur) => ({ ...cur, [k]: raw }))
  }
  const vitalError = (k: VitalKey) => (badVitals.includes(k) ? `0–${VITAL_MAX[k]}` : undefined)
  /** noto'g'ri ko'rsatkich bilan saqlanmaydi (server ham qabul qilmaydi) — xato `run` oynasida */
  const assertVitals = () => {
    if (badVitals.length) throw new Error(tr("Ko'rsatkichlarda xato bor — qizil maydonlarni tuzating", 'Ошибка в показателях — исправьте поля, отмеченные красным'))
  }

  const patch = (): VisitPatch => ({
    complaints: complaints.trim() || undefined,
    anamnesis: anamnesis.trim() || undefined,
    examination: examination.trim() || undefined,
    vitals,
    diagnoses: diagnoses.filter((d) => d.text.trim()),
    recommendations: recommendations.trim() || undefined,
    nextVisitDate: nextVisitDate || undefined,
  })

  /** Saqlash so'rovi — `runSave` / `runFinish` ichida chaqiriladi (xato bo'lsa keyingi qatorlar bajarilmaydi). */
  const save = async (silent = false) => {
    assertVitals()
    const at = edits.current
    await saveVisit(visit.id, patch())
    // so'rov davomida yana yozilgan bo'lsa — u hali saqlanmagan
    if (edits.current === at) setDirty(false)
    if (!silent) toast(tr('Saqlandi', 'Сохранено'))
  }

  const finish = async () => {
    if (badVitals.length) return void runFinish(assertVitals)
    if (!diagnoses.some((d) => d.text.trim())) {
      const ok = await confirmDialog(tr('Tashxis qo‘yilmagan', 'Диагноз не указан'), tr('Baribir qabulni yakunlaysizmi?', 'Всё равно завершить приём?'), tr('Yakunlash', 'Завершить'))
      if (!ok) return
    }
    await runFinish(async () => {
      assertVitals()
      await finishVisit(visit.id, patch())
      setDirty(false)
      toast(tr('Qabul yakunlandi', 'Приём завершён'))
      navigate('/doctor')
    })
  }

  // chop etish sahifasi ma'lumotni serverdan oladi — saqlanmagan o'zgarishlar avval saqlanadi, keyin ochiladi
  const openPrint = (path: string) => {
    if (!canEdit || !dirty) {
      window.open(path, '_blank')
      return
    }
    if (badVitals.length) return void runSave(assertVitals)
    void runSave(async () => {
      // oyna shu yerda — bosish paytida (birinchi await'dan oldin) ochiladi: saqlash javobidan keyin ochilsa, brauzer
      // uni "popup" deb bloklashi mumkin. Xato bo'lsa — yopiladi.
      const win = window.open('', '_blank')
      if (win) win.document.title = tr('Saqlanmoqda…', 'Сохранение…')
      try {
        await save(true)
      } catch (error) {
        win?.close()
        throw error
      }
      if (win && !win.closed) win.location.href = path
      else window.open(path, '_blank')
    })
  }

  const ta = 'input min-h-[84px] resize-y py-2 leading-relaxed'

  const patientCard = (
    <Card className="overflow-hidden">
      <div className="h-1 bg-brand-gradient" />
      <CardBody>
        <PatientHeader patient={patient} compact />
        {patient.allergies && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>
              <b>{tr('Allergiya', 'Аллергия')}:</b> {patient.allergies}
            </span>
          </div>
        )}
        {activeStay && (
          <Link to={`/stays/${activeStay.id}`} className="mt-3 flex items-center gap-2 rounded-xl bg-sky-soft px-3 py-2 text-sm font-medium text-brand-700 hover:text-brand-900">
            <BedDouble size={16} /> {tr(`Statsionarda (№${activeStay.no})`, `В стационаре (№${activeStay.no})`)}
          </Link>
        )}
      </CardBody>
    </Card>
  )

  return (
    <div className="space-y-4">
      {/* yuqori panel */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full text-sm text-slate-500 sm:w-auto">
          <b className="text-brand-900">№{visit.queueNo}</b> · {fmtDateLong(visit.date, lang)} · {shortName(doctor?.fullName)}
        </div>
        <VisitStatusBadge status={visit.status} />
        <VisitPaymentBadge visit={visit} />
        {visit.followUp && <Badge tone="aqua">{tr("Qayta ko'rik", 'Повторный')}</Badge>}
        {visit.intent === 'inpatient' && !visit.stayId && (
          <Badge tone="violet" icon={BedDouble}>
            {tr('Qabulxona: statsionar uchun', 'Регистратура: для стационара')}
          </Badge>
        )}
        <div className="flex-1" />
        <Button size="sm" variant="ghost" icon={Printer} onClick={() => openPrint(`/print/recipe/${visit.id}`)} disabled={!rxList.length || saving || finishing}>
          {tr('Retsept', 'Рецепт')}
        </Button>
        <Button size="sm" variant="ghost" icon={FileText} onClick={() => openPrint(`/print/visit/${visit.id}`)} disabled={saving || finishing}>
          {tr("Ko'rik xulosasi", 'Заключение')}
        </Button>
        {isOwner && visit.status === 'done' && !editDone && (
          <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditDone(true)}>
            {tr('Tahrirlash', 'Редактировать')}
          </Button>
        )}
      </div>

      {visit.payment === 'unpaid' && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <AlertTriangle size={16} /> {tr("Qabul uchun to'lov qilinmagan — bemor avval kassaga borishi kerak", 'Приём не оплачен — пациенту нужно оплатить в кассе')}
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* telefonda bemor kartochkasi tepada (katta ekranda — o'ng ustunda) */}
        <div className="lg:hidden">{patientCard}</div>

        {/* chap ustun */}
        <div className="min-w-0 space-y-4">
          <Section icon={NotebookPen} title={tr('Shikoyatlar va anamnez', 'Жалобы и анамнез')}>
            <div className="grid gap-4">
              <Field label={tr('Shikoyatlari', 'Жалобы')}>
                <textarea className={ta} readOnly={ro} value={complaints} onChange={(e) => touch(setComplaints)(e.target.value)} placeholder={tr("Bosh og'rig'i, holsizlik...", 'Головная боль, слабость...')} />
              </Field>
              <Field label={tr('Kasallik anamnezi', 'Анамнез заболевания')}>
                <textarea className={ta} readOnly={ro} value={anamnesis} onChange={(e) => touch(setAnamnesis)(e.target.value)} placeholder={tr('Qachondan beri, nima bilan bog‘laydi, oldin davolanganmi...', 'Давность, с чем связывает, лечение ранее...')} />
              </Field>
            </div>
          </Section>

          <Section
            icon={HeartPulse}
            title={tr("Ob'ektiv ko'rik", 'Объективный осмотр')}
            action={
              !ro && (
                <Button size="xs" variant="soft" icon={Wand2} onClick={() => touch(setExamination)(lang === 'ru' ? NORMAL_EXAM_RU : NORMAL_EXAM_UZ)}>
                  {tr('Me’yor shabloni', 'Шаблон нормы')}
                </Button>
              )
            }
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              <Field label={tr('AQB', 'АД')} className="col-span-2 sm:col-span-1">
                <input className="input" readOnly={ro} maxLength={20} value={vitalsDraft.bp} onChange={(e) => setVital('bp', e.target.value)} placeholder="120/80" />
              </Field>
              <Field label={tr('Puls', 'Пульс')} error={vitalError('pulse')}>
                <input className="input" inputMode="numeric" readOnly={ro} aria-invalid={!!vitalError('pulse')} value={vitalsDraft.pulse} onChange={(e) => setVital('pulse', e.target.value)} placeholder="72" />
              </Field>
              <Field label="t °C" error={vitalError('temp')}>
                <input className="input" inputMode="decimal" readOnly={ro} aria-invalid={!!vitalError('temp')} value={vitalsDraft.temp} onChange={(e) => setVital('temp', e.target.value)} placeholder="36.6" />
              </Field>
              <Field label="SpO₂ %" error={vitalError('spo2')}>
                <input className="input" inputMode="numeric" readOnly={ro} aria-invalid={!!vitalError('spo2')} value={vitalsDraft.spo2} onChange={(e) => setVital('spo2', e.target.value)} placeholder="98" />
              </Field>
              <Field label={tr("Vazn, kg", 'Вес, кг')} error={vitalError('weight')}>
                <input className="input" inputMode="decimal" readOnly={ro} aria-invalid={!!vitalError('weight')} value={vitalsDraft.weight} onChange={(e) => setVital('weight', e.target.value)} />
              </Field>
              <Field label={tr("Bo'y, sm", 'Рост, см')} error={vitalError('height')}>
                <input className="input" inputMode="decimal" readOnly={ro} aria-invalid={!!vitalError('height')} value={vitalsDraft.height} onChange={(e) => setVital('height', e.target.value)} />
              </Field>
              <div>
                <span className="label">{tr('TVI', 'ИМТ')}</span>
                <div className="flex h-10 items-center rounded-xl bg-sky-soft px-3 text-sm font-semibold text-brand-800 tabular-nums">
                  {b ?? '—'}
                  {b && <span className="ml-1 text-[11px] font-normal text-slate-500">{b < 18.5 ? '↓' : b >= 30 ? tr('semizlik', 'ожирение') : b >= 25 ? '↑' : 'N'}</span>}
                </div>
              </div>
            </div>
            <Field label={tr("Ko'rik natijasi", 'Данные осмотра')} className="mt-4">
              <textarea className={ta} readOnly={ro} value={examination} onChange={(e) => touch(setExamination)(e.target.value)} />
            </Field>
          </Section>

          <Section icon={ClipboardList} title={tr('Tashxis (MKB-10)', 'Диагноз (МКБ-10)')}>
            <IcdPicker value={diagnoses} onChange={touch(setDiagnoses)} readOnly={ro} />
          </Section>

          <Section
            icon={Pill}
            title={tr('Retsept (ambulator)', 'Рецепт (амбулаторно)')}
            action={
              canEdit && (
                <Button size="sm" variant="soft" icon={Plus} onClick={() => openRx()}>
                  {tr("Dori qo'shish", 'Добавить')}
                </Button>
              )
            }
          >
            <RxTable list={rxList} canEdit={canEdit} onEdit={openRx} />
          </Section>

          <Section
            icon={FlaskConical}
            title={tr("Yo'llanmalar (tahlil, UZI, EKG, fizio)", 'Направления (анализы, УЗИ, ЭКГ, физио)')}
            action={
              canEdit && (
                <Button size="sm" variant="soft" icon={Send} onClick={() => setOrderOpen(true)}>
                  {tr("Yo'llanma berish", 'Направить')}
                </Button>
              )
            }
          >
            <OrdersList orders={orders} />
          </Section>

          <Section icon={CalendarClock} title={tr('Tavsiyalar va keyingi ko‘rik', 'Рекомендации и повторный приём')}>
            <Field label={tr('Tavsiyalar', 'Рекомендации')}>
              <textarea className={ta} readOnly={ro} value={recommendations} onChange={(e) => touch(setRecommendations)(e.target.value)} placeholder={tr('Parhez, rejim, kuzatuv...', 'Диета, режим, наблюдение...')} />
            </Field>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <Field label={tr("Qayta ko'rik sanasi", 'Дата повторного приёма')} className="w-full sm:w-52">
                <input type="date" className="input" readOnly={ro} min={visit.date} value={nextVisitDate} onChange={(e) => touch(setNextVisitDate)(e.target.value)} />
              </Field>
              {!ro &&
                [3, 7, db.settings.freeFollowUpDays].map((d) => (
                  <Button key={d} size="sm" variant="ghost" onClick={() => touch(setNextVisitDate)(addDays(visit.date, d))}>
                    +{d} {tr('kun', 'дн.')}
                  </Button>
                ))}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              {nextVisitDate ? (
                nextVisitDate <= freeUntil ? (
                  <span className="text-brand-700">
                    ✓ {tr(`Bepul qayta ko'rik (${fmtDate(freeUntil)} gacha)`, `Бесплатный повторный приём (до ${fmtDate(freeUntil)})`)}
                  </span>
                ) : (
                  <span className="text-amber-700">
                    {tr(
                      `Pullik bo'ladi — bepul muddat ${fmtDate(freeUntil)} da tugaydi (${diffDays(freeUntil, nextVisitDate)} kun kech)`,
                      `Будет платным — бесплатно до ${fmtDate(freeUntil)} (позже на ${diffDays(freeUntil, nextVisitDate)} дн.)`,
                    )}
                  </span>
                )
              ) : (
                tr(`${db.settings.freeFollowUpDays} kun ichida (${fmtDate(freeUntil)} gacha) qayta ko'rik bepul`, `Повторный приём бесплатно в течение ${db.settings.freeFollowUpDays} дн. (до ${fmtDate(freeUntil)})`)
              )}
            </div>
          </Section>

          {/* harakatlar */}
          {isOwner && (
            <div className="sticky bottom-2 z-10 flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-pop sm:bottom-3 sm:flex-wrap sm:p-3">
              {canEdit && (
                <Button variant="secondary" icon={Save} onClick={() => void runSave(() => save())} loading={saving} disabled={!dirty || finishing}>
                  {tr('Saqlash', 'Сохранить')}
                </Button>
              )}
              {dirty && <span className="hidden text-xs text-amber-600 sm:inline">{tr("Saqlanmagan o'zgarishlar bor", 'Есть несохранённые изменения')}</span>}
              <div className="hidden flex-1 sm:block" />
              {stayLink ? (
                <Button variant="soft" icon={BedDouble} onClick={() => navigate(`/stays/${stayLink.id}`)} aria-label={tr('Statsionar kartasi', 'Карта стационара')}>
                  <span className="hidden sm:inline">{tr('Statsionar kartasi', 'Карта стационара')}</span>
                </Button>
              ) : (
                canEdit && (
                  <Button variant="soft" icon={BedDouble} onClick={() => setAdmitOpen(true)} aria-label={tr('Statsionarga yotqizish', 'Госпитализировать')}>
                    <span className="hidden sm:inline">{tr('Statsionarga yotqizish', 'Госпитализировать')}</span>
                  </Button>
                )
              )}
              {canEdit && visit.status !== 'done' && (
                <Button variant="primary" icon={CheckCheck} onClick={finish} loading={finishing} disabled={saving} className="flex-1 sm:flex-none">
                  {tr('Qabulni yakunlash', 'Завершить приём')}
                </Button>
              )}
              {canEdit && visit.status === 'done' && (
                <Button
                  variant="primary"
                  icon={Save}
                  className="flex-1 sm:flex-none"
                  loading={finishing}
                  disabled={saving}
                  onClick={() =>
                    void runFinish(async () => {
                      const at = edits.current
                      await save()
                      // saqlash davomida yana yozilgan bo'lsa — tahrir rejimi ochiq qoladi (u hali saqlanmagan)
                      if (edits.current === at) setEditDone(false)
                    })
                  }
                >
                  {tr('Saqlab yopish', 'Сохранить и закрыть')}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* o'ng ustun */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20">
          <div className="hidden lg:block">{patientCard}</div>

          <Card>
            <CardHeader icon={History} title={tr("Oldingi ko'riklar", 'Предыдущие приёмы')} />
            <CardBody className="py-2">
              {!history.length ? (
                <div className="py-3 text-sm text-slate-400">{tr('Birinchi murojaat', 'Первичное обращение')}</div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {history.map((h) => {
                    const d = mainDiagnosis(h.diagnoses)
                    const doc = db.staff.find((s) => s.id === h.doctorId)
                    return (
                      <li key={h.id} className="py-2">
                        <Link to={`/doctor/visit/${h.id}`} className="block hover:text-brand-700">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="tabular-nums">{fmtDate(h.date)}</span>
                            <span className="truncate">{shortName(doc?.fullName)}</span>
                          </div>
                          <div className="truncate text-sm text-slate-700">{d ? diagnosisText(d) : tr('tashxissiz', 'без диагноза')}</div>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon={FlaskConical} title={tr("Tahlillar: me'yordan chetga chiqish", 'Анализы: отклонения')} />
            <CardBody className="py-2">
              <LabFlagList flags={flags} />
            </CardBody>
          </Card>

          <SectionTitle className="px-1 text-xs text-slate-400">
            {tr('Bemor kartasi', 'Карта пациента')}: <Link className="text-brand-600 hover:underline" to={`/patients/${patient.id}`}>№{patient.cardNo}</Link>
          </SectionTitle>
        </aside>
      </div>

      <PrescriptionForm open={rxOpen} onClose={() => setRxOpen(false)} patientId={patient.id} visitId={visit.id} edit={rxEdit} />
      <OrderModal open={orderOpen} onClose={() => setOrderOpen(false)} patientId={patient.id} visitId={visit.id} stayId={activeStay?.id} />
      {admitOpen && (
        <AdmitModal
          open
          mode="admit"
          onClose={() => setAdmitOpen(false)}
          patientId={patient.id}
          visitId={visit.id}
          initialDiagnosis={diagnoses.filter((d) => d.text.trim())}
          onDone={(stayId) =>
            // yotqizildi — qabul yakunlanadi, keyin statsionar kartasiga (xato bo'lsa — shu sahifada qoladi;
            // ko'rsatkichlarda xato bo'lsa — qabul yakunlanmaydi, vrach tuzatib "Yakunlash" ni bosadi)
            void runFinish(async () => {
              assertVitals()
              await finishVisit(visit.id, patch())
              navigate(`/stays/${stayId}`)
            })
          }
        />
      )}
    </div>
  )
}
