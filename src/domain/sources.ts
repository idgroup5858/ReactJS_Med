import type { Db, Patient, PatientSource } from './types'

/**
 * Bemor manbasi tafsilotlari (`Patient.sourceNote`): bir kanal / banner / klinika har xil yozilishi mumkin
 * ("Shifo Med", "shifo  med") — guruhlashda katta-kichik harf, ortiqcha bo'shliq va tutuq belgisi farqi hisobga olinmaydi.
 */

const tidy = (note: string): string => note.trim().replace(/\s+/g, ' ')

export const sourceNoteKey = (note: string): string => tidy(note).replace(/[‘’ʻʼ`´]/g, "'").toLowerCase()

export interface SourceNoteGroup {
  key: string
  /** ko'rsatiladigan shakli — guruhda eng ko'p yozilgani ('' — tafsilotsiz) */
  note: string
  patients: Patient[]
}

/** Bemorlar tafsilot bo'yicha guruhlarga — ko'p bemorlisi birinchi. */
export function groupBySourceNote(patients: Patient[]): SourceNoteGroup[] {
  const groups = new Map<string, { forms: Map<string, number>; patients: Patient[] }>()
  for (const p of patients) {
    const note = tidy(p.sourceNote ?? '')
    const key = sourceNoteKey(note)
    const g = groups.get(key) ?? { forms: new Map<string, number>(), patients: [] }
    g.forms.set(note, (g.forms.get(note) ?? 0) + 1)
    g.patients.push(p)
    groups.set(key, g)
  }
  return [...groups.entries()]
    .map(([key, g]) => ({ key, note: [...g.forms.entries()].sort((a, b) => b[1] - a[1])[0][0], patients: g.patients }))
    .sort((a, b) => b.patients.length - a.patients.length || a.note.localeCompare(b.note))
}

/** Bemor formasidagi takliflar: shu manba bo'yicha avval yozilgan tafsilotlar, ko'p ishlatilgani birinchi. */
export function sourceNoteSuggestions(db: Db, source: PatientSource, limit = 50): string[] {
  return groupBySourceNote(db.patients.filter((p) => p.source === source && p.sourceNote))
    .slice(0, limit)
    .map((g) => g.note)
}
