import { cx } from '@/components/ui/cx'
import type { Order, ProtocolTemplate } from '@/domain/types'
import { useTr } from '@/i18n'
import { protocolFieldFlag } from '@/pages/lab/labUtil'

/**
 * Tayyor UZI/EKG protokoli (faqat to'ldirilgan maydonlar): chop etish va ochiq sahifa uchun.
 * `compact` — mobil ko'rinish (ochiq sahifa).
 */
export function ProtocolView({ order, templates, compact }: { order: Order; templates: ProtocolTemplate[]; compact?: boolean }) {
  const tr = useTr()
  const values = order.protocol?.values ?? {}
  const has = (t: ProtocolTemplate, id: string) => !!values[`${t.id}.${id}`]?.trim()

  return (
    <div className={compact ? 'space-y-4' : 'space-y-3'}>
      {templates.map((t) => {
        const sections = t.sections.map((s) => ({ ...s, fields: s.fields.filter((f) => has(t, f.id)) })).filter((s) => s.fields.length)
        // bo'sh bo'lim qog'ozga chiqmaydi, lekin ekranda (qabulxona, chop etishdan oldin) ogohlantiriladi
        if (!sections.length)
          return compact || templates.length < 2 ? null : (
            <div key={t.id} className="no-print rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
              <b>{t.name}</b>: {tr("natija kiritilmagan — UZI vrachi to'ldirishi kerak", 'результат не введён — должен заполнить врач УЗД')}
            </div>
          )
        // chop etishda bo'linishi mumkin (aks holda butun bayonnoma keyingi varaqqa o'tib, bo'sh joy qolardi):
        // maydonlar bo'linmaydi, sarlavhalar o'z mazmunidan ajralmaydi
        return (
          <section key={t.id}>
            {templates.length > 1 || compact ? (
              <div className={cx('font-bold text-brand-900 uppercase break-after-avoid', compact ? 'mb-1.5 text-[13px]' : 'mb-1 border-b border-brand-200 pb-0.5 text-[12.5px]')}>{t.name}</div>
            ) : null}
            <div className={compact ? 'space-y-3' : 'space-y-1.5'}>
              {sections.map((s, si) => (
                <div key={si}>
                  {s.title !== t.name && (
                    <div className={cx('font-semibold text-slate-700 break-after-avoid', compact ? 'mb-1 text-[12px] uppercase' : 'text-[12px] italic')}>{s.title}</div>
                  )}
                  {compact ? (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white">
                      {s.fields.map((f) => {
                        const v = values[`${t.id}.${f.id}`]
                        const flag = protocolFieldFlag(f, v)
                        return (
                          <div key={f.id} className="flex items-start gap-3 px-3 py-2">
                            <div className="min-w-0 flex-1 text-[13px] text-slate-600">
                              {f.label}
                              {f.norm && (
                                <div className="text-[11px] text-slate-400">
                                  {tr("me'yor", 'норма')}: {f.norm}
                                </div>
                              )}
                            </div>
                            <div className={cx('max-w-[55%] text-right text-[13.5px] font-semibold', flag ? 'text-rose-700' : 'text-brand-950')}>
                              {v} {f.unit && <span className="text-[11px] font-normal text-slate-500">{f.unit}</span>}
                              {flag === 'high' ? ' ↑' : flag === 'low' ? ' ↓' : ''}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-x-6 text-[12px] leading-relaxed">
                      {s.fields.map((f) => {
                        const v = values[`${t.id}.${f.id}`]
                        const flag = protocolFieldFlag(f, v)
                        return (
                          <div key={f.id} className={cx('break-inside-avoid', f.kind === 'textarea' && 'col-span-2')}>
                            <span className="text-slate-600">{f.label}:</span>{' '}
                            <b className={flag ? 'underline' : undefined}>
                              {v}
                              {f.unit ? ` ${f.unit}` : ''}
                              {flag === 'high' ? ' ↑' : flag === 'low' ? ' ↓' : ''}
                            </b>
                            {f.norm && <span className="text-[10.5px] text-slate-400"> (н. {f.norm})</span>}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )
      })}

      {order.protocol?.conclusion && (
        <div className={compact ? 'rounded-xl bg-sky-soft px-3 py-2.5' : 'mt-3 border-t border-slate-300 pt-2 break-inside-avoid'}>
          <div className={cx('font-bold uppercase', compact ? 'text-[11.5px] tracking-wide text-brand-700' : 'text-[12.5px] text-brand-900')}>{tr('Xulosa', 'Заключение')}</div>
          <div className={cx('whitespace-pre-line', compact ? 'mt-0.5 text-[14px] font-medium text-brand-950' : 'mt-0.5 text-[13px] font-semibold')}>{order.protocol.conclusion}</div>
        </div>
      )}
      {order.protocol?.recommendation && (
        <div className={compact ? 'px-1' : 'break-inside-avoid'}>
          <div className={cx('font-bold uppercase', compact ? 'text-[11.5px] tracking-wide text-brand-700' : 'text-[12.5px] text-brand-900')}>{tr('Tavsiyalar', 'Рекомендации')}</div>
          <div className="mt-0.5 text-[13px] whitespace-pre-line">{order.protocol.recommendation}</div>
        </div>
      )}
    </div>
  )
}
