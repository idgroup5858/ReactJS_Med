import type { FaceIdState, HrKeyResponse } from '@/domain/api'
import { http } from './http'

/** Admin: Sozlamalar → FaceID. Snapshot'ga kirmaydi (HR kaliti maxfiy) — alohida so'rovlar. */
export const faceIdApi = {
  state: () => http.get<FaceIdState>('/faceid'),
  /** to'liq HR kaliti (yo'q bo'lsa — server yaratadi) */
  key: () => http.get<HrKeyResponse>('/faceid/hr-key'),
  /** yangi kalit — eskisi bilan HR endi ulana olmaydi */
  regenerate: () => http.post<HrKeyResponse>('/faceid/hr-key'),
}
