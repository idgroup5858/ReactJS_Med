import { ArrowRightLeft, BedDouble, Check, Siren, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useMe } from '@/app/session'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { cx } from '@/components/ui/cx'
import { admit, moveBed } from '@/data/actions'
import { useDb } from '@/data/db'
import { currentBed, roomBeds, roomRate } from '@/domain/clinic'
import { fmtSum, patientShort } from '@/domain/format'
import { transportLabel } from '@/domain/labels'
import type { Diagnosis, ID, Stay } from '@/domain/types'
import { useLoc, useTr } from '@/i18n'
import { useBusy } from '@/lib/action'
import { alertError, toast } from '@/lib/swal'
import { IcdPicker } from './IcdPicker'

const TRANSPORTS: Stay['transport'][] = ['walking', 'wheelchair', 'stretcher']

/**
 * Statsionarga yotqizish (mode="admit") yoki boshqa palataga o'tkazish (mode="move").
 * Qavat → palata → bo'sh o'rin tanlanadi; band o'rinlarda bemor familiyasi ko'rinadi.
 */
export function AdmitModal({
  open,
  onClose,
  mode,
  patientId,
  visitId,
  stay,
  initialDiagnosis,
  onDone,
}: {
  open: boolean
  onClose: () => void
  mode: 'admit' | 'move'
  patientId: ID
  visitId?: ID
  /** move rejimida — joriy statsionar */
  stay?: Stay
  initialDiagnosis?: Diagnosis[]
  onDone?: (stayId: ID) => void
}) {
  const tr = useTr()
  const loc = useLoc()
  const me = useMe()
  const db = useDb()
  const floors = useMemo(() => [...db.floors].sort((a, b) => a.number - b.number), [db.floors])
  const cur = stay ? currentBed(stay) : undefined
  const curRoom = cur ? db.rooms.find((r) => r.id === cur.roomId) : undefined

  const [floorId, setFloorId] = useState<ID>(curRoom?.floorId ?? floors[0]?.id ?? '')
  const [pick, setPick] = useState<{ roomId: ID; bed: number } | null>(null)
  const [withCompanion, setWithCompanion] = useState(stay?.withCompanion ?? false)
  const [emergency, setEmergency] = useState(false)
  const [transport, setTransport] = useState<Stay['transport']>('walking')
  const [diagnosis, setDiagnosis] = useState<Diagnosis[]>(initialDiagnosis ?? [])
  const [busy, run] = useBusy()

  const rooms = db.rooms
    .filter((r) => r.active && r.floorId === floorId)
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
  const pickedRoom = pick ? db.rooms.find((r) => r.id === pick.roomId) : undefined
  const pickedType = pickedRoom ? db.roomTypes.find((t) => t.id === pickedRoom.roomTypeId) : undefined
  const companionAllowed = !!pickedType?.priceWithCompanion

  const freeOnFloor = (fid: ID) =>
    db.rooms.filter((r) => r.active && r.floorId === fid).reduce((s, r) => s + roomBeds(db, r).filter((b) => !b.stay).length, 0)

  // server xatosi (o'rin band, bemor allaqachon yotgan, palata nofaol...) — oyna, bu oyna ochiq qoladi
  const submit = () => {
    if (!pick) return alertError(tr("O'rin tanlanmagan", 'Не выбрана койка'))
    if (mode === 'admit') {
      if (!diagnosis.length) return alertError(tr('Qabul tashxisini kiriting', 'Укажите диагноз при поступлении'))
      void run(async () => {
        const s = await admit({
          patientId,
          doctorId: me.id,
          visitId,
          roomId: pick.roomId,
          bed: pick.bed,
          withCompanion: withCompanion && companionAllowed,
          emergency,
          transport,
          diagnosis,
        })
        toast(tr('Bemor statsionarga yotqizildi', 'Пациент госпитализирован'))
        onClose()
        onDone?.(s.id)
      })
    } else if (stay) {
      void run(async () => {
        await moveBed(stay.id, pick.roomId, pick.bed, withCompanion && companionAllowed)
        toast(tr("Bemor boshqa o'ringa o'tkazildi", 'Пациент переведён'))
        onClose()
        onDone?.(stay.id)
      })
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      icon={mode === 'admit' ? BedDouble : ArrowRightLeft}
      title={mode === 'admit' ? tr('Statsionarga yotqizish', 'Госпитализация') : tr("Boshqa palataga o'tkazish", 'Перевод в другую палату')}
      subtitle={
        curRoom
          ? tr(`Hozir: ${curRoom.number}-palata, ${cur?.bed}-o'rin`, `Сейчас: палата ${curRoom.number}, койка ${cur?.bed}`)
          : tr("Qavat, palata va bo'sh o'rinni tanlang", 'Выберите этаж, палату и свободную койку')
      }
      footer={
        <>
          <div className="mr-auto text-sm text-slate-500">
            {pickedRoom ? (
              <span>
                {tr('Tanlandi', 'Выбрано')}:{' '}
                <b className="text-brand-900">
                  {tr(`${pickedRoom.number}-palata · ${pick?.bed}-o'rin`, `палата ${pickedRoom.number} · койка ${pick?.bed}`)}
                </b>{' '}
                · {fmtSum(roomRate(pickedType, withCompanion && companionAllowed))}/{tr('kun', 'сут')}
              </span>
            ) : (
              tr("O'rin tanlanmagan", 'Койка не выбрана')
            )}
          </div>
          <Button variant="ghost" onClick={onClose}>
            {tr('Bekor qilish', 'Отмена')}
          </Button>
          <Button variant="primary" icon={Check} disabled={!pick} loading={busy} onClick={submit}>
            {mode === 'admit' ? tr('Yotqizish', 'Госпитализировать') : tr("O'tkazish", 'Перевести')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Tabs
          value={floorId}
          onChange={(id) => setFloorId(id)}
          items={floors.map((f) => ({ id: f.id, label: tr(`${f.number}-qavat`, `${f.number} этаж`), count: freeOnFloor(f.id) }))}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => {
            const type = db.roomTypes.find((t) => t.id === room.roomTypeId)
            const beds = roomBeds(db, room)
            const free = beds.filter((b) => !b.stay).length
            return (
              <div key={room.id} className={cx('rounded-xl border bg-white p-3', free ? 'border-slate-200' : 'border-slate-100 opacity-70')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[15px] font-semibold text-brand-950">{tr(`${room.number}-palata`, `Палата ${room.number}`)}</div>
                    <div className="text-xs text-slate-500">{loc(type?.name)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[13px] font-semibold text-brand-700 tabular-nums">{fmtSum(type?.pricePerDay ?? 0)}</div>
                    {type?.dayCare && <Badge tone="violet">{tr('Kunduzgi', 'Дневной')}</Badge>}
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  {beds.map((b) => {
                    const isCurrent = stay && b.stay?.id === stay.id
                    const selected = pick?.roomId === room.id && pick.bed === b.bed
                    return (
                      <button
                        key={b.bed}
                        type="button"
                        disabled={!!b.stay}
                        onClick={() => setPick({ roomId: room.id, bed: b.bed })}
                        title={b.patient ? patientShort(b.patient) : undefined}
                        className={cx(
                          'flex h-11 items-center gap-1.5 rounded-lg px-2 text-left text-xs transition',
                          selected
                            ? 'bg-leaf-500 text-white'
                            : b.stay
                              ? isCurrent
                                ? 'cursor-not-allowed bg-brand-50 text-brand-700 ring-1 ring-brand-300'
                                : 'cursor-not-allowed bg-slate-100 text-slate-400'
                              : 'cursor-pointer bg-sky-soft text-brand-800 ring-1 ring-brand-100 hover:ring-brand-400',
                        )}
                      >
                        {b.stay ? <UserRound size={14} className="shrink-0" /> : <BedDouble size={14} className="shrink-0" />}
                        <span className="min-w-0">
                          <span className="block font-semibold">{tr(`${b.bed}-o'rin`, `Койка ${b.bed}`)}</span>
                          <span className="block truncate text-[11px] opacity-80">
                            {isCurrent ? tr('hozirgi', 'текущая') : b.patient ? patientShort(b.patient) : tr("bo'sh", 'свободна')}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
          {!rooms.length && <div className="col-span-full py-8 text-center text-sm text-slate-400">{tr("Bu qavatda palata yo'q", 'На этаже нет палат')}</div>}
        </div>

        <div className="grid gap-4 rounded-xl bg-sky-soft/60 p-4 sm:grid-cols-2">
          <label className={cx('flex items-center gap-2.5 text-sm', companionAllowed ? 'cursor-pointer text-slate-700' : 'text-slate-400')}>
            <input
              type="checkbox"
              className="size-4 accent-brand-600"
              disabled={!companionAllowed}
              checked={withCompanion && companionAllowed}
              onChange={(e) => setWithCompanion(e.target.checked)}
            />
            <span>
              {tr('Qarovchi (hamroh) bilan', 'С сопровождающим')}
              {companionAllowed && pickedType?.priceWithCompanion ? (
                <b className="ml-1 text-brand-700">{fmtSum(pickedType.priceWithCompanion)}/{tr('kun', 'сут')}</b>
              ) : (
                <span className="ml-1 text-xs">({tr('bu palatada mumkin emas', 'недоступно в этой палате')})</span>
              )}
            </span>
          </label>
          {mode === 'admit' && (
            <>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input type="checkbox" className="size-4 accent-rose-600" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} />
                <Siren size={15} className="text-rose-500" />
                {tr('Shoshilinch (erkin) yotqizish', 'Экстренная госпитализация')}
              </label>
              <Field label={tr('Bemor qanday olib kelindi', 'Способ доставки')}>
                <select className="input" value={transport} onChange={(e) => setTransport(e.target.value as Stay['transport'])}>
                  {TRANSPORTS.map((t) => (
                    <option key={t} value={t}>
                      {transportLabel(tr, t)}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
        </div>

        {mode === 'admit' && (
          <div>
            <span className="label">
              {tr('Qabul tashxisi (MKB-10)', 'Диагноз при поступлении (МКБ-10)')}
              <span className="ml-0.5 text-rose-500">*</span>
            </span>
            <IcdPicker value={diagnosis} onChange={setDiagnosis} />
          </div>
        )}
      </div>
    </Modal>
  )
}
