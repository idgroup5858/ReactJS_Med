import { ListChecks } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PROTOCOL_ID } from '@/domain/protocols'
import type { ProtocolField } from '@/domain/types'
import { useTr } from '@/i18n'

const optionLines = (text: string) =>
  text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

/**
 * UZI/EKG protokol maydonini tahrirlash. Saqlangan shablondagi maydonning ID si o'zgarmaydi ([idLocked]) — natijalar
 * `<shablon>.<maydon>` kaliti bilan saqlangan.
 */
export function ProtocolFieldModal({
  field,
  isNew,
  idLocked,
  takenIds,
  onClose,
  onSave,
}: {
  field: ProtocolField
  isNew: boolean
  idLocked: boolean
  takenIds: string[]
  onClose: () => void
  onSave: (f: ProtocolField) => void
}) {
  const tr = useTr()
  const [f, setF] = useState<ProtocolField>(field)
  const [options, setOptions] = useState((field.options ?? []).join('\n'))
  const [error, setError] = useState('')

  const set = <K extends keyof ProtocolField>(k: K, v: ProtocolField[K]) => setF((prev) => ({ ...prev, [k]: v }))
  const opts = optionLines(options)

  const save = () => {
    const id = f.id.trim()
    if (!f.label.trim()) return setError(tr('Maydon nomini kiriting', 'Укажите название поля'))
    if (!PROTOCOL_ID.test(id)) return setError(tr('ID — lotin harflari, raqam, _ va - (nuqtasiz)', 'ID — латиница, цифры, _ и - (без точки)'))
    if (takenIds.includes(id)) return setError(tr('Bu ID shablonda bor', 'Такой ID в шаблоне уже есть'))
    if (f.kind === 'select') {
      if (!opts.length) return setError(tr('Kamida bitta variant kiriting', 'Укажите хотя бы один вариант'))
      if (new Set(opts).size !== opts.length) return setError(tr('Variantlar takrorlanmasin', 'Варианты не должны повторяться'))
    }
    const normal = f.normal?.trim()
    onSave({
      id,
      label: f.label.trim(),
      kind: f.kind,
      options: f.kind === 'select' ? opts : undefined,
      unit: f.kind === 'number' ? f.unit?.trim() || undefined : undefined,
      norm: f.norm?.trim() || undefined,
      normal: f.kind === 'select' ? (normal && opts.includes(normal) ? normal : undefined) : normal || undefined,
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={ListChecks}
      title={isNew ? tr('Yangi maydon', 'Новое поле') : field.label}
      subtitle={tr('Nomlar va variantlar — protokol blankasidagidek', 'Названия и варианты — как в бланке протокола')}
      footer={
        <>
          {error && <span className="mr-auto text-sm text-rose-600">{error}</span>}
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" onClick={save}>
            {tr('Saqlash', 'Сохранить')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-6">
        <Field label={tr('Nomi', 'Название')} required className="sm:col-span-4">
          <input className="input" value={f.label} onChange={(e) => set('label', e.target.value)} placeholder="Правая доля, ПЗР" autoFocus />
        </Field>
        <Field
          label="ID"
          hint={idLocked ? tr("saqlangan natijalar shu kalitda — o'zgarmaydi", 'ключ сохранённых результатов — не меняется') : tr('natija shu kalit bilan saqlanadi', 'ключ хранения результата')}
          className="sm:col-span-2"
        >
          <input className="input font-mono" value={f.id} onChange={(e) => set('id', e.target.value)} disabled={idLocked} maxLength={120} />
        </Field>
        <Field label={tr('Turi', 'Тип')} className="sm:col-span-3">
          <select className="input" value={f.kind} onChange={(e) => set('kind', e.target.value as ProtocolField['kind'])}>
            <option value="text">{tr('Matn (bir qator)', 'Текст (строка)')}</option>
            <option value="textarea">{tr("Matn (ko'p qator)", 'Текст (многострочный)')}</option>
            <option value="number">{tr('Son', 'Число')}</option>
            <option value="select">{tr('Tanlov', 'Выбор')}</option>
          </select>
        </Field>
        {f.kind === 'number' && (
          <Field label={tr('Birlik', 'Ед. изм.')} className="sm:col-span-3">
            <input className="input" value={f.unit ?? ''} onChange={(e) => set('unit', e.target.value)} placeholder="мм" maxLength={60} />
          </Field>
        )}
        <Field label={tr("Me'yor izohi", 'Норма (подсказка)')} hint={tr('maydon yonida chiqadi', 'выводится рядом с полем')} className="sm:col-span-6">
          <input className="input" value={f.norm ?? ''} onChange={(e) => set('norm', e.target.value)} placeholder="90–140" maxLength={500} />
        </Field>
        {f.kind === 'select' && (
          <Field label={tr('Variantlar (har biri yangi qatorda)', 'Варианты (каждый с новой строки)')} required className="sm:col-span-3">
            <textarea className="input min-h-28" value={options} onChange={(e) => setOptions(e.target.value)} placeholder={'однородная\nнеоднородная'} />
          </Field>
        )}
        <Field
          label={tr("«Me'yorda» qiymati", 'Значение «норма»')}
          hint={f.kind === 'number' ? tr("namuna qiymat — «Me'yor bilan to'ldirish» sonlarni to'ldirmaydi", 'пример — «Заполнить нормой» числа не заполняет') : tr("«Me'yor bilan to'ldirish» bosilganda qo'yiladi", 'подставляется кнопкой «Заполнить нормой»')}
          className={f.kind === 'select' ? 'sm:col-span-3' : 'sm:col-span-6'}
        >
          {f.kind === 'select' ? (
            <select className="input" value={f.normal && opts.includes(f.normal) ? f.normal : ''} onChange={(e) => set('normal', e.target.value || undefined)}>
              <option value="">{tr('— yo‘q —', '— нет —')}</option>
              {opts.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : f.kind === 'textarea' ? (
            <textarea className="input min-h-20" value={f.normal ?? ''} onChange={(e) => set('normal', e.target.value)} maxLength={2000} />
          ) : (
            <input className="input" value={f.normal ?? ''} onChange={(e) => set('normal', e.target.value)} maxLength={2000} />
          )}
        </Field>
      </div>
    </Modal>
  )
}
