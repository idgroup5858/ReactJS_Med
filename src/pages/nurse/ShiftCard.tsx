import { AlertTriangle, Ban, CheckCircle2, LogIn, LogOut, MinusCircle, ScanFace, Timer, Users } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Avatar } from '@/components/ui/misc'
import { closeNurseShift, openNurseShift } from '@/data/actions'
import type { NurseTask, TaskStats } from '@/domain/clinic'
import { fmtTime, patientShort, shortName } from '@/domain/format'
import type { Db, NurseShift, Staff } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'
import { durationText } from './taskUi'

/** Smena kartasi: yopiq — "Smenani ochish"; ochiq — davomiylik, mening belgilarim, "Smenani yopish". */
export function ShiftCard({
  db,
  me,
  shift,
  now,
  todayTasks,
  todayStats,
}: {
  db: Db
  me: Staff
  shift: NurseShift | undefined
  now: Date
  todayTasks: NurseTask[]
  todayStats: TaskStats
}) {
  const tr = useTr()
  const [closing, setClosing] = useState(false)
  const [note, setNote] = useState('')
  // ochish va yopish bir vaqtda ko'rinmaydi — bitta busy yetadi
  const [busy, run] = useBusy()
  // FaceID — faqat shu hamshiraga belgilangan bo'lsa (umumiy tugma ham yoqilgan bo'lishi kerak)
  // (sessiyadagi yozuv eskirgan bo'lishi mumkin — admin belgini keyin qo'ygan bo'lsa; snapshot'dagisi yangi)
  const faceIdOn = !!db.settings.faceIdRequired && !!(db.staff.find((s) => s.id === me.id) ?? me).faceId

  const others = db.shifts
    .filter((s) => !s.closedAt && s.nurseId !== me.id)
    .map((s) => ({ shift: s, nurse: db.staff.find((x) => x.id === s.nurseId) }))
    .filter((x) => x.nurse)

  const othersBlock = others.length > 0 && (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-[12.5px] text-white/85">
      <Users size={15} />
      <span>{tr('Smenada yana:', 'Также на смене:')}</span>
      {others.map(({ shift: s, nurse }) => (
        <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-0.5 pr-2.5 pl-0.5">
          <Avatar name={nurse!.fullName} size={22} />
          {shortName(nurse!.fullName)} · {fmtTime(s.openedAt)}
        </span>
      ))}
    </div>
  )

  if (!shift) {
    return (
      <div className="relative mb-5 overflow-hidden rounded-xl bg-hero p-6 text-white shadow-pop">
        <div className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-[image:radial-gradient(circle,rgb(116_215_222/0.4)_0%,transparent_70%)]" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <Timer size={28} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold">{tr('Smena yopiq', 'Смена закрыта')}</div>
            <div className="mt-1 max-w-xl text-[14px] text-white/85">
              {tr(
                'Ishga kelganingizda smenani oching — shundan keyin vazifalarni belgilay olasiz. Ketayotganda smenani yopib keting.',
                'Придя на работу, откройте смену — после этого можно отмечать задачи. Уходя, закройте смену.',
              )}
            </div>
            {faceIdOn && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[12.5px] font-medium ring-1 ring-white/20">
                <ScanFace size={14} />
                {tr('FaceID: avval terminalda «Kirish» bosing — keyin 10 daqiqa ichida smenani oching', 'FaceID: сначала нажмите «Вход» на терминале — затем откройте смену в течение 10 минут')}
              </div>
            )}
          </div>
          <Button
            variant="primary"
            size="lg"
            icon={LogIn}
            className="h-14 px-7 text-base"
            loading={busy}
            onClick={() =>
              run(async () => {
                await openNurseShift(me.id)
                toast(tr('Smena ochildi', 'Смена открыта'))
              })
            }
          >
            {tr('Smenani ochish', 'Открыть смену')}
          </Button>
        </div>
        <div className="relative">{othersBlock}</div>
      </div>
    )
  }

  const minutes = (now.getTime() - new Date(shift.openedAt).getTime()) / 60_000
  const mine = db.taskMarks.filter((m) => m.nurseId === me.id && m.at >= shift.openedAt)
  const mineDone = mine.filter((m) => m.status === 'done').length
  const mineOther = mine.length - mineDone
  const pending = todayTasks.filter((t) => !t.mark)
  const overdue = pending.filter((t) => t.overdue)

  return (
    <>
      <div className="relative mb-5 overflow-hidden rounded-xl bg-hero p-5 text-white shadow-pop sm:p-6">
        <div className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-[image:radial-gradient(circle,rgb(116_215_222/0.4)_0%,transparent_70%)]" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <Timer size={28} />
              <span className="pulse-ring absolute -top-1 -right-1 size-3.5 rounded-full bg-aqua-300 ring-2 ring-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xl font-bold">{tr(`Smena ochiq: ${fmtTime(shift.openedAt)} dan`, `Смена открыта: с ${fmtTime(shift.openedAt)}`)}</div>
              <div className="mt-0.5 text-[14px] text-white/85">
                {tr('Davomiyligi', 'Длительность')}: {durationText(tr, minutes)}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-white/15 px-4 py-2 ring-1 ring-white/20">
              <div className="text-[11.5px] text-white/75">{tr('Men bajardim', 'Выполнено мной')}</div>
              <div className="text-xl font-bold tabular-nums">{mineDone}</div>
            </div>
            <div className="rounded-xl bg-white/15 px-4 py-2 ring-1 ring-white/20">
              <div className="text-[11.5px] text-white/75">{tr('Rad / o‘tkazildi', 'Отказ / пропуск')}</div>
              <div className="text-xl font-bold tabular-nums">{mineOther}</div>
            </div>
            <Button variant="secondary" size="lg" icon={LogOut} onClick={() => setClosing(true)}>
              {tr('Smenani yopish', 'Закрыть смену')}
            </Button>
          </div>
        </div>
        <div className="relative">{othersBlock}</div>
      </div>

      <Modal
        open={closing}
        onClose={() => setClosing(false)}
        title={tr('Smenani yopish', 'Закрытие смены')}
        subtitle={tr(`Smena: ${fmtTime(shift.openedAt)} — ${fmtTime(now.toISOString())}`, `Смена: ${fmtTime(shift.openedAt)} — ${fmtTime(now.toISOString())}`)}
        icon={LogOut}
        footer={
          <>
            <Button variant="secondary" onClick={() => setClosing(false)}>
              {tr('Bekor qilish', 'Отмена')}
            </Button>
            <Button
              variant="primary"
              icon={LogOut}
              loading={busy}
              onClick={() =>
                // oyna faqat muvaffaqiyatda yopiladi
                run(async () => {
                  await closeNurseShift(me.id, note.trim() || undefined)
                  setClosing(false)
                  setNote('')
                  toast(tr('Smena yopildi', 'Смена закрыта'))
                })
              }
            >
              {tr('Smenani yopish', 'Закрыть смену')}
            </Button>
          </>
        }
      >
        {faceIdOn && (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] font-medium text-amber-800 ring-1 ring-amber-200">
            <ScanFace size={15} className="shrink-0" />
            {tr('FaceID: avval terminalda «Chiqish» bosing — keyin 10 daqiqa ichida smenani yoping', 'FaceID: сначала нажмите «Выход» на терминале — затем закройте смену в течение 10 минут')}
          </div>
        )}
        <div className="mb-2 text-[12.5px] font-semibold text-slate-500">{tr('Bugungi vazifalar (barcha qavatlar)', 'Задачи за сегодня (все этажи)')}</div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-aqua-50 p-3 ring-1 ring-aqua-200">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-aqua-700">
              <CheckCircle2 size={14} /> {tr('Bajarildi', 'Выполнено')}
            </div>
            <div className="mt-1 text-2xl font-semibold text-brand-950 tabular-nums">{todayStats.done}</div>
          </div>
          <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <Ban size={14} /> {tr('Rad etildi', 'Отказ')}
            </div>
            <div className="mt-1 text-2xl font-semibold text-brand-950 tabular-nums">{todayStats.refused}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <MinusCircle size={14} /> {tr("O'tkazildi", 'Пропущено')}
            </div>
            <div className="mt-1 text-2xl font-semibold text-brand-950 tabular-nums">{todayStats.skipped}</div>
          </div>
        </div>
        <div className="mt-2 text-[12.5px] text-slate-500">
          {tr(`Siz bu smenada belgiladingiz: ${mine.length} ta`, `Вы отметили за смену: ${mine.length}`)}
        </div>

        {overdue.length > 0 && (
          <div className="mt-4 rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-rose-700">
              <AlertTriangle size={16} /> {tr(`Kechikkan vazifalar: ${overdue.length} ta`, `Просроченные задачи: ${overdue.length}`)}
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {overdue.map((t) => (
                <div key={t.key} className="flex items-center gap-2 text-[12.5px] text-rose-800">
                  <span className="font-semibold tabular-nums">{t.time}</span>
                  <span className="truncate">
                    {patientShort(t.patient)} · {t.room?.number}-{tr('palata', 'пал.')} · {t.rx.drug} {t.rx.dose}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2 text-[12px] text-rose-700">
              {tr("Keyingi smenadagi hamshiraga og'zaki ham yetkazing.", 'Передайте также устно следующей смене.')}
            </div>
          </div>
        )}
        {pending.length > overdue.length && (
          <div className="mt-3 flex items-center gap-2 text-[12.5px] text-slate-500">
            <Badge tone="amber">{pending.length - overdue.length}</Badge>
            {tr('ta vazifa hali vaqti kelmagan — keyingi smenaga qoladi', 'задач ещё не наступили — перейдут следующей смене')}
          </div>
        )}

        <Field label={tr('Smena bo‘yicha izoh (ixtiyoriy)', 'Комментарий по смене (необязательно)')} className="mt-4">
          <textarea
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr('Masalan: 9-palatadagi bemorning harorati kechasi ko‘tarildi', 'Например: у пациента 9-й палаты ночью поднялась температура')}
          />
        </Field>
      </Modal>
    </>
  )
}
