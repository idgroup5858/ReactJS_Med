import { FlaskConical, Plus, ScanLine } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { EmptyState, PageHeader, SearchInput } from '@/components/ui/misc'
import { Tabs } from '@/components/ui/Tabs'
import { uid, useDb } from '@/data/db'
import { norm } from '@/domain/format'
import type { LabTest } from '@/domain/types'
import { useTr } from '@/i18n'
import { LAB_GROUPS } from '@/data/labGroups'
import { labSearchText, useLabNames } from '@/pages/lab/labNames'
import { LabTestEditor } from './lab/LabTestEditor'
import { ProtocolsView } from './lab/ProtocolsView'

type Tab = 'lab' | 'protocols'

/** Admin: laboratoriya natija shablonlari va UZI/EKG protokol shablonlari (ikkalasi ham tahrirlanadi). */
export default function LabCatalogPage() {
  const tr = useTr()
  const ln = useLabNames()
  const db = useDb()
  const [tab, setTab] = useState<Tab>('lab')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string | undefined>(db.labTests[0]?.id)
  const [draft, setDraft] = useState<LabTest | null>(null)

  const needle = norm(q)
  const tests = db.labTests.filter((t) => !needle || labSearchText(t).includes(needle))
  const groupOrder = [...LAB_GROUPS, ...new Set(db.labTests.map((t) => t.group).filter((g) => !LAB_GROUPS.includes(g)))]
  const grouped = groupOrder.map((g) => ({ group: g, tests: tests.filter((t) => t.group === g) })).filter((g) => g.tests.length)
  const linked = (id: string) => db.services.filter((s) => s.labTestId === id).length

  const current = draft ?? db.labTests.find((t) => t.id === sel)

  const startNew = () => {
    setDraft({ id: uid('lt'), name: '', group: 'Биохимия', sample: 'сыворотка крови', params: [] })
    setSel(undefined)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icon={FlaskConical}
        title={tr('Tahlil va protokol shablonlari', 'Шаблоны анализов и протоколов')}
        subtitle={tr('Natija blankalaridagi ko‘rsatkichlar, me’yorlar va UZI/EKG protokollari', 'Показатели и нормы бланков, протоколы УЗИ/ЭКГ')}
        actions={
          tab === 'lab' && (
            <Button variant="primary" icon={Plus} onClick={startNew}>
              {tr('Yangi tahlil', 'Новый анализ')}
            </Button>
          )
        }
      />

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'lab', label: tr('Laboratoriya', 'Лаборатория'), icon: FlaskConical, count: db.labTests.length },
          { id: 'protocols', label: tr('UZI / EKG shablonlari', 'Шаблоны УЗИ / ЭКГ', 'УЗИ / ЭКГ шаблонлари'), icon: ScanLine, count: db.protocols.length },
        ]}
      />

      {tab === 'protocols' ? (
        <ProtocolsView />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <Card className="h-fit overflow-hidden">
            <CardHeader title={tr('Tahlillar', 'Анализы')} subtitle={tr(`${db.labTests.length} ta shablon`, `${db.labTests.length} шаблонов`)} />
            <div className="border-b border-slate-100 p-3">
              <SearchInput value={q} onChange={setQ} placeholder={tr('Nomi, ko‘rsatkich…', 'Название, показатель…')} />
            </div>
            <div className="max-h-[68vh] overflow-y-auto">
              {grouped.length ? (
                grouped.map((g) => (
                  <div key={g.group}>
                    <div className="sticky top-0 z-[1] bg-slate-50/95 px-4 py-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase backdrop-blur">{ln.group(g.group)}</div>
                    <ul>
                      {g.tests.map((t) => {
                        const active = !draft && t.id === sel
                        const n = linked(t.id)
                        return (
                          <li key={t.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setDraft(null)
                                setSel(t.id)
                              }}
                              className={cx('flex w-full cursor-pointer items-center gap-2 px-4 py-2 text-left text-sm transition', active ? 'bg-sky-soft' : 'hover:bg-slate-50')}
                            >
                              <span className={cx('flex-1', active ? 'font-semibold text-brand-900' : 'text-slate-700')}>{ln.name(t)}</span>
                              {!n && <span className="size-1.5 rounded-full bg-amber-400" title={tr("Xizmatga bog'lanmagan", 'Не привязан к услуге')} />}
                              <span className="text-xs text-slate-400 tabular-nums">{t.params.length}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))
              ) : (
                <EmptyState icon={FlaskConical} title={tr('Topilmadi', 'Не найдено')} />
              )}
            </div>
          </Card>

          {current ? (
            <LabTestEditor
              key={`${current.id}:${draft ? 'new' : 'saved'}`}
              test={current}
              isNew={!!draft}
              onSaved={(id) => {
                setDraft(null)
                setSel(id)
              }}
              onDeleted={() => {
                setDraft(null)
                setSel(db.labTests.find((t) => t.id !== sel)?.id)
              }}
            />
          ) : (
            <Card>
              <EmptyState icon={FlaskConical} title={tr('Shablonni tanlang', 'Выберите шаблон')} />
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
