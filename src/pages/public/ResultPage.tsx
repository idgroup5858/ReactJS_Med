import { CalendarCheck2, Clock, FileSearch, Loader2, Phone, ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { http } from '@/api/http'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { EMPTY_DB } from '@/data/db'
import type { PublicResults } from '@/domain/api'
import { registerCategories } from '@/domain/categories'
import { fmtDateTime, patientShort, staffName } from '@/domain/format'
import { categoryLabel } from '@/domain/labels'
import type { Db, Order } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { ProtocolView } from '@/pages/diagnostics/ProtocolView'
import { isLabCategory, orderLabTest, orderTemplates } from '@/pages/lab/labUtil'
import { LabResultsTable } from '@/pages/lab/LabResultsView'
import logoWide from '@/assets/logo-wide.png'

/**
 * Ochiq natija sahifasi (blankadagi QR-kod): natija haqiqiyligini tekshirish. Shaxsiy ma'lumot minimal —
 * "Karimov B." va tug'ilgan yili. `/r/:ids` — vergul bilan bir nechta buyurtma. Sessiya yo'q — ma'lumot tokensiz
 * so'rov bilan olinadi (`GET /api/public/results/:ids`, faqat shu buyurtmalar va ularga kerakli katalog).
 */
export default function ResultPage() {
  const { id = '' } = useParams()
  const tr = useTr()
  const loc = useLoc()
  // javob qaysi havolaniki (boshqa havolaga o'tilsa — yangisi kelguncha yuklanmoqda); db: null — so'rov xatosi
  const [loaded, setLoaded] = useState<{ id: string; db: Db | null }>()

  useEffect(() => {
    let alive = true
    http
      .get<PublicResults>('/public/results/' + encodeURIComponent(id), null)
      .then((res) => {
        if (!alive) return
        // categoryLabel qo'shilgan toifa nomini shu ro'yxatdan oladi
        registerCategories(res.db.categories)
        setLoaded({ id, db: { ...EMPTY_DB, ...res.db, settings: { ...EMPTY_DB.settings, ...res.settings } } })
      })
      .catch((e: unknown) => {
        console.warn(e)
        if (alive) setLoaded({ id, db: null })
      })
    return () => {
      alive = false
    }
  }, [id])

  const current = loaded?.id === id ? loaded : undefined
  const loading = !current
  const db = current?.db ?? EMPTY_DB
  const orders = id
    .split(',')
    .map((x) => db.orders.find((o) => o.id === x))
    .filter((o): o is Order => !!o && o.status !== 'cancelled')
  const patient = orders[0] && db.patients.find((p) => p.id === orders[0].patientId)
  const list = patient ? orders.filter((o) => o.patientId === patient.id) : []
  const s = db.settings

  return (
    <div className="min-h-screen bg-page">
      <div className="bg-brand-gradient px-4 pt-4 pb-16 text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="rounded-xl bg-white px-2.5 py-1.5 shadow-sm">
            <img src={logoWide} alt="Vita Med" className="h-8 w-auto" />
          </div>
          <div className="flex-1" />
          <div className="rounded-xl bg-white/95 p-0.5">
            <LanguageSwitcher />
          </div>
        </div>
        <div className="mx-auto mt-5 max-w-xl">
          <div className="text-[13px] font-medium text-white/80">{s.legalName}</div>
          <div className="mt-0.5 text-xl font-bold tracking-tight">{tr('Tekshiruv natijasi', 'Результат исследования')}</div>
        </div>
      </div>

      <div className="mx-auto -mt-12 max-w-xl space-y-3 px-3 pb-10">
        {loading ? (
          <div className="card flex flex-col items-center px-6 py-10 text-center">
            <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-sky-soft text-brand-500">
              <Loader2 size={26} className="animate-spin" />
            </div>
            <div className="font-semibold text-brand-950">{tr('Natija yuklanmoqda…', 'Загрузка результата…')}</div>
          </div>
        ) : !patient || !list.length ? (
          <div className="card flex flex-col items-center px-6 py-10 text-center">
            <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-sky-soft text-brand-500">
              <FileSearch size={26} />
            </div>
            <div className="font-semibold text-brand-950">{tr('Natija topilmadi', 'Результат не найден')}</div>
            <div className="mt-1 text-sm text-slate-500">{tr("Havola noto'g'ri yoki natija o'chirilgan. Klinikaga murojaat qiling.", 'Ссылка неверна или результат удалён. Обратитесь в клинику.')}</div>
          </div>
        ) : (
          <>
            <div className="card p-4">
              <div className="flex items-center gap-3">
                <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-aqua-50 text-aqua-600 ring-1 ring-aqua-200">
                  <ShieldCheck size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-brand-950">{tr('Natija haqiqiy', 'Результат подлинный')}</div>
                  <div className="text-xs text-slate-500">{tr('Klinika tizimida tasdiqlangan', 'Подтверждён в системе клиники')}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-sm">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <UserRound size={15} className="text-brand-500" /> {patientShort(patient)}
                </span>
                <span className="text-slate-500">
                  {tr("Tug'ilgan yili", 'Год рождения')}: {patient.birthDate.slice(0, 4)}
                </span>
              </div>
            </div>

            {list.map((o) => {
              const executor = db.staff.find((x) => x.id === o.executorId)
              return (
                <div key={o.id} className="card overflow-hidden">
                  <div className="relative border-b border-slate-100 px-4 py-3">
                    <div className="absolute inset-x-0 top-0 h-1 bg-brand-gradient" />
                    <div className="text-[11px] font-semibold tracking-wide text-brand-600 uppercase">{categoryLabel(tr, o.category)}</div>
                    <div className="mt-0.5 font-semibold text-brand-950">{loc(o.title)}</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                      {o.doneAt ? (
                        <span className="inline-flex items-center gap-1">
                          <CalendarCheck2 size={12} /> {fmtDateTime(o.doneAt)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600">
                          <Clock size={12} /> {tr('Natija hali tayyor emas', 'Результат ещё не готов')}
                        </span>
                      )}
                      {executor && <span>{staffName(executor)}</span>}
                      <span>№{o.no}</span>
                    </div>
                  </div>
                  {o.status === 'done' && (
                    <div className={isLabCategory(o.category) ? '' : 'p-3'}>
                      {isLabCategory(o.category) ? (
                        <LabResultsTable order={o} test={orderLabTest(db, o)} patient={patient} compact />
                      ) : (
                        <ProtocolView order={o} templates={orderTemplates(db, o)} compact />
                      )}
                    </div>
                  )}
                </div>
              )
            })}

            <div className="px-2 pt-2 text-center text-xs leading-relaxed text-slate-500">
              {tr(
                "Natijani davolovchi vrachingiz izohlaydi. Savollar bo'yicha klinikaga murojaat qiling.",
                'Результат интерпретирует лечащий врач. По вопросам обращайтесь в клинику.',
              )}
              <div className="mt-2 font-medium text-slate-600">{s.address}</div>
              <a href={`tel:${s.phone.replace(/[^\d+]/g, '')}`} className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-600">
                <Phone size={13} /> {s.phone}
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
