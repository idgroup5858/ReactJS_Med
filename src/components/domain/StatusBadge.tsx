import { CheckCircle2, Clock, Loader, Wallet, XCircle } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { orderStatusLabel, visitStatusLabel } from '@/domain/labels'
import type { OrderStatus, Visit, VisitStatus } from '@/domain/types'
import { useTr } from '@/i18n'

const VISIT_TONE: Record<VisitStatus, BadgeTone> = { waiting: 'amber', in_progress: 'blue', done: 'aqua', cancelled: 'gray' }
const ORDER_TONE: Record<OrderStatus, BadgeTone> = { unpaid: 'red', queued: 'amber', in_progress: 'blue', done: 'aqua', cancelled: 'gray' }
const ICON = { waiting: Clock, queued: Clock, in_progress: Loader, done: CheckCircle2, cancelled: XCircle, unpaid: Wallet } as const

export function VisitStatusBadge({ status }: { status: VisitStatus }) {
  const tr = useTr()
  return (
    <Badge tone={VISIT_TONE[status]} icon={ICON[status]}>
      {visitStatusLabel(tr, status)}
    </Badge>
  )
}

/** Qabulning to'lov holati: to'lanmagan / bepul qayta ko'rik (to'langanda — hech narsa). */
export function VisitPaymentBadge({ visit }: { visit: Pick<Visit, 'payment'> }) {
  const tr = useTr()
  if (visit.payment === 'unpaid')
    return (
      <Badge tone="red" icon={Wallet}>
        {tr("To'lanmagan", 'Не оплачен')}
      </Badge>
    )
  if (visit.payment === 'free') return <Badge tone="violet">{tr("Qayta ko'rik · bepul", 'Повторный · бесплатно')}</Badge>
  return null
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const tr = useTr()
  return (
    <Badge tone={ORDER_TONE[status]} icon={ICON[status]}>
      {orderStatusLabel(tr, status)}
    </Badge>
  )
}
