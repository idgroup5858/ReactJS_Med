import { Ban, CheckCircle2, MinusCircle, PencilLine, Save } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { fixTaskMark } from '@/data/actions'
import { useDb } from '@/data/db'
import type { NurseTask } from '@/domain/clinic'
import { fmtDate, fmtTime, patientName, shortName } from '@/domain/format'
import { taskStatusLabel } from '@/domain/labels'
import type { TaskMark, TaskStatus } from '@/domain/types'
import { useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { toast } from '@/lib/swal'

const STATUSES: { id: TaskStatus; icon: typeof CheckCircle2; on: string }[] = [
  { id: 'done', icon: CheckCircle2, on: 'border-aqua-300 bg-aqua-50 text-aqua-700' },
  { id: 'refused', icon: Ban, on: 'border-amber-300 bg-amber-50 text-amber-700' },
  { id: 'skipped', icon: MinusCircle, on: 'border-slate-300 bg-slate-100 text-slate-700' },
]

/** Hamshira belgisini tuzatish: yangi holat + sababi (majburiy, jurnalda qoladi). */
export function FixMarkModal({ task, mark, onClose }: { task: NurseTask; mark: TaskMark; onClose: () => void }) {
  const tr = useTr()
  const db = useDb()
  const [status, setStatus] = useState<TaskStatus>(mark.status)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, run] = useBusy()
  const nurse = db.staff.find((s) => s.id === mark.nurseId)
  const error = !note.trim() ? tr('Sababini yozing', 'Укажите причину') : undefined

  const save = () => {
    setTried(true)
    if (error) return
    void run(async () => {
      await fixTaskMark(task.key, { status, note: note.trim() })
      toast(tr('Belgi tuzatildi', 'Отметка исправлена'))
      onClose()
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={PencilLine}
      title={tr('Belgini tuzatish', 'Исправить отметку')}
      subtitle={`${patientName(task.patient)} · ${task.rx.drug} · ${fmtDate(task.date)} ${task.time}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Save} loading={busy} onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-[13px] text-slate-600 ring-1 ring-slate-200">
          {tr('Hamshira belgisi', 'Отметка медсестры')}: <b className="text-slate-800">{taskStatusLabel(tr, mark.status)}</b> · {shortName(nurse?.fullName)} · {fmtTime(mark.at)}
          {mark.note && <div className="mt-0.5 italic">«{mark.note}»</div>}
        </div>
        <Field label={tr('Yangi holat', 'Новый статус')} group>
          <div className="grid gap-2 sm:grid-cols-3">
            {STATUSES.map((s) => {
              const active = status === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStatus(s.id)}
                  className={cx(
                    'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition',
                    active ? s.on : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300',
                  )}
                >
                  <s.icon size={17} />
                  {taskStatusLabel(tr, s.id)}
                </button>
              )
            })}
          </div>
        </Field>
        <Field label={tr('Sababi', 'Причина')} required error={tried ? error : undefined}>
          <textarea
            className="input min-h-20 py-2"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr("Masalan: ukol qilinmagan, bemor bilan gaplashildi", 'Например: укол не сделан, поговорили с пациентом')}
            autoFocus
          />
        </Field>
      </div>
    </Modal>
  )
}
