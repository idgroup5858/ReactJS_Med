import { useSyncExternalStore } from 'react'

/**
 * Qabulxonada ochilgan (ko'rilgan / chop etilgan) natijalar — shu kompyuterda (localStorage), serverga yuborilmaydi.
 * Oxirgi [LIMIT] ta yozuv saqlanadi (natijalar faqat bugungisi ko'rsatiladi).
 */

const KEY = 'med.results.seen'
const LIMIT = 1000
const listeners = new Set<() => void>()

function read(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

let seen: ReadonlySet<string> = read()

export function getSeenResults(): ReadonlySet<string> {
  return seen
}

export function markResultsSeen(ids: string[]): void {
  const fresh = ids.filter((id) => !seen.has(id))
  if (!fresh.length) return
  seen = new Set([...seen, ...fresh].slice(-LIMIT))
  try {
    localStorage.setItem(KEY, JSON.stringify([...seen]))
  } catch {
    // saqlash bloklangan — shu sessiyada xotirada qoladi
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // boshqa tab'da belgilansa — shu yerda ham
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return
    seen = read()
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useSeenResults(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, getSeenResults)
}
