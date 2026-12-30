import { cancelOrder, resumeOrder, stopOrder } from '@/data/actions'
import { canCancelOrder, canResumeCourse, isCourseOrder, isOpenCourse, stopCourse } from '@/domain/clinic'
import { nowISO } from '@/domain/dates'
import { fmtSum } from '@/domain/format'
import type { Db, Order, Role } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { confirmDialog, toast } from '@/lib/swal'

const EDIT_ROLES: Role[] = ['doctor', 'admin']
const STOP_ROLES: Role[] = ['doctor', 'admin', 'reception', 'physio']
const CANCEL_ROLES: Role[] = ['doctor', 'admin', 'reception']

/** Vrach kursni tahrirlay oladi (server ham shunday tekshiradi). */
export function canEditCourse(o: Order, role: Role): boolean {
  return isCourseOrder(o) && o.status !== 'cancelled' && !o.stopped && EDIT_ROLES.includes(role)
}

export function canStopCourse(o: Order, role: Role): boolean {
  return isOpenCourse(o) && STOP_ROLES.includes(role)
}

export function canReopenCourse(db: Pick<Db, 'stays'>, o: Order, role: Role): boolean {
  return STOP_ROLES.includes(role) && canResumeCourse(o, db.stays.find((s) => s.id === o.stayId))
}

/** Statsionar bemorning hali boshlanmagan tekshiruvi (tahlil, UZI, EKG...) bekor qilinadi; kurs — `canStopCourse`. */
export function canCancelStayOrder(o: Order, role: Role): boolean {
  return o.billing === 'stay' && !isCourseOrder(o) && canCancelOrder(o) && CANCEL_ROLES.includes(role)
}

/** Statsionar tekshiruvini bekor qilish — tasdiqlash oynasi bilan. */
export function useCancelOrder() {
  const tr = useTr()
  const loc = useLoc()
  const [busy, run] = useBusy()
  const cancel = async (o: Order) => {
    const ok = await confirmDialog(
      tr('Buyurtma bekor qilinsinmi?', 'Отменить назначение?'),
      tr(`${loc(o.title)} — hisobdan ${fmtSum(o.total)} chiqariladi`, `${loc(o.title)} — из счёта уйдёт ${fmtSum(o.total)}`),
      tr('Ha, bekor qilish', 'Да, отменить'),
      true,
      tr("Yo'q", 'Нет'),
    )
    if (!ok) return
    await run(async () => {
      await cancelOrder(o.id)
      toast(tr('Bekor qilindi', 'Отменено'), 'info')
    })
  }
  return { busy, cancel }
}

/** Kursni tugatish va qayta ochish — tasdiqlash oynasi bilan (summa qanday o'zgarishi yoziladi). */
export function useCourseActions() {
  const tr = useTr()
  const [busy, run] = useBusy()

  const stop = async (o: Order) => {
    const held = o.sessions?.length ?? 0
    const after = stopCourse(o, '', nowISO())
    const text = o.paid
      ? tr(
          `${held}/${o.qty} seans o'tgan. Bu kurs uchun to'lov qilingan — summa o'zgarmaydi, kurs faqat ro'yxatdan chiqadi.`,
          `Проведено ${held}/${o.qty}. Курс уже оплачен — сумма не изменится, курс просто уйдёт из списка.`,
        )
      : held
        ? tr(
            `${held}/${o.qty} seans o'tgan. Faqat o'tgan seanslar hisoblanadi: ${fmtSum(after.total)}`,
            `Проведено ${held}/${o.qty}. Будут посчитаны только проведённые сеансы: ${fmtSum(after.total)}`,
          )
        : tr("Hali seans o'tmagan — kurs bekor qilinadi, puli hisoblanmaydi.", 'Сеансов ещё не было — курс отменится, деньги не начисляются.')
    if (!(await confirmDialog(tr('Kurs tugatilsinmi?', 'Завершить курс?'), text, tr('Tugatish', 'Завершить'), true))) return
    await run(async () => {
      await stopOrder(o.id)
      toast(tr('Kurs tugatildi', 'Курс завершён'))
    })
  }

  const resume = async (o: Order) => {
    if (!o.stopped) return
    const ok = await confirmDialog(
      tr('Kurs davom ettirilsinmi?', 'Продолжить курс?'),
      tr(`Rejadagi ${o.stopped.qty} seans qayta tiklanadi (o'tgani: ${o.sessions?.length ?? 0}).`, `Вернётся план: ${o.stopped.qty} сеанс. (проведено: ${o.sessions?.length ?? 0}).`),
      tr('Davom ettirish', 'Продолжить'),
    )
    if (!ok) return
    await run(async () => {
      await resumeOrder(o.id)
      toast(tr('Kurs qayta ochildi', 'Курс открыт снова'))
    })
  }

  return { busy, stop, resume }
}
