import { Activity, ArrowDown, ArrowUp, Copy, ListPlus, Plus, Save, ScanLine, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { ActionButton } from '@/components/ui/ActionButton'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { EmptyState } from '@/components/ui/misc'
import { removeById, upsert } from '@/data/actions'
import { useDb } from '@/data/db'
import { protocolProblem, resultTemplateIds, type ProtocolProblem } from '@/domain/protocols'
import type { ProtocolField, ProtocolSection, ProtocolTemplate } from '@/domain/types'
import { useLoc, useTr, type Tr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'
import { ProtocolFieldModal } from './ProtocolFieldModal'
import { stableJson } from './stableJson'

const fieldCount = (t: ProtocolTemplate) => t.sections.reduce((n, s) => n + s.fields.length, 0)

/** Bo'sh qoldiqlarsiz nusxa: nomlar qirqiladi (tekshiruv va saqlash shu nusxa bilan). */
function cleaned(t: ProtocolTemplate): ProtocolTemplate {
  return {
    ...t,
    name: t.name.trim(),
    normalConclusion: t.normalConclusion.trim(),
    sections: t.sections.map((s) => ({ ...s, title: s.title.trim(), fields: s.fields.map((f) => ({ ...f, label: f.label.trim() })) })),
  }
}

/** Qoidabuzarlik matni (backend ham shu qoidalar bilan `invalid_input` beradi). */
function problemText(tr: Tr, t: ProtocolTemplate, p: ProtocolProblem): string {
  const sec = p.section === undefined ? '' : tr(`${p.section + 1}-bo'lim`, `раздел ${p.section + 1}`)
  const f = p.section !== undefined && p.field !== undefined ? t.sections[p.section]?.fields[p.field] : undefined
  const fieldName = f ? `«${f.label || f.id}»` : ''
  switch (p.reason) {
    case 'empty':
      if (p.path === 'name') return tr('Shablon nomini kiriting', 'Укажите название шаблона')
      if (p.path.endsWith('.title')) return tr(`${sec}: nomini kiriting`, `${sec}: укажите название`)
      return tr(`${sec}, ${(p.field ?? 0) + 1}-maydon: nomini kiriting`, `${sec}, поле ${(p.field ?? 0) + 1}: укажите название`)
    case 'id':
      return p.path === 'id' ? tr("Shablon ID si noto'g'ri", 'Неверный ID шаблона') : tr(`${fieldName}: ID — lotin harflari, raqam, _ va -`, `${fieldName}: ID — латиница, цифры, _ и -`)
    case 'duplicate':
      return tr(`${fieldName}: ID «${f?.id}» shablonda takrorlangan`, `${fieldName}: ID «${f?.id}» в шаблоне повторяется`)
    case 'options':
      return tr(`${fieldName}: variantlar bo'sh yoki takrorlangan`, `${fieldName}: варианты пустые или повторяются`)
    case 'normal':
      return tr(`${fieldName}: «me'yorda» qiymati variantlarda yo'q`, `${fieldName}: значения «норма» нет среди вариантов`)
  }
}

/** Yangi maydon uchun bo'sh ID: f1, f2, … */
function freeId(t: ProtocolTemplate): string {
  const taken = new Set(t.sections.flatMap((s) => s.fields.map((f) => f.id)))
  let n = taken.size + 1
  while (taken.has(`f${n}`)) n += 1
  return `f${n}`
}

type Editing = { section: number; index: number; field: ProtocolField }

/**
 * Bitta UZI/EKG protokol shablonini tahrirlash: nomi, turi (faqat yangisida), me'yoriy xulosa, bo'limlar va maydonlar.
 * Saqlangan maydonlarning ID si o'zgarmaydi — natijalar `<shablon>.<maydon>` kaliti bilan saqlangan.
 */
export function ProtocolEditor({
  template,
  isNew,
  onSaved,
  onDeleted,
  onCopy,
}: {
  template: ProtocolTemplate
  isNew: boolean
  onSaved: (id: string) => void
  onDeleted: () => void
  onCopy: (t: ProtocolTemplate) => void
}) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [draft, setDraft] = useState<ProtocolTemplate>(() => structuredClone(template))
  const [editing, setEditing] = useState<Editing | null>(null)
  const [saving, runSave] = useBusy()
  const [deleting, runDelete] = useBusy()

  const dirty = isNew || stableJson(draft) !== stableJson(template)
  const services = isNew ? [] : db.services.filter((s) => s.protocolIds?.includes(template.id))
  const usedIn = isNew ? [] : db.orders.filter((o) => resultTemplateIds(o).includes(template.id))
  /** Saqlangan shablondagi maydonlar — ID si o'zgarmaydi. */
  const savedIds = new Set(isNew ? [] : template.sections.flatMap((s) => s.fields.map((f) => f.id)))

  const set = <K extends keyof ProtocolTemplate>(k: K, v: ProtocolTemplate[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const setSections = (fn: (sections: ProtocolSection[]) => ProtocolSection[]) => setDraft((d) => ({ ...d, sections: fn(d.sections) }))
  const setFields = (si: number, fn: (fields: ProtocolField[]) => ProtocolField[]) => setSections((list) => list.map((s, i) => (i === si ? { ...s, fields: fn(s.fields) } : s)))
  const swap = <T,>(list: T[], i: number, dir: -1 | 1): T[] => {
    const j = i + dir
    if (j < 0 || j >= list.length) return list
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  }

  const resultsWith = (fieldId: string) => usedIn.filter((o) => o.protocol?.values[`${template.id}.${fieldId}`] !== undefined).length

  const removeField = async (si: number, fi: number) => {
    const f = draft.sections[si].fields[fi]
    const n = savedIds.has(f.id) ? resultsWith(f.id) : 0
    const ok = await confirmDialog(
      tr(`«${f.label || f.id}» maydoni o'chirilsinmi?`, `Удалить поле «${f.label || f.id}»?`),
      n ? tr(`${n} ta saqlangan natijada bor — ularda bu maydon ko'rinmay qoladi.`, `Есть в сохранённых результатах (${n}) — там это поле перестанет выводиться.`) : undefined,
      tr("O'chirish", 'Удалить'),
      true,
    )
    if (ok) setFields(si, (fields) => fields.filter((_, j) => j !== fi))
  }

  const removeSection = async (si: number) => {
    const s = draft.sections[si]
    if (s.fields.length) {
      const n = s.fields.reduce((sum, f) => sum + (savedIds.has(f.id) ? resultsWith(f.id) : 0), 0)
      const ok = await confirmDialog(
        tr(`«${s.title || `${si + 1}-bo'lim`}» bo'limi maydonlari bilan o'chirilsinmi?`, `Удалить раздел «${s.title || si + 1}» вместе с полями?`),
        n ? tr("Saqlangan natijalarda bu maydonlar ko'rinmay qoladi.", 'В сохранённых результатах эти поля перестанут выводиться.') : undefined,
        tr("O'chirish", 'Удалить'),
        true,
      )
      if (!ok) return
    }
    setSections((list) => list.filter((_, j) => j !== si))
  }

  const save = async () => {
    const clean = cleaned(draft)
    if (!clean.sections.length) return alertError(tr("Kamida bitta bo'lim qo'shing", 'Добавьте хотя бы один раздел'))
    if (!fieldCount(clean)) return alertError(tr("Kamida bitta maydon qo'shing", 'Добавьте хотя бы одно поле'))
    const problem = protocolProblem(clean)
    if (problem) return alertError(problemText(tr, clean, problem))
    await runSave(async () => {
      await upsert('protocols', clean)
      toast(tr('Shablon saqlandi', 'Шаблон сохранён'))
      onSaved(clean.id)
    })
  }

  const remove = async () => {
    if (services.length) {
      alertError(
        tr("Shablon xizmatlarga bog'langan", 'Шаблон привязан к услугам'),
        tr(`Avval xizmatlardan uzing: ${services.map((s) => loc(s.name)).join(', ')}`, `Сначала отвяжите от услуг: ${services.map((s) => loc(s.name)).join(', ')}`),
      )
      return
    }
    if (usedIn.length) {
      alertError(
        tr('Shablon saqlangan natijalarda ishlatilgan', 'Шаблон используется в сохранённых результатах'),
        tr(`${usedIn.length} ta natija shu shablon bilan yozilgan — o'chirilsa, ular ko'rinmay qoladi.`, `По этому шаблону записано результатов: ${usedIn.length} — после удаления они не будут выводиться.`),
      )
      return
    }
    const ok = await confirmDialog(tr(`«${template.name}» shabloni o'chirilsinmi?`, `Удалить шаблон «${template.name}»?`), undefined, tr("O'chirish", 'Удалить'), true)
    if (!ok) return
    await runDelete(async () => {
      await removeById('protocols', template.id)
      toast(tr("O'chirildi", 'Удалено'))
      onDeleted()
    })
  }

  // saqlangan (hatto shu qoralamada o'chirilgan) maydon ID si boshqa maydonga berilmaydi — eski natija qiymatlari unga o'tib qolardi
  const editingTaken = editing
    ? [...new Set([...draft.sections.flatMap((s, si) => s.fields.filter((_, fi) => !(si === editing.section && fi === editing.index)).map((f) => f.id)), ...savedIds])].filter(
        (id) => editing.index < 0 || id !== editing.field.id,
      )
    : []

  return (
    <Card className="overflow-hidden">
      <CardHeader
        band
        icon={draft.kind === 'ekg' ? Activity : ScanLine}
        title={isNew ? tr('Yangi protokol shabloni', 'Новый шаблон протокола') : template.name}
        subtitle={`ID: ${draft.id} · ${draft.kind === 'ekg' ? 'ЭКГ' : 'УЗИ'} · ${tr(`${fieldCount(draft)} ta maydon`, `полей: ${fieldCount(draft)}`)}`}
        actions={
          <>
            {!isNew && (
              <Button size="sm" variant="ghost" icon={Copy} onClick={() => onCopy(template)}>
                {tr('Nusxa olish', 'Копировать')}
              </Button>
            )}
            {!isNew && (
              <Button size="sm" variant="ghost" icon={Trash2} loading={deleting} onClick={remove}>
                {tr("O'chirish", 'Удалить')}
              </Button>
            )}
            {dirty && !isNew && (
              <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setDraft(structuredClone(template))}>
                {tr('Qaytarish', 'Отменить')}
              </Button>
            )}
            <Button size="sm" variant="primary" icon={Save} loading={saving} onClick={save} disabled={!dirty}>
              {tr('Saqlash', 'Сохранить')}
            </Button>
          </>
        }
      />
      <CardBody className="space-y-5">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <Field label={tr('Nomi (blankada)', 'Название (в бланке)')} required>
            <input className="input" value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Щитовидная железа" maxLength={300} />
          </Field>
          <Field label={tr('Turi', 'Тип')} hint={isNew ? undefined : tr("saqlangandan keyin o'zgarmaydi", 'после сохранения не меняется')}>
            <select className="input" value={draft.kind} onChange={(e) => set('kind', e.target.value as ProtocolTemplate['kind'])} disabled={!isNew}>
              <option value="uzi">УЗИ</option>
              <option value="ekg">ЭКГ</option>
            </select>
          </Field>
        </div>

        {!isNew && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-500">{tr("Bog'langan xizmatlar:", 'Привязанные услуги:')}</span>
            {services.length ? (
              services.map((s) => (
                <Badge key={s.id} tone={s.active ? 'blue' : 'gray'}>
                  {loc(s.name)}
                </Badge>
              ))
            ) : (
              <span className="text-amber-600">{tr("yo'q — Xizmatlar bo'limida tanlang", 'нет — выберите в разделе «Услуги»')}</span>
            )}
            {usedIn.length > 0 && <span className="ml-2 text-slate-500">· {tr(`${usedIn.length} ta natijada ishlatilgan`, `использован в результатах: ${usedIn.length}`)}</span>}
          </div>
        )}

        <Field label={tr("Me'yoriy xulosa", 'Заключение «норма»')} hint={tr("protokol sahifasida bir bosishda xulosaga qo'shiladi", 'добавляется в заключение одной кнопкой на странице протокола')}>
          <textarea className="input min-h-16" value={draft.normalConclusion} onChange={(e) => set('normalConclusion', e.target.value)} placeholder="Эхографических признаков патологии не выявлено." />
        </Field>

        {draft.sections.map((s, si) => (
          <div key={si} className="rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
              <span className="text-xs font-bold text-slate-400 tabular-nums">{si + 1}</span>
              <input
                className="input min-w-48 flex-1 font-semibold"
                value={s.title}
                onChange={(e) => setSections((list) => list.map((x, j) => (j === si ? { ...x, title: e.target.value } : x)))}
                placeholder={tr("Bo'lim nomi", 'Название раздела')}
                aria-label={tr("Bo'lim nomi", 'Название раздела')}
                maxLength={300}
              />
              <Button size="xs" variant="ghost" icon={ArrowUp} disabled={si === 0} onClick={() => setSections((list) => swap(list, si, -1))} />
              <Button size="xs" variant="ghost" icon={ArrowDown} disabled={si === draft.sections.length - 1} onClick={() => setSections((list) => swap(list, si, 1))} />
              <ActionButton kind="delete" size="xs" label={tr("Bo'limni o'chirish", 'Удалить раздел')} onClick={() => removeSection(si)} />
            </div>
            {s.fields.length > 0 && (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tr('Maydon', 'Поле')}</th>
                      <th>{tr('Turi', 'Тип')}</th>
                      <th>{tr("Me'yor izohi", 'Норма')}</th>
                      <th>{tr("«Me'yorda»", '«Норма»')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {s.fields.map((f, fi) => (
                      <tr key={`${f.id}:${fi}`}>
                        <td>
                          <div className="font-medium text-slate-800">{f.label || '—'}</div>
                          <div className="font-mono text-[11px] text-slate-400">{f.id}</div>
                        </td>
                        <td>
                          <Badge tone={f.kind === 'number' ? 'blue' : f.kind === 'select' ? 'violet' : 'gray'}>
                            {f.kind === 'number'
                              ? `${tr('son', 'число')}${f.unit ? `, ${f.unit}` : ''}`
                              : f.kind === 'select'
                                ? tr(`tanlov (${f.options?.length ?? 0})`, `выбор (${f.options?.length ?? 0})`)
                                : f.kind === 'textarea'
                                  ? tr("ko'p qatorli matn", 'многострочный текст')
                                  : tr('matn', 'текст')}
                          </Badge>
                        </td>
                        <td className="text-xs text-slate-600">{f.norm ?? '—'}</td>
                        <td className="max-w-56 truncate text-xs text-slate-500" title={f.normal}>
                          {f.normal ?? '—'}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <Button size="xs" variant="ghost" icon={ArrowUp} disabled={fi === 0} onClick={() => setFields(si, (list) => swap(list, fi, -1))} />
                          <Button size="xs" variant="ghost" icon={ArrowDown} disabled={fi === s.fields.length - 1} onClick={() => setFields(si, (list) => swap(list, fi, 1))} />
                          <ActionButton kind="edit" size="xs" onClick={() => setEditing({ section: si, index: fi, field: f })} />
                          <ActionButton kind="delete" size="xs" onClick={() => removeField(si, fi)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-3 py-2">
              <Button size="sm" variant="soft" icon={Plus} onClick={() => setEditing({ section: si, index: -1, field: { id: freeId(draft), label: '', kind: 'text' } })}>
                {tr("Maydon qo'shish", 'Добавить поле')}
              </Button>
            </div>
          </div>
        ))}

        {!draft.sections.length && <EmptyState icon={ListPlus} title={tr("Bo'lim yo'q", 'Нет разделов')} text={tr("Protokol bo'limlarini qo'shing (masalan, «O'ng bo'lak»)", 'Добавьте разделы протокола (например, «Правая доля»)')} />}

        <Button variant="soft" icon={ListPlus} onClick={() => setSections((list) => [...list, { title: '', fields: [] }])}>
          {tr("Bo'lim qo'shish", 'Добавить раздел')}
        </Button>
      </CardBody>

      {editing && (
        <ProtocolFieldModal
          field={editing.field}
          isNew={editing.index < 0}
          idLocked={editing.index >= 0 && savedIds.has(editing.field.id)}
          takenIds={editingTaken}
          onClose={() => setEditing(null)}
          onSave={(f) => {
            setFields(editing.section, (fields) => (editing.index < 0 ? [...fields, f] : fields.map((x, j) => (j === editing.index ? f : x))))
            setEditing(null)
          }}
        />
      )}
    </Card>
  )
}
