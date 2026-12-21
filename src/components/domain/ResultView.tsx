import { Eye, FlaskConical, Printer, ScanLine } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/Modal'
import { useDb } from '@/data/db'
import { fmtDateTime, staffName } from '@/domain/format'
import { categoryLabel } from '@/domain/labels'
import type { Db, ID, Order } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { ProtocolView } from '@/pages/diagnostics/ProtocolView'
import { labPrintPath, labSheetOrders, orderLabTest, orderTemplates } from '@/pages/lab/labUtil'
import { LabResultsTable } from '@/pages/lab/LabResultsView'

/** Natijasi bor yo'llanma turi (tayyor bo'lsa). */
export function resultKind(o: Order): 'lab' | 'protocol' | undefined {
  if (o.status !== 'done') return undefined
  if (o.category === 'lab' || o.category === 'ifa') return 'lab'
  if (o.category === 'uzi' || o.category === 'ekg') return 'protocol'
  return undefined
}

/** Chop etish havolasi. Tahlil — guruhdoshlari bilan bitta varaqda (`labSheetOrders`). */
export function resultPrintHref(db: Db, o: Order): string | undefined {
  const kind = resultKind(o)
  return kind === 'lab' ? labPrintPath(labSheetOrders(db, o)) : kind === 'protocol' ? `/print/protocol/${o.id}` : undefined
}

/** Natija mazmuni (laboratoriya jadvali yoki UZI/EKG bayonnomasi) — oyna va kasallik tarixi uchun ([print] — chop etish: tahlil nomlari rus tilida). */
export function ResultBody({ order, print }: { order: Order; print?: boolean }) {
  const db = useDb()
  const tr = useTr()
  const patient = db.patients.find((p) => p.id === order.patientId)
  const kind = resultKind(order)
  if (!patient || !kind) return <div className="text-sm text-slate-500">{tr('Natija hali tayyor emas', 'Результат ещё не готов')}</div>
  return kind === 'lab' ? <LabResultsTable order={order} test={orderLabTest(db, order)} patient={patient} print={print} /> : <ProtocolView order={order} templates={orderTemplates(db, order)} />
}

/** Natijani ko'rish oynasi. */
export function ResultModal({ order, onClose, onPrint }: { order: Order | undefined; onClose: () => void; onPrint?: () => void }) {
  const tr = useTr()
  const loc = useLoc()
  const db = useDb()
  const href = order && resultPrintHref(db, order)
  const executor = order && db.staff.find((s) => s.id === order.executorId)
  return (
    <Modal
      open={!!order}
      onClose={onClose}
      size="lg"
      icon={order && resultKind(order) === 'protocol' ? ScanLine : FlaskConical}
      title={order ? loc(order.title) : ''}
      subtitle={
        order && (
          <span className="flex flex-wrap items-center gap-x-2">
            <span>{categoryLabel(tr, order.category)}</span>
            {order.doneAt && <span>· {fmtDateTime(order.doneAt)}</span>}
            {executor && <span>· {staffName(executor)}</span>}
          </span>
        )
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr('Yopish', 'Закрыть')}
          </Button>
          {href && (
            <Button
              variant="secondary"
              icon={Printer}
              onClick={() => {
                onPrint?.()
                window.open(href, '_blank')
              }}
            >
              {tr('Chop etish', 'Печать')}
            </Button>
          )}
        </>
      }
    >
      {order && (
        <div className="space-y-3">
          <ResultBody order={order} />
          {resultKind(order) === 'lab' && (
            <div className="flex flex-wrap gap-2 text-[11.5px] text-slate-500">
              <Badge tone="red">↑ {tr("me'yordan yuqori", 'выше нормы')}</Badge>
              <Badge tone="blue">↓ {tr("me'yordan past", 'ниже нормы')}</Badge>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/**
 * "Ko'rish" + "Chop etish" tugmalari (natija tayyor bo'lsa).
 * `onUse` — ko'rilgan/chop etilgan natijalar: ko'rishda — shu natija, chop etishda — varaqqa chiqqanlarning hammasi.
 */
export function ResultActions({ order, compact, className, onUse }: { order: Order; compact?: boolean; className?: string; onUse?: (ids: ID[]) => void }) {
  const tr = useTr()
  const db = useDb()
  const [open, setOpen] = useState(false)
  const href = resultPrintHref(db, order)
  if (!href) return null
  const printed = () => onUse?.(labSheetOrders(db, order).map((o) => o.id))
  const btn = 'inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50'
  return (
    <span className={cx('inline-flex items-center gap-0.5', className)} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className={btn}
        onClick={() => {
          setOpen(true)
          onUse?.([order.id])
        }}
        title={tr("Natijani ko'rish", 'Посмотреть результат')}
      >
        <Eye size={14} />
        {!compact && tr("Ko'rish", 'Просмотр')}
      </button>
      {/* rel="opener" — yangi tab'ga sessiya (sessionStorage) o'tsin */}
      <a href={href} target="_blank" rel="opener" className={btn} onClick={printed} title={tr('Natijani chop etish', 'Печать результата')}>
        <Printer size={14} />
        {!compact && tr('Chop etish', 'Печать')}
      </a>
      <ResultModal order={open ? order : undefined} onClose={() => setOpen(false)} onPrint={printed} />
    </span>
  )
}
