import { useSyncExternalStore } from 'react'
import { ApiError, http } from '@/api/http'
import type { CommandResponse, Patch, SnapshotResponse } from '@/domain/api'
import { registerCategories } from '@/domain/categories'
import type { ClinicSettings, Db } from '@/domain/types'

/**
 * Serverdagi bazaning brauzerdagi nusxasi (NestJS_Med). Sahifalar avvalgidek o'qiydi:
 *   const db = useDb()   (komponentda)   ·   getDb()   (oddiy funksiyada)
 *
 * Kirgandan keyin `GET /api/snapshot` → butun holat va `rev`. Har bir amal — REST so'rov (`data/actions.ts`), javobdagi
 * `patch` darhol qo'llanadi; boshqa ekranlardagi o'zgarishlar socket orqali keladi (`components/layout/DataGate`).
 * Patch'lar `rev` tartibida: o'zi yuborgan amal javobi va socket'dagi nusxasi bir marta qo'llanadi; oraliq yo'qolsa
 * (internet uzilgan) — snapshot qaytadan olinadi.
 */

export type DbStatus = 'idle' | 'loading' | 'ready' | 'error'

interface DbState {
  status: DbStatus
  db: Db
  rev: number
  error: ApiError | null
}

const EMPTY_SETTINGS: ClinicSettings = {
  name: 'XORAZM VITA MED',
  legalName: '',
  address: '',
  phone: '',
  chiefDoctor: '',
  freeFollowUpDays: 10,
  defaultConsultPrice: 0,
  defaultSharePercent: 0,
  massageUnitPrice: 0,
  massageMinutes: [],
}

export const EMPTY_DB: Db = {
  seed: '',
  settings: EMPTY_SETTINGS,
  staff: [],
  specialties: [],
  categories: [],
  services: [],
  labTests: [],
  protocols: [],
  floors: [],
  roomTypes: [],
  rooms: [],
  patients: [],
  visits: [],
  orders: [],
  payments: [],
  stays: [],
  prescriptions: [],
  taskMarks: [],
  shifts: [],
  payrolls: [],
  equipment: [],
  stockItems: [],
  stockMoves: [],
  expenses: [],
  counters: { card: 0, stay: 0, order: 0, payment: 0 },
}

let state: DbState = { status: 'idle', db: EMPTY_DB, rev: 0, error: null }
const listeners = new Set<() => void>()

function setState(next: DbState): void {
  state = next
  registerCategories(state.db.categories)
  listeners.forEach((l) => l())
  settleWaiters()
}

/** `commit` kutayotgan amallar: shu rev qo'llanganda (yoki baza yopilganda / snapshot qaytadan olinganda) davom etadi. */
const waiters = new Set<{ rev: number; done: () => void }>()

function settleWaiters(): void {
  for (const w of waiters) if (state.status !== 'ready' || state.rev >= w.rev) w.done()
}

function waitForRev(rev: number): Promise<void> {
  if (state.status !== 'ready' || state.rev >= rev) return Promise.resolve()
  return new Promise((resolve) => {
    const waiter = {
      rev,
      done: () => {
        window.clearTimeout(timer)
        waiters.delete(waiter)
        resolve()
      },
    }
    // ulanish butunlay yo'q bo'lsa ham amal "osilib" qolmasin — patch keyinroq yoki snapshot bilan keladi
    const timer = window.setTimeout(waiter.done, 5000)
    waiters.add(waiter)
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getState = () => state
const getDbOnly = () => state.db

export function useDb(): Db {
  return useSyncExternalStore(subscribe, getDbOnly)
}

export function getDb(): Db {
  return state.db
}

/** Yuklanish holati (DataGate uchun). */
export function useDbState(): DbState {
  return useSyncExternalStore(subscribe, getState)
}

// ───────────────────────── patch'lar ─────────────────────────

type Row = { id: string }

function applyOne(db: Db, patch: Patch): Db {
  const next = { ...db } as Record<string, unknown> & Db
  for (const [name, rows] of Object.entries(patch.upsert ?? {}) as [string, Row[]][]) {
    const list = [...((next[name] as Row[] | undefined) ?? [])]
    const index = new Map(list.map((r, i) => [r.id, i]))
    for (const row of rows) {
      const i = index.get(row.id)
      if (i === undefined) {
        index.set(row.id, list.length)
        list.push(row)
      } else list[i] = row
    }
    next[name] = list
  }
  for (const [name, ids] of Object.entries(patch.remove ?? {}) as [string, string[]][]) {
    const drop = new Set(ids)
    next[name] = ((next[name] as Row[] | undefined) ?? []).filter((r) => !drop.has(r.id))
  }
  if (patch.settings) next.settings = patch.settings
  if (patch.counters) next.counters = patch.counters
  return next
}

/** Hali qo'llab bo'lmaydigan (oldingisi kelmagan) patch'lar: rev → patch. */
const pending = new Map<number, Patch>()
/** Serverdagi ma'lum eng katta rev (socket `ready`, patch'lar) — o'zimizniki undan kichik bo'lsa, nimadir yo'qolgan. */
let knownRev = 0
let gapTimer: number | undefined

/**
 * Server bazasi qayta yaratilgan / tiklangan (`refreshDb(true)`): `forceWanted` — shunday so'rovlar soni,
 * `forceDone` — shulardan nechtasigacha snapshot to'liq almashtirildi. Almashtirish kutilayotganda kelgan patch'lar
 * yangi bazaniki — ularning rev'i eski holatnikidan kichik bo'lishi mumkin: tashlanmaydi, snapshot'gacha yig'iladi.
 */
let forceWanted = 0
let forceDone = 0
/** snapshot so'rovi yuborilgandan beri server aytgan eng katta rev (`ready`, amal javoblari, patch'lar) */
let seenDuringLoad = 0
const replacing = () => forceWanted > forceDone
/** almashtirish uchun snapshot olinmadi (tarmoq) — qayta urinish */
let retryTimer: number | undefined

function drain(): void {
  // yig'ilgan patch'lar yangi bazaga tegishli — eski holatga qo'llanmaydi (va "eski" deb o'chirilmaydi)
  if (replacing()) return
  let { db, rev } = state
  let changed = false
  for (;;) {
    const next = pending.get(rev + 1)
    if (!next) break
    pending.delete(rev + 1)
    db = applyOne(db, next)
    rev = next.rev
    changed = true
  }
  for (const r of [...pending.keys()]) if (r <= rev) pending.delete(r)
  if (changed) setState({ ...state, db, rev })
  if (!pending.size && rev >= knownRev) {
    window.clearTimeout(gapTimer)
    gapTimer = undefined
  } else if (gapTimer === undefined) {
    // oraliq to'lmadi (patch yo'qolgan yoki ulanish oralig'ida o'tib ketgan) — biroz kutib, snapshot qaytadan.
    // Taymer har yangi patch'da qayta boshlanmaydi: doimiy oqimda ham 1.5 s dan keyin albatta yangilanadi.
    gapTimer = window.setTimeout(() => {
      gapTimer = undefined
      void refreshDb()
    }, 1500)
  }
}

/** Server kamida shu rev'da (amal javobi): undan orqadamiz — yetishmagan patch'lar kutiladi / snapshot olinadi. */
function noteRev(rev: number): void {
  knownRev = Math.max(knownRev, rev)
  seenDuringLoad = Math.max(seenDuringLoad, rev)
  if (state.status === 'ready') drain()
}

/**
 * Socket ulanganda server aytgan joriy rev. Serverniki biznikidan kichik — baza qayta yaratilgan / tiklangan:
 * snapshot to'liq almashtiriladi (aks holda keyingi patch'lar "eski" deb tashlanib ketardi).
 */
export function noteServerRev(rev: number): void {
  if (state.status === 'ready' && rev < state.rev && !replacing()) {
    knownRev = rev
    void replaceAll()
    return
  }
  noteRev(rev)
}

/** Server bazasi boshqa (qayta yaratilgan / tiklangan): eski patch'lar tashlanadi, snapshot to'liq almashtiriladi. */
function replaceAll(): Promise<void> {
  pending.clear()
  return refreshDb(true)
}

const isEmptyPatch = (p: Patch) => !p.upsert && !p.remove && !p.settings && !p.counters && !p.reload

/** Patch'ni qo'llash (amal javobi yoki socket). Takrori va eskisi e'tiborsiz; oldingisi kelmagan bo'lsa — kutadi. */
export function applyPatch(patch: Patch | undefined): void {
  if (!patch) return
  if (patch.reload) {
    void replaceAll()
    return
  }
  // hech narsa o'zgartirmagan amal javobi (`{ rev }` — serverdagi joriy rev): bu rev'dagi haqiqiy patch emas,
  // faqat "server kamida shu yerda" degani — uni patch o'rniga qo'ysak, boshqa xodimning shu rev'dagi o'zgarishi
  // yo'qolardi
  if (isEmptyPatch(patch)) {
    noteRev(patch.rev)
    return
  }
  // almashtirish kutilayotganda eski holat rev'i bilan solishtirib bo'lmaydi — yangi baza rev'i kichikroq bo'lishi mumkin
  if (patch.rev <= state.rev && state.status === 'ready' && !replacing()) return
  knownRev = Math.max(knownRev, patch.rev)
  seenDuringLoad = Math.max(seenDuringLoad, patch.rev)
  pending.set(patch.rev, patch)
  if (state.status === 'ready') drain()
}

/**
 * Amal javobi: patch qo'llanadi, natija qaytadi. Oldingi patch (boshqa xodimning amali) hali socket'dan kelmagan
 * bo'lsa — navbat to'lguncha kutadi, shunda `await action()` dan keyin `getDb()` / ekran yangi holatni ko'rsatadi
 * (masalan, yangi bemor sahifasiga o'tganda "topilmadi" chiqmaydi).
 */
export async function commit<T>(response: CommandResponse<T>): Promise<T> {
  const patch = response.patch
  applyPatch(patch)
  if (patch && !patch.reload) await waitForRev(patch.rev)
  return response.result
}

// ───────────────────────── yuklash ─────────────────────────

let inflight: Promise<void> | null = null
let again = false
/** chiqish / qayta kirishda +1: eski sessiyaning hali kelmagan javoblari yangi holatga aralashmasin */
let generation = 0

async function load(gen: number): Promise<void> {
  // almashtirish so'ralgan bo'lsa (shu yoki avvalgi muvaffaqiyatsiz urinishda) — snapshot eski rev bilan kelsa ham olinadi
  const target = forceWanted
  const replace = target > forceDone
  // so'rov yuborilganda kutib turgan patch'lar: snapshot ularni allaqachon o'z ichiga oladi (yoki eski bazaniki)
  const before = new Set(pending.values())
  seenDuringLoad = 0
  try {
    const snap = await http.get<SnapshotResponse>('/snapshot')
    if (gen !== generation || state.status === 'idle') return // yuklanayotganda chiqib ketilgan
    const ready = state.status === 'ready'
    // demo qayta yaratilgan (`seed` belgisi boshqa) yoki server bazasi tiklangan: eski patch'lar endi tegishli emas
    const fresh = replace || (ready && snap.db.seed !== state.db.seed)
    // so'rov yo'lda bo'lganda socket'dan yangiroq patch'lar kelib qo'llangan — eski snapshot ularni o'chirmasin
    if (ready && !fresh && snap.rev < state.rev) {
      drain()
      return
    }
    if (fresh) {
      // so'rov yo'lda bo'lganda kelib yig'ilganlardan faqat snapshot'dan keyingilari qoladi
      for (const [rev, patch] of [...pending]) if (rev <= snap.rev || before.has(patch)) pending.delete(rev)
      // so'rov yo'lda bo'lganda server aytgan rev (masalan, qayta ulanishdagi `ready`) ham saqlanadi: snapshot undan
      // orqada bo'lsa — oraliq taymeri yetishmaganini oladi
      knownRev = Math.max(snap.rev, seenDuringLoad, ...pending.keys())
    } else knownRev = Math.max(knownRev, snap.rev) // birinchi yuklashda socket'dan kelib turganlar saqlanadi
    if (replace) forceDone = target
    window.clearTimeout(retryTimer)
    retryTimer = undefined
    setState({ status: 'ready', db: { ...EMPTY_DB, ...snap.db }, rev: snap.rev, error: null })
    drain()
  } catch (error) {
    if (gen !== generation || state.status === 'idle') return
    const apiError = error instanceof ApiError ? error : new ApiError(0, 'unknown', String(error))
    // allaqachon yuklangan bo'lsa — eski ma'lumot qoladi (vaqtinchalik uzilish), birinchi yuklashda — xato ekrani
    if (state.status === 'ready') {
      console.warn('Baza yangilanmadi:', apiError.message)
      // server bazasi almashgan, yangisi olinmadi: eski holatda qolib ketmaslik uchun biroz kutib yana urinadi
      if (replacing() && retryTimer === undefined) {
        retryTimer = window.setTimeout(() => {
          retryTimer = undefined
          void refreshDb()
        }, 3000)
      }
    } else setState({ ...state, status: 'error', error: apiError })
  }
}

/** Kirgandan keyin: snapshot (allaqachon yuklangan bo'lsa — hech narsa). */
export function openDb(): Promise<void> {
  if (state.status === 'ready' || state.status === 'loading') return inflight ?? Promise.resolve()
  setState({ ...state, status: 'loading', error: null })
  return refreshDb()
}

/**
 * Snapshot'ni qaytadan olish (qayta ulanish, patch yo'qolishi, demo qayta yaratilishi). `replace` — server bazasi
 * qayta yaratilgan: snapshot rev'i biznikidan kichik bo'lsa ham almashtiriladi.
 */
export function refreshDb(replace = false): Promise<void> {
  if (state.status === 'idle') return Promise.resolve()
  if (replace) forceWanted += 1
  if (inflight) {
    again = true
    return inflight
  }
  const gen = generation
  const run: Promise<void> = (async () => {
    do {
      again = false
      await load(gen)
    } while (again && gen === generation && state.status !== 'idle')
  })().finally(() => {
    if (inflight === run) inflight = null
  })
  inflight = run
  return run
}

/** Chiqishda: xodim ma'lumoti xotirada qolmasin. */
export function closeDb(): void {
  generation += 1
  pending.clear()
  knownRev = 0
  forceWanted = 0
  forceDone = 0
  again = false
  window.clearTimeout(gapTimer)
  gapTimer = undefined
  window.clearTimeout(retryTimer)
  retryTimer = undefined
  inflight = null
  setState({ status: 'idle', db: EMPTY_DB, rev: 0, error: null })
}

/** Demo ma'lumotlarni boshidan yaratish (Sozlamalar → "Demo ma'lumotlarni tiklash", faqat admin, DEMO=1). */
export async function resetDb(): Promise<void> {
  await http.post('/demo/reset')
  await replaceAll()
}

let seq = 0
/** Qisqa noyob id (katalog yozuvlari uchun — server ham shu id bilan saqlaydi). */
export function uid(prefix = ''): string {
  seq = (seq + 1) % 1296
  return prefix + Date.now().toString(36) + seq.toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 6)
}
