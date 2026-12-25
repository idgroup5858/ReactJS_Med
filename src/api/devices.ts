import { sessionToken } from '@/app/session'
import type { ApiErrorBody } from '@/domain/api'
import { ApiError, http, SERVER_URL } from './http'

/**
 * «Apparatlar» bo'limi (EKG / UZI ulash). Alohida — snapshot'ga va umumiy tiplarga kirmaydi; bo'lim olib tashlansa,
 * shu fayl, `pages/devices` va menyu / yo'l qatorlari o'chiriladi. Backend nusxasi: `NestJS_Med/src/devices/devices.types.ts`.
 */

export type DeviceKind = 'ekg' | 'uzi'

export interface DicomSummary {
  patientName?: string
  patientId?: string
  accession?: string
  studyDate?: string
  modality?: string
  sopClass?: string
  transferSyntax?: string
  rows?: number
  columns?: number
  frames?: number
  photometric?: string
  manufacturer?: string
  model?: string
  callingAe?: string
}

export interface DeviceFile {
  id: string
  kind: DeviceKind
  name: string
  ext: string
  size: number
  remote: string
  receivedAt: string
  preview?: 'jpg' | 'png'
  incomplete?: boolean
  isPdf?: boolean
  ftpPath?: string
  dicom?: DicomSummary
}

export interface ListenerStatus {
  state: 'off' | 'listening' | 'error'
  code?: string
  error?: string
  since?: string
}

export interface DeviceEvent {
  at: string
  kind: DeviceKind
  level: 'info' | 'warn' | 'error'
  text: string
  remote?: string
}

export interface DevicesState {
  enabled: boolean
  addresses: string[]
  dir: string
  allow: string[]
  ekg: {
    status: ListenerStatus
    port: number
    user: string
    password?: string
    passwordFromEnv: boolean
    pasv: string
    files: DeviceFile[]
  }
  uzi: {
    status: ListenerStatus
    port: number
    aeTitle: string
    files: DeviceFile[]
  }
  events: DeviceEvent[]
}

export const devicesApi = {
  state: () => http.get<DevicesState>('/devices'),
  /** admin: qabul qiluvchilarni qayta ishga tushirish */
  restart: () => http.post<DevicesState>('/devices/restart'),
  /** admin: yangi FTP parol */
  regeneratePassword: () => http.post<DevicesState>('/devices/ekg/password'),
}

/** Apparat faylini (token bilan) yuklab, brauzerda ochiladigan `blob:` manzil qaytaradi. */
export async function deviceFileUrl(id: string, preview = false): Promise<string> {
  const token = sessionToken()
  let res: Response
  try {
    res = await fetch(`${SERVER_URL}/api/devices/files/${encodeURIComponent(id)}${preview ? '/preview' : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
  } catch {
    throw new ApiError(0, 'network', 'network')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as Partial<ApiErrorBody> | null
    throw new ApiError(res.status, body?.code ?? 'unknown', body?.message ?? `HTTP ${res.status}`, body?.text, body?.detail)
  }
  return URL.createObjectURL(await res.blob())
}
