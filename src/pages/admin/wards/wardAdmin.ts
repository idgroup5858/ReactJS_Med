import { roomBeds } from '@/domain/clinic'
import type { Db, Room } from '@/domain/types'
import type { LText } from '@/i18n'

/** Palatadagi hozirgi bemorlar: soni va eng katta band o'rin raqami. */
export function roomOccupancy(db: Db, room: Room): { count: number; maxBed: number } {
  const busy = roomBeds(db, room).filter((b) => b.stay)
  return { count: busy.length, maxBed: busy.reduce((m, b) => Math.max(m, b.bed), 0) }
}

/** Palata kasallik tarixlarida (chiqarilganlar ham) ishlatilganmi — hisob-kitob shunga tayanadi. */
export function roomInHistory(db: Db, roomId: string): boolean {
  return db.stays.some((s) => s.beds.some((b) => b.roomId === roomId))
}

/** Ikki tilli nomni yangilash: o'zbekcha o'zgarsa — qo'lda yozilgan kirillcha eskiradi. */
export function nextName(old: LText | undefined, uz: string, ru: string): LText {
  const name: LText = { uz: uz.trim(), ru: ru.trim() || uz.trim() }
  if (old?.oz && old.uz === name.uz) name.oz = old.oz
  return name
}

/** Raqamli maydon qiymati → son (bo'sh/noto'g'ri — NaN). */
export function toNum(v: string): number {
  const n = Number(v.replace(/\s/g, '').replace(',', '.'))
  return v.trim() === '' ? NaN : n
}
