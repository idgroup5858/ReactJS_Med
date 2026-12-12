import { Activity, Info, ScanLine } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'
import { SectionTitle } from '@/components/ui/misc'
import { useDb } from '@/data/db'
import { useLoc, useTr } from '@/i18n'

/** UZI/EKG protokol shablonlari — ko'rish uchun (tahrirlash keyingi bosqichda, backend bilan). */
export function ProtocolsView() {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const [sel, setSel] = useState(db.protocols[0]?.id)
  const t = db.protocols.find((p) => p.id === sel)
  const services = t ? db.services.filter((s) => s.protocolIds?.includes(t.id)) : []
  const fieldCount = (id: string) => db.protocols.find((p) => p.id === id)?.sections.reduce((n, s) => n + s.fields.length, 0) ?? 0

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Card className="h-fit overflow-hidden">
        <CardHeader title={tr('Shablonlar', 'Шаблоны')} subtitle={tr(`${db.protocols.length} ta`, `${db.protocols.length} шт.`)} />
        <ul className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
          {db.protocols.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSel(p.id)}
                className={cx('flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-sm transition', p.id === sel ? 'bg-sky-soft' : 'hover:bg-slate-50')}
              >
                {p.kind === 'ekg' ? <Activity size={16} className="text-aqua-600" /> : <ScanLine size={16} className="text-brand-500" />}
                <span className={cx('flex-1', p.id === sel ? 'font-semibold text-brand-900' : 'text-slate-700')}>{p.name}</span>
                <span className="text-xs text-slate-400 tabular-nums">{fieldCount(p.id)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      {t && (
        <Card className="overflow-hidden">
          <CardHeader
            band
            icon={t.kind === 'ekg' ? Activity : ScanLine}
            title={t.name}
            subtitle={`ID: ${t.id} · ${t.kind === 'ekg' ? 'ЭКГ' : 'УЗИ'}`}
            actions={<Badge tone="gray">{tr("Faqat ko'rish", 'Только просмотр')}</Badge>}
          />
          <CardBody className="space-y-5">
            <div className="flex items-start gap-2 rounded-xl bg-sky-soft px-3 py-2.5 text-xs text-brand-800">
              <Info size={15} className="mt-0.5 shrink-0" />
              <span>
                {tr(
                  "Protokol shablonlari klinikaning 162-1 blankalari asosida tuzilgan. Tahrirlash backend bilan birga qo'shiladi.",
                  'Шаблоны протоколов составлены по бланкам 162-1 клиники. Редактирование добавится вместе с backend.',
                )}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-slate-500">{tr('Xizmatlar:', 'Услуги:')}</span>
              {services.map((s) => (
                <Badge key={s.id} tone="blue">
                  {loc(s.name)}
                </Badge>
              ))}
            </div>
            <div>
              <div className="label">{tr("Me'yoriy xulosa", 'Заключение «норма»')}</div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{t.normalConclusion}</div>
            </div>
            {t.sections.map((s, i) => (
              <div key={i}>
                <SectionTitle>{s.title}</SectionTitle>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{tr('Maydon', 'Поле')}</th>
                        <th>{tr('Turi', 'Тип')}</th>
                        <th>{tr("Me'yor izohi", 'Норма')}</th>
                        <th>{tr("Tez to'ldirish", 'Быстрое заполнение')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.fields.map((f) => (
                        <tr key={f.id}>
                          <td className="font-medium text-slate-800">{f.label}</td>
                          <td>
                            <Badge tone={f.kind === 'number' ? 'blue' : f.kind === 'select' ? 'violet' : 'gray'}>
                              {f.kind === 'number' ? `${tr('son', 'число')}${f.unit ? `, ${f.unit}` : ''}` : f.kind === 'select' ? tr(`tanlov (${f.options?.length ?? 0})`, `выбор (${f.options?.length ?? 0})`) : tr('matn', 'текст')}
                            </Badge>
                          </td>
                          <td className="text-xs text-slate-600">{f.norm ?? '—'}</td>
                          <td className="text-xs text-slate-500">{f.normal ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  )
}
