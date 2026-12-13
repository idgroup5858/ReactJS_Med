import { Activity, Plus, ScanLine } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, SearchInput } from '@/components/ui/misc'
import { uid, useDb } from '@/data/db'
import { norm } from '@/domain/format'
import type { ProtocolTemplate } from '@/domain/types'
import { useTr } from '@/i18n'
import { ProtocolEditor } from './ProtocolEditor'

const KINDS: { kind: ProtocolTemplate['kind']; label: string }[] = [
  { kind: 'uzi', label: 'УЗИ' },
  { kind: 'ekg', label: 'ЭКГ' },
]

const fieldCount = (t: ProtocolTemplate) => t.sections.reduce((n, s) => n + s.fields.length, 0)

/** UZI/EKG protokol shablonlari: ro'yxat (turi bo'yicha) va muharrir — yaratish, nusxa olish, o'chirish. */
export function ProtocolsView() {
  const tr = useTr()
  const db = useDb()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string | undefined>(db.protocols[0]?.id)
  const [draft, setDraft] = useState<ProtocolTemplate | null>(null)

  const needle = norm(q)
  const list = db.protocols.filter((p) => !needle || norm(`${p.name} ${p.id} ${p.sections.map((s) => `${s.title} ${s.fields.map((f) => f.label).join(' ')}`).join(' ')}`).includes(needle))
  const groups = KINDS.map((k) => ({ ...k, items: list.filter((p) => p.kind === k.kind) })).filter((g) => g.items.length)
  const current = draft ?? db.protocols.find((p) => p.id === sel)

  const startNew = () => {
    setDraft({ id: uid('pt'), kind: 'uzi', name: '', sections: [{ title: '', fields: [] }], normalConclusion: '' })
    setSel(undefined)
  }
  const startCopy = (t: ProtocolTemplate) => setDraft({ ...structuredClone(t), id: uid('pt'), name: `${t.name} (копия)` })

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Card className="h-fit overflow-hidden">
        <CardHeader
          title={tr('Shablonlar', 'Шаблоны')}
          subtitle={tr(`${db.protocols.length} ta`, `${db.protocols.length} шт.`)}
          actions={
            <Button size="sm" variant="soft" icon={Plus} onClick={startNew}>
              {tr('Yangi', 'Новый')}
            </Button>
          }
        />
        <div className="border-b border-slate-100 p-3">
          <SearchInput value={q} onChange={setQ} placeholder={tr('Nomi, maydon…', 'Название, поле…')} />
        </div>
        <div className="max-h-[68vh] overflow-y-auto">
          {draft && (
            <div className="flex items-center gap-2.5 bg-sky-soft px-4 py-2.5 text-sm font-semibold text-brand-900">
              <Plus size={16} className="text-brand-500" />
              <span className="flex-1 truncate">{draft.name || tr('Yangi shablon', 'Новый шаблон')}</span>
            </div>
          )}
          {groups.length ? (
            groups.map((g) => (
              <div key={g.kind}>
                <div className="sticky top-0 z-[1] bg-slate-50/95 px-4 py-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase backdrop-blur">{g.label}</div>
                <ul className="divide-y divide-slate-100">
                  {g.items.map((p) => {
                    const active = !draft && p.id === sel
                    const linked = db.services.some((s) => s.protocolIds?.includes(p.id))
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setDraft(null)
                            setSel(p.id)
                          }}
                          className={cx('flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-sm transition', active ? 'bg-sky-soft' : 'hover:bg-slate-50')}
                        >
                          {p.kind === 'ekg' ? <Activity size={16} className="shrink-0 text-aqua-600" /> : <ScanLine size={16} className="shrink-0 text-brand-500" />}
                          <span className={cx('flex-1', active ? 'font-semibold text-brand-900' : 'text-slate-700')}>{p.name}</span>
                          {!linked && <span className="size-1.5 rounded-full bg-amber-400" title={tr("Xizmatga bog'lanmagan", 'Не привязан к услуге')} />}
                          <span className="text-xs text-slate-400 tabular-nums">{fieldCount(p)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))
          ) : (
            <EmptyState icon={ScanLine} title={tr('Topilmadi', 'Не найдено')} />
          )}
        </div>
      </Card>

      {current ? (
        <ProtocolEditor
          key={`${current.id}:${draft ? 'new' : 'saved'}`}
          template={current}
          isNew={!!draft}
          onSaved={(id) => {
            setDraft(null)
            setSel(id)
          }}
          onDeleted={() => {
            setDraft(null)
            setSel(db.protocols.find((p) => p.id !== sel)?.id)
          }}
          onCopy={startCopy}
        />
      ) : (
        <Card>
          <EmptyState icon={ScanLine} title={tr('Shablonni tanlang', 'Выберите шаблон')} />
        </Card>
      )}
    </div>
  )
}
