import { ArrowDown, ArrowUp, FlaskConical, Plus, Save, Trash2, Undo2 } from 'lucide-react'
import { ActionButton } from '@/components/ui/ActionButton'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { EmptyState, SectionTitle } from '@/components/ui/misc'
import { removeById, upsert } from '@/data/actions'
import { useDb } from '@/data/db'
import { fmtMoney } from '@/domain/format'
import type { LabParam, LabTest } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, confirmDialog, toast } from '@/lib/swal'
import { useLabNames } from '@/pages/lab/labNames'
import { ParamModal } from './ParamModal'
import { stableJson } from './stableJson'

const EMPTY_PARAM: LabParam = { id: '', name: '', unit: '', kind: 'number', normText: '', norms: [] }

/** Bitta laboratoriya shablonini tahrirlash (nomi, guruh, namuna, ko'rsatkichlar). `isNew` — hali saqlanmagan. */
export function LabTestEditor({ test, isNew, onSaved, onDeleted }: { test: LabTest; isNew: boolean; onSaved: (id: string) => void; onDeleted: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const ln = useLabNames()
  const db = useDb()
  const [draft, setDraft] = useState<LabTest>(() => structuredClone(test))
  const [editing, setEditing] = useState<{ index: number; param: LabParam } | null>(null)
  const [saving, runSave] = useBusy()
  const [deleting, runDelete] = useBusy()

  const dirty = isNew || stableJson(draft) !== stableJson(test)
  const services = db.services.filter((s) => s.labTestId === test.id && !isNew)
  const groups = [...new Set(db.labTests.map((t) => t.group))]
  const samples = [...new Set(db.labTests.map((t) => t.sample))]

  const set = <K extends keyof LabTest>(k: K, v: LabTest[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const params = [...d.params]
      const j = i + dir
      if (j < 0 || j >= params.length) return d
      ;[params[i], params[j]] = [params[j], params[i]]
      return { ...d, params }
    })

  const removeParam = async (i: number) => {
    const p = draft.params[i]
    const used = db.orders.some((o) => o.lab?.values[p.id] !== undefined && db.services.find((s) => s.id === o.serviceId)?.labTestId === test.id)
    const ok = await confirmDialog(
      tr(`«${ln.name(p)}» o'chirilsinmi?`, `Удалить «${p.name}»?`),
      used ? tr("Eski natijalarda bu ko'rsatkich blankada chiqmay qoladi.", 'В старых результатах этот показатель перестанет выводиться.') : undefined,
      tr("O'chirish", 'Удалить'),
      true,
    )
    if (ok) setDraft((d) => ({ ...d, params: d.params.filter((_, j) => j !== i) }))
  }

  const save = async () => {
    if (!draft.name.trim()) return alertError(tr('Tahlil nomini kiriting', 'Укажите название анализа'))
    if (!draft.params.length) return alertError(tr("Kamida bitta ko'rsatkich qo'shing", 'Добавьте хотя бы один показатель'))
    const clean: LabTest = { ...draft, name: draft.name.trim(), nameUz: draft.nameUz?.trim() || undefined, group: draft.group.trim() || 'Прочее', sample: draft.sample.trim() || 'кровь' }
    await runSave(async () => {
      await upsert('labTests', clean)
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
    const ok = await confirmDialog(tr(`«${ln.name(test)}» shabloni o'chirilsinmi?`, `Удалить шаблон «${test.name}»?`), undefined, tr("O'chirish", 'Удалить'), true)
    if (!ok) return
    await runDelete(async () => {
      await removeById('labTests', test.id)
      toast(tr("O'chirildi", 'Удалено'))
      onDeleted()
    })
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        band
        icon={FlaskConical}
        title={isNew ? tr('Yangi tahlil shabloni', 'Новый шаблон анализа') : ln.name(test)}
        subtitle={isNew ? undefined : `ID: ${test.id} · ${tr(`${test.params.length} ta ko'rsatkich`, `показателей: ${test.params.length}`)}`}
        actions={
          <>
            {!isNew && (
              <Button size="sm" variant="ghost" icon={Trash2} loading={deleting} onClick={remove}>
                {tr("O'chirish", 'Удалить')}
              </Button>
            )}
            {dirty && !isNew && (
              <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setDraft(structuredClone(test))}>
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
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={tr('Nomi (blankada, ruscha)', 'Название (в бланке)')} required>
            <input className="input" value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Общий анализ крови" />
          </Field>
          <Field label={tr("O'zbekcha nomi", 'Название на узбекском')} hint={tr("Ekranda ko'rinadi; bo'sh bo'lsa — ruscha nomi", 'Показывается в интерфейсе на узбекском; пусто — русское название')}>
            <input className="input" value={draft.nameUz ?? ''} onChange={(e) => set('nameUz', e.target.value)} placeholder="Qonning umumiy tahlili" maxLength={300} />
          </Field>
          <Field label={tr('Guruh', 'Группа')}>
            <input className="input" list="lab-groups" value={draft.group} onChange={(e) => set('group', e.target.value)} />
            <datalist id="lab-groups">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
          <Field label={tr('Namuna', 'Материал')}>
            <input className="input" list="lab-samples" value={draft.sample} onChange={(e) => set('sample', e.target.value)} />
            <datalist id="lab-samples">
              {samples.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
        </div>

        {!isNew && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-500">{tr("Bog'langan xizmatlar:", 'Привязанные услуги:')}</span>
            {services.length ? (
              services.map((s) => (
                <Badge key={s.id} tone={s.active ? 'blue' : 'gray'}>
                  {loc(s.name)} · {fmtMoney(s.price)}
                </Badge>
              ))
            ) : (
              <span className="text-amber-600">{tr("yo'q — Xizmatlar bo'limida tanlang", 'нет — выберите в разделе «Услуги»')}</span>
            )}
          </div>
        )}

        <div>
          <SectionTitle
            action={
              <Button size="sm" variant="soft" icon={Plus} onClick={() => setEditing({ index: -1, param: { ...EMPTY_PARAM, id: `p${draft.params.length + 1}` } })}>
                {tr("Ko'rsatkich qo'shish", 'Добавить показатель')}
              </Button>
            }
          >
            {tr("Ko'rsatkichlar", 'Показатели')}
          </SectionTitle>
          {draft.params.length ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-8">#</th>
                    <th>{tr("Ko'rsatkich", 'Показатель')}</th>
                    <th>{tr('Turi', 'Тип')}</th>
                    <th>{tr('Birlik', 'Ед.')}</th>
                    <th>{tr("Me'yor", 'Норма')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {draft.params.map((p, i) => (
                    <tr key={p.id}>
                      <td className="text-xs text-slate-400 tabular-nums">{i + 1}</td>
                      <td>
                        <div className="font-medium text-slate-800">{ln.name(p)}</div>
                        <div className="text-[11px] text-slate-400">
                          {[ln.name(p) !== p.name && p.name, p.abbr, p.section && ln.section(p.section), `id: ${p.id}`].filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      <td>
                        <Badge tone={p.kind === 'number' ? 'blue' : p.kind === 'select' ? 'violet' : 'gray'}>
                          {p.kind === 'number' ? tr('son', 'число') : p.kind === 'select' ? tr(`tanlov (${p.options?.length ?? 0})`, `выбор (${p.options?.length ?? 0})`) : tr('matn', 'текст')}
                        </Badge>
                      </td>
                      <td className="text-xs whitespace-nowrap text-slate-500">{p.unit || '—'}</td>
                      <td className="max-w-64 text-xs leading-snug whitespace-pre-line text-slate-600">
                        {p.normText || '—'}
                        {p.kind === 'number' && !p.norms.length && <div className="text-amber-600">{tr('avto-belgilashsiz', 'без автоотметки')}</div>}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Button size="xs" variant="ghost" icon={ArrowUp} disabled={i === 0} onClick={() => move(i, -1)} />
                        <Button size="xs" variant="ghost" icon={ArrowDown} disabled={i === draft.params.length - 1} onClick={() => move(i, 1)} />
                        <ActionButton kind="edit" size="xs" onClick={() => setEditing({ index: i, param: p })} />
                        <ActionButton kind="delete" size="xs" onClick={() => removeParam(i)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={FlaskConical} title={tr("Ko'rsatkich yo'q", 'Нет показателей')} text={tr("Natija blankasida chiqadigan ko'rsatkichlarni qo'shing", 'Добавьте показатели, которые выводятся в бланке')} />
          )}
        </div>
      </CardBody>

      {editing && (
        <ParamModal
          param={editing.param}
          isNew={editing.index < 0}
          takenIds={draft.params.filter((_, j) => j !== editing.index).map((p) => p.id)}
          onClose={() => setEditing(null)}
          onSave={(p) => {
            setDraft((d) => ({ ...d, params: editing.index < 0 ? [...d.params, p] : d.params.map((x, j) => (j === editing.index ? p : x)) }))
            setEditing(null)
          }}
        />
      )}
    </Card>
  )
}
