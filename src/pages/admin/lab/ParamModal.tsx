import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { normRange } from '@/domain/labNorms'
import type { LabNorm, LabParam, Sex } from '@/domain/types'
import { useTr } from '@/i18n'
import { useLabNames } from '@/pages/lab/labNames'

const numOrUndef = (s: string): number | undefined => {
  const t = s.trim().replace(',', '.')
  if (!t) return undefined
  const n = Number(t)
  return Number.isNaN(n) ? undefined : n
}
const numStr = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','))

interface NormRow {
  sex: '' | Sex
  ageFrom: string
  ageTo: string
  min: string
  max: string
}

const toRow = (n: LabNorm): NormRow => ({ sex: n.sex ?? '', ageFrom: numStr(n.ageFrom), ageTo: numStr(n.ageTo), min: numStr(n.min), max: numStr(n.max) })
const fromRow = (r: NormRow): LabNorm => {
  const n: LabNorm = {}
  if (r.sex) n.sex = r.sex
  const af = numOrUndef(r.ageFrom)
  const at = numOrUndef(r.ageTo)
  const mi = numOrUndef(r.min)
  const ma = numOrUndef(r.max)
  if (af !== undefined) n.ageFrom = af
  if (at !== undefined) n.ageTo = at
  if (mi !== undefined) n.min = mi
  if (ma !== undefined) n.max = ma
  return n
}

/** Laboratoriya ko'rsatkichini tahrirlash: nom, birlik, turi, variantlar, me'yor matni va me'yorlar (jins/yosh). */
export function ParamModal({ param, isNew, takenIds, onClose, onSave }: { param: LabParam; isNew: boolean; takenIds: string[]; onClose: () => void; onSave: (p: LabParam) => void }) {
  const tr = useTr()
  const ln = useLabNames()
  const [p, setP] = useState<LabParam>(param)
  const [options, setOptions] = useState((param.options ?? []).join('\n'))
  const [rows, setRows] = useState<NormRow[]>(param.norms.map(toRow))
  const [error, setError] = useState('')

  const set = <K extends keyof LabParam>(k: K, v: LabParam[K]) => setP((prev) => ({ ...prev, [k]: v }))
  const setRow = (i: number, patch: Partial<NormRow>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const save = () => {
    const id = p.id.trim()
    if (!p.name.trim()) return setError(tr('Nomini kiriting', 'Укажите название'))
    if (!id || !/^[a-z0-9_]+$/i.test(id)) return setError(tr('ID — lotin harflari, raqam va _', 'ID — латиница, цифры и _'))
    if (takenIds.includes(id)) return setError(tr('Bu ID band', 'Такой ID уже есть'))
    const opts = options
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    if (p.kind === 'select' && opts.length < 2) return setError(tr('Kamida 2 ta variant kiriting', 'Укажите минимум 2 варианта'))
    const norms = p.kind === 'number' ? rows.map(fromRow).filter((n) => n.min !== undefined || n.max !== undefined) : []
    onSave({
      id,
      name: p.name.trim(),
      nameUz: p.nameUz?.trim() || undefined,
      abbr: p.abbr?.trim() || undefined,
      unit: p.unit.trim(),
      kind: p.kind,
      options: p.kind === 'select' ? opts : undefined,
      normText: p.normText.trim() || (p.kind === 'select' ? opts[0] : ''),
      norms,
      section: p.section?.trim() || undefined,
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={SlidersHorizontal}
      title={!isNew ? ln.name(param) : tr("Yangi ko'rsatkich", 'Новый показатель')}
      subtitle={tr('Blankada ruscha nom va me’yor chiqadi; o‘zbekcha nom — ekran uchun', 'Названия и нормы — как в бланке; узбекское название — для интерфейса')}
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
        <Field label={tr('Nomi (blankada, ruscha)', 'Название (в бланке)')} required className="sm:col-span-4">
          <input className="input" value={p.name} onChange={(e) => set('name', e.target.value)} placeholder="Гемоглобин" autoFocus />
        </Field>
        <Field label={tr('Qisqartma', 'Аббревиатура')} className="sm:col-span-2">
          <input className="input" value={p.abbr ?? ''} onChange={(e) => set('abbr', e.target.value)} placeholder="HGB" />
        </Field>
        <Field label={tr("O'zbekcha nomi", 'Название на узбекском')} hint={tr("bo'sh bo'lsa — ruscha nomi ko'rinadi", 'пусто — показывается русское')} className="sm:col-span-6">
          <input className="input" value={p.nameUz ?? ''} onChange={(e) => set('nameUz', e.target.value)} placeholder="Gemoglobin" maxLength={300} />
        </Field>
        <Field label="ID" hint={tr('natijalar shu kalit bilan saqlanadi', 'ключ хранения результата')} className="sm:col-span-2">
          <input className="input font-mono" value={p.id} onChange={(e) => set('id', e.target.value)} disabled={!isNew} />
        </Field>
        <Field label={tr('Turi', 'Тип')} className="sm:col-span-2">
          <select className="input" value={p.kind} onChange={(e) => set('kind', e.target.value as LabParam['kind'])}>
            <option value="number">{tr('Son', 'Число')}</option>
            <option value="select">{tr('Tanlov (sifat)', 'Выбор (качеств.)')}</option>
            <option value="text">{tr('Matn', 'Текст')}</option>
          </select>
        </Field>
        <Field label={tr('Birlik', 'Ед. изм.')} className="sm:col-span-2">
          <input className="input" value={p.unit} onChange={(e) => set('unit', e.target.value)} placeholder="г/л" />
        </Field>
        <Field label={tr("Bo'lim (ixtiyoriy)", 'Раздел (необяз.)')} className="sm:col-span-3">
          <input className="input" value={p.section ?? ''} onChange={(e) => set('section', e.target.value)} placeholder="Лейкоциты" />
        </Field>
        <Field label={tr("Me'yor matni (blankada)", 'Текст нормы (в бланке)')} className="sm:col-span-3">
          <textarea className="input min-h-16" value={p.normText} onChange={(e) => set('normText', e.target.value)} placeholder={'М 130 – 175\nЖ 115 – 150'} />
        </Field>
        {p.kind === 'select' && (
          <Field label={tr("Variantlar (har biri yangi qatorda, 1-si — me'yor)", 'Варианты (каждый с новой строки, 1-й — норма)')} className="sm:col-span-6">
            <textarea className="input min-h-24" value={options} onChange={(e) => setOptions(e.target.value)} placeholder={'отрицательно\nположительно'} />
          </Field>
        )}
      </div>

      {p.kind === 'number' && (
        <div className="mt-5">
          <div className="mb-2 flex items-center gap-2">
            <div className="flex-1">
              <div className="text-[13px] font-bold text-brand-800">{tr("Avtomatik belgilash me'yorlari", 'Нормы для автоматической отметки')}</div>
              <div className="text-xs text-slate-500">{tr("Bemorga mos birinchi qator olinadi: aniqroq (jins/yosh) qatorlarni yuqoriga yozing", 'Берётся первая подходящая строка: более точные (пол/возраст) — выше')}</div>
            </div>
            <Button size="sm" variant="soft" icon={Plus} onClick={() => setRows((r) => [...r, { sex: '', ageFrom: '', ageTo: '', min: '', max: '' }])}>
              {tr("Qator qo'shish", 'Добавить строку')}
            </Button>
          </div>
          {rows.length ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="table">
                <thead>
                  <tr>
                    <th>{tr('Jinsi', 'Пол')}</th>
                    <th>{tr('Yoshdan (≥)', 'Возраст от (≥)')}</th>
                    <th>{tr('Yoshgacha (<)', 'Возраст до (<)')}</th>
                    <th>{tr('Min', 'Мин')}</th>
                    <th>{tr('Max', 'Макс')}</th>
                    <th>{tr("Ko'rinishi", 'Вид')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td>
                        <select className="input input-sm w-24" value={r.sex} onChange={(e) => setRow(i, { sex: e.target.value as NormRow['sex'] })}>
                          <option value="">{tr('Hammasi', 'Все')}</option>
                          <option value="M">{tr('Erkak', 'Муж.')}</option>
                          <option value="F">{tr('Ayol', 'Жен.')}</option>
                        </select>
                      </td>
                      {(['ageFrom', 'ageTo', 'min', 'max'] as const).map((k) => (
                        <td key={k}>
                          <input className="input input-sm w-20 text-right tabular-nums" inputMode="decimal" value={r[k]} onChange={(e) => setRow(i, { [k]: e.target.value })} />
                        </td>
                      ))}
                      <td className="text-xs whitespace-nowrap text-slate-500">{normRange(fromRow(r)) || '—'}</td>
                      <td className="text-right">
                        <Button size="xs" variant="ghost" icon={Trash2} onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 px-4 py-4 text-center text-sm text-slate-500">
              {tr("Me'yor qatori yo'q — natija belgilanmaydi (faqat matn chiqadi)", 'Нет строк нормы — результат не будет отмечаться (выводится только текст)')}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
