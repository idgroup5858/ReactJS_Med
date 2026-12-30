import { http } from '@/api/http'
import { replaceToken, withTokenRenewal } from '@/app/session'
import type { CommandResponse, PasswordResponse } from '@/domain/api'
import {
  PATIENT_UNSET,
  PRESCRIPTION_UNSET,
  SETTINGS_UNSET,
  VISIT_UNSET,
  type AdmitInput,
  type CatalogKey,
  type ChangePasswordInput,
  type DepositInput,
  type DischargeInput,
  type EditOrderInput,
  type EquipmentInput,
  type ExpenseInput,
  type FixTaskMarkInput,
  type MarkTaskInput,
  type OrderItemInput,
  type PatchBody,
  type PatientInput,
  type PrescriptionInput,
  type PrescriptionPatch,
  type ProfileInput,
  type SettingsPatch,
  type StockItemInput,
  type StockReceiptInput,
  type StockWriteOffInput,
  type StaffInput,
  type VisitPatch,
} from '@/domain/inputs'
import type { CheckoutInput } from '@/domain/payments'
import type {
  CategoryPercents,
  Db,
  Equipment,
  Expense,
  ID,
  ISODate,
  LabResult,
  NurseShift,
  Order,
  Patient,
  Payment,
  Prescription,
  ProtocolResult,
  ServiceCategoryDef,
  Specialty,
  Staff,
  StockItem,
  StockMove,
  Stay,
  TaskMark,
  TaskStatus,
  Visit,
} from '@/domain/types'
import { commit } from './db'

/**
 * Barcha biznes amallari — serverga REST so'rov (NestJS_Med). Javobdagi patch darhol qo'llanadi (`commit`), xuddi
 * shu patch socket orqali boshqa ekranlarga ham ketadi. Xato bo'lsa — `ApiError` (serverning matni bilan):
 * sahifalar `lib/action.ts` (`useBusy` / `runAction`) orqali chaqiradi.
 *
 * Amalni KIM bajargani (`by`, `executorId`, `nurseId`, ...) serverda tokendan olinadi — eski imzolardagi bu
 * parametrlar moslik uchun qoldirilgan va e'tiborga olinmaydi.
 */

export type { AdmitInput, OrderItemInput, PatientInput, PrescriptionInput, VisitPatch } from '@/domain/inputs'
export { cleanPercents } from '@/domain/clinic'

const post = async <T>(path: string, body?: unknown): Promise<T> => commit(await http.post<CommandResponse<T>>(path, body ?? {}))
const put = async <T>(path: string, body: unknown): Promise<T> => commit(await http.put<CommandResponse<T>>(path, body))
const patch = async <T>(path: string, body: unknown): Promise<T> => commit(await http.patch<CommandResponse<T>>(path, body))
const del = async <T>(path: string): Promise<T> => commit(await http.delete<CommandResponse<T>>(path))
const seg = (id: string) => encodeURIComponent(id)

/**
 * Qisman yangilash: `undefined` qiymatli maydonlar — bo'shatiladi (`unset`, faqat ruxsat etilganlari), qolganlari —
 * `patch`. JSON da `undefined` yo'qolgani uchun shunday ajratiladi.
 */
function splitPatch<T extends object>(value: T, unsettable: readonly string[]): PatchBody<T> {
  const out: Record<string, unknown> = {}
  const unset: string[] = []
  for (const [key, v] of Object.entries(value)) {
    if (v !== undefined) out[key] = v
    else if (unsettable.includes(key)) unset.push(key)
  }
  return { patch: out as T, ...(unset.length ? { unset: unset as PatchBody<T>['unset'] } : {}) }
}

// ─────────────────────────── bemor ───────────────────────────

export function createPatient(input: PatientInput, _by?: ID): Promise<Patient> {
  return post<Patient>('/patients', input)
}

export async function updatePatient(id: ID, value: Partial<PatientInput>): Promise<void> {
  await patch<Patient>(`/patients/${seg(id)}`, splitPatch(value, PATIENT_UNSET))
}

// ─────────────────────────── vrach qabuli ───────────────────────────

/** Qabulga yozish: qayta ko'rik bo'lsa (10 kun ichida) — bepul, aks holda kassada to'lanadi. */
export function createVisit(input: { patientId: ID; doctorId: ID; by?: ID; intent?: Visit['intent'] }): Promise<Visit> {
  return post<Visit>('/visits', { patientId: input.patientId, doctorId: input.doctorId, intent: input.intent })
}

export async function cancelVisit(id: ID): Promise<void> {
  await post(`/visits/${seg(id)}/cancel`)
}

export async function startVisit(id: ID): Promise<void> {
  await post<Visit>(`/visits/${seg(id)}/start`)
}

export async function saveVisit(id: ID, value: VisitPatch): Promise<void> {
  await patch<Visit>(`/visits/${seg(id)}`, splitPatch(value, VISIT_UNSET))
}

export async function finishVisit(id: ID, value: VisitPatch = {}): Promise<void> {
  await post<Visit>(`/visits/${seg(id)}/finish`, splitPatch(value, VISIT_UNSET))
}

// ─────────────────────────── yo'llanmalar (xizmatlar) ───────────────────────────

/**
 * Xizmatlarga yo'llanma. Faol statsionar bemor bo'lsa ([stayId]) — chiqishda hisoblanadi va darhol navbatga
 * tushadi; aks holda kassada to'lanishi kerak.
 */
export function createOrders(input: { patientId: ID; items: OrderItemInput[]; by?: ID; visitId?: ID; stayId?: ID }): Promise<Order[]> {
  return post<Order[]>('/orders', { patientId: input.patientId, items: input.items, visitId: input.visitId, stayId: input.stayId })
}

export async function cancelOrder(id: ID): Promise<void> {
  await post(`/orders/${seg(id)}/cancel`)
}

/** Fizio / massaj kursini tahrirlash (faqat o'zgargan maydonlar; bo'sh izoh — o'chiriladi). */
export async function editOrder(id: ID, value: EditOrderInput): Promise<void> {
  await patch<Order>(`/orders/${seg(id)}`, value)
}

/** Kursni muddatidan oldin tugatish: to'lanmagan bo'lsa — faqat o'tgan seanslar hisoblanadi. */
export async function stopOrder(id: ID): Promise<void> {
  await post<Order>(`/orders/${seg(id)}/stop`)
}

/** Xato tugatilgan kursni qayta ochish. */
export async function resumeOrder(id: ID): Promise<void> {
  await post<Order>(`/orders/${seg(id)}/resume`)
}

export async function startOrder(id: ID, _executorId?: ID): Promise<void> {
  await post<Order>(`/orders/${seg(id)}/start`)
}

/** Laboratoriya natijasi. [done] — "Tayyor" (blanka chiqariladi), aks holda qoralama. */
export async function saveLabResult(id: ID, result: LabResult, _executorId: ID | undefined, done: boolean): Promise<void> {
  await put<Order>(`/orders/${seg(id)}/lab`, { result, done })
}

/** UZI / EKG protokoli. */
export async function saveProtocolResult(id: ID, result: ProtocolResult, _executorId: ID | undefined, done: boolean): Promise<void> {
  await put<Order>(`/orders/${seg(id)}/protocol`, { result, done })
}

/**
 * Fizio / massaj / qo'shilgan toifa: bitta seans o'tkazildi (bir martalik xizmatda — "Bajarildi").
 * Hammasi o'tkazilsa — yo'llanma tugaydi.
 */
export async function addSession(id: ID, _staffId?: ID, note?: string): Promise<void> {
  await post<Order>(`/orders/${seg(id)}/sessions`, { note })
}

/**
 * Oxirgi seansni bekor qilish. [count] — tasdiqlash oynasi ochilganda ko'rilgan seanslar soni: orada boshqa xodim
 * seans qo'shgan / bekor qilgan bo'lsa, server `stale` qaytaradi (boshqaning seansi o'chib ketmaydi).
 */
export async function undoSession(id: ID, count?: number): Promise<void> {
  await del<Order>(`/orders/${seg(id)}/sessions/last${count === undefined ? '' : `?count=${count}`}`)
}

// ─────────────────────────── kassa ───────────────────────────

/** Ambulator to'lov: tanlangan qabullar va yo'llanmalar. */
export function pay(input: { patientId: ID; visitIds: ID[]; orderIds: ID[]; checkout: CheckoutInput; by?: ID }): Promise<Payment> {
  return post<Payment>('/payments', { patientId: input.patientId, visitIds: input.visitIds, orderIds: input.orderIds, checkout: input.checkout })
}

/**
 * Statsionardan chiqishdagi yakuniy hisob-kitob (palata + xizmatlar − oldindan to'lov). [due] — ekrandagi yakuniy summa
 * (manfiy — bemorga qaytariladi): serverdagidan farq qilsa — `stale`.
 */
export function settleStay(input: { stayId: ID; checkout: CheckoutInput; due: number }): Promise<Payment> {
  return post<Payment>(`/stays/${seg(input.stayId)}/settle`, { checkout: input.checkout, due: input.due })
}

/** Statsionar bemordan oldindan to'lov — yakuniy hisobda ayiriladi. */
export function addDeposit(stayId: ID, input: DepositInput): Promise<Payment> {
  return post<Payment>(`/stays/${seg(stayId)}/deposits`, input)
}

/** Xato kiritilgan oldindan to'lovni bekor qilish (qaytarilgan chek yoziladi). */
export function cancelDeposit(stayId: ID, paymentId: ID): Promise<Payment> {
  return post<Payment>(`/stays/${seg(stayId)}/deposits/${seg(paymentId)}/cancel`)
}

// ─────────────────────────── statsionar ───────────────────────────

/** Yotqizish. Davolovchi vrach — kirgan xodim (server tokendan oladi). */
export function admit(input: AdmitInput & { doctorId?: ID }): Promise<Stay> {
  const { doctorId: _doctorId, ...body } = input
  return post<Stay>('/stays', body)
}

/** Boshqa palata / o'ringa o'tkazish. */
export async function moveBed(stayId: ID, roomId: ID, bed: number, withCompanion?: boolean): Promise<void> {
  await post<Stay>(`/stays/${seg(stayId)}/move`, { roomId, bed, withCompanion })
}

export async function addDiary(stayId: ID, _doctorId: ID | undefined, text: string): Promise<void> {
  await post<Stay>(`/stays/${seg(stayId)}/diary`, { text })
}

/** Bo'lim shifokorlarining ko'rigi (tekshirish va davolash rejasi). */
export async function addStayExam(stayId: ID, text: string): Promise<void> {
  await post<Stay>(`/stays/${seg(stayId)}/exams`, { text })
}

/** Kundalik / ko'rik yozuvini tahrirlash va o'chirish — faqat yozgan vrach, bemor yotgan paytda. */
export async function editStayNote(stayId: ID, kind: 'diary' | 'exams', noteId: ID, text: string): Promise<void> {
  await patch<Stay>(`/stays/${seg(stayId)}/${kind}/${seg(noteId)}`, { text })
}

export async function removeStayNote(stayId: ID, kind: 'diary' | 'exams', noteId: ID): Promise<void> {
  await del<Stay>(`/stays/${seg(stayId)}/${kind}/${seg(noteId)}`)
}

/**
 * Chiqarish (vrach): yakuniy tashxis va natija; faol tayinlovlar to'xtatiladi, `stopOrders` dagi fizio / massaj kurslari
 * tugatiladi (qolganlariga bemor qatnaydi), `cancelOrders` dagi boshlanmagan tekshiruvlar bekor bo'ladi. To'lov — kassada (settleStay).
 */
export async function discharge(stayId: ID, input: DischargeInput): Promise<void> {
  await post<Stay>(`/stays/${seg(stayId)}/discharge`, input)
}

// ─────────────────────────── tayinlovlar ───────────────────────────

export function addPrescription(input: PrescriptionInput & { doctorId?: ID }): Promise<Prescription> {
  const { doctorId: _doctorId, ...body } = input
  return post<Prescription>('/prescriptions', body)
}

/** Tahrirlash (faqat o'zgargan maydonlar). Javob — amaldagi tayinlov: o'zi yoki, boshlangan bo'lsa, o'rniga ochilgani. */
export function editPrescription(id: ID, value: PrescriptionPatch): Promise<Prescription> {
  return patch<Prescription>(`/prescriptions/${seg(id)}`, splitPatch(value, PRESCRIPTION_UNSET))
}

export async function stopPrescription(id: ID): Promise<void> {
  await post(`/prescriptions/${seg(id)}/stop`)
}

// ─────────────────────────── hamshira ───────────────────────────

export async function openNurseShift(_nurseId?: ID): Promise<void> {
  await post<NurseShift>('/nurse/shift/open')
}

export async function closeNurseShift(_nurseId?: ID, note?: string): Promise<void> {
  await post<NurseShift | null>('/nurse/shift/close', { note })
}

/** Vazifani belgilash (smena ochiq va vazifa bugungi bo'lishi kerak — server tekshiradi). */
export async function markTask(input: { rxId: ID; date: ISODate; time: string; status: TaskStatus; nurseId?: ID; note?: string }): Promise<void> {
  const body: MarkTaskInput = { rxId: input.rxId, date: input.date, time: input.time, status: input.status, note: input.note }
  await post<TaskMark>('/nurse/tasks', body)
}

export async function unmarkTask(key: string): Promise<void> {
  await del(`/nurse/tasks/${seg(key)}`)
}

// ─────────────────────────── katta hamshira ───────────────────────────

/** Hamshira yopishni unutgan smenani yopish (yopgan — tokendan). */
export async function closeShiftFor(shiftId: ID, note?: string): Promise<void> {
  await post<NurseShift>(`/head-nurse/shifts/${seg(shiftId)}/close`, { note })
}

/** Hamshira belgisini tuzatish: yangi holat va sababi (majburiy). */
export async function fixTaskMark(key: string, input: FixTaskMarkInput): Promise<void> {
  await put<TaskMark>(`/head-nurse/marks/${seg(key)}`, input)
}

/** Noto'g'ri qo'yilgan belgini o'chirish. */
export async function removeTaskMark(key: string): Promise<void> {
  await del(`/head-nurse/marks/${seg(key)}`)
}

// ─────────────────────────── sklad va xarajatlar ───────────────────────────

export function saveEquipment(input: EquipmentInput): Promise<Equipment> {
  return put<Equipment>(`/stock/equipment/${seg(input.id)}`, input)
}

/** Material (qoldiq bu yerda o'zgarmaydi — faqat kirim / chiqim bilan). */
export function saveStockItem(input: StockItemInput): Promise<StockItem> {
  return put<StockItem>(`/stock/items/${seg(input.id)}`, input)
}

export async function receiveStock(input: StockReceiptInput): Promise<void> {
  await post<StockMove>('/stock/receipts', input)
}

export async function writeOffStock(input: StockWriteOffInput): Promise<void> {
  await post<StockMove>('/stock/write-offs', input)
}

/** Xato kiritilgan materialni o'chirish (kirim-chiqimi yoki xizmat me'yori bo'lsa — server rad etadi). */
export async function removeStockItem(id: ID): Promise<void> {
  await del(`/stock/items/${seg(id)}`)
}

/** Apparatni o'chirish (materiali bo'lsa — server rad etadi). */
export async function removeEquipment(id: ID): Promise<void> {
  await del(`/stock/equipment/${seg(id)}`)
}

/** Xato kiritilgan kirim / chiqimni bekor qilish (xizmatga sarf bekor qilinmaydi). */
export async function removeStockMove(id: ID): Promise<void> {
  await del(`/stock/moves/${seg(id)}`)
}

export async function saveExpense(input: ExpenseInput): Promise<void> {
  await put<Expense>(`/expenses/${seg(input.id)}`, input)
}

export async function removeExpense(id: ID): Promise<void> {
  await del(`/expenses/${seg(id)}`)
}

// ─────────────────────────── admin: katalog va xodimlar ───────────────────────────

type ListKey = CatalogKey | 'staff'
type ListItem<K extends ListKey> = K extends 'staff' ? StaffInput : Db[Exclude<K, 'staff'>][number]

/** Qo'shish yoki yangilash (id bo'yicha, butun yozuv). Xodim — `saveStaff` (parol ixtiyoriy). */
export async function upsert<K extends ListKey>(key: K, item: ListItem<K>): Promise<void> {
  if (key === 'staff') await saveStaff(item as StaffInput)
  else await put(`/catalog/${key}/${seg(item.id)}`, item)
}

export async function removeById<K extends CatalogKey>(key: K, id: ID): Promise<void> {
  await del(`/catalog/${key}/${seg(id)}`)
}

/** Xodimni qo'shish / tahrirlash. `password` — faqat yangi parol qo'yilganda (yangi xodimga majburiy). */
export function saveStaff(item: StaffInput): Promise<Staff> {
  const { password, ...rest } = item
  return put<Staff>(`/staff/${seg(item.id)}`, password ? { ...rest, password } : rest)
}

export async function updateSettings(value: SettingsPatch): Promise<void> {
  await patch(`/settings`, splitPatch(value, SETTINGS_UNSET))
}

// ─────────────────────────── mutaxassisliklar ───────────────────────────

/** Mutaxassislikni qo'shish / yangilash. Nomi o'zgarsa — unga bog'langan barcha xodimlarda ham yangilanadi. */
export async function saveSpecialty(item: Specialty): Promise<void> {
  await put<Specialty>(`/specialties/${seg(item.id)}`, item)
}

/** O'chirish — faqat hech bir xodimga biriktirilmagan bo'lsa (aks holda nofaol qilinadi). */
export async function removeSpecialty(id: ID): Promise<void> {
  await del(`/specialties/${seg(id)}`)
}

// ─────────────────────────── xizmat toifalari ───────────────────────────

export async function saveCategory(item: ServiceCategoryDef): Promise<void> {
  await put<ServiceCategoryDef>(`/categories/${seg(item.id)}`, item)
}

/** O'chirish — faqat xizmati ham, yo'llanmasi ham bo'lmasa (aks holda nofaol qilinadi). */
export async function removeCategory(id: ID): Promise<void> {
  await del(`/categories/${seg(id)}`)
}

// ─────────────────────────── vrach ulushi / oylik ───────────────────────────

/** Xizmat ulushi foizi (undefined — standart foizga qaytarish). */
export async function setSharePercent(staffId: ID, percent: number | undefined): Promise<void> {
  await put(`/staff/${seg(staffId)}/share-percent`, { percent: percent ?? null })
}

/** Palata ulushi foizi — o'zi yotqizgan bemorlarning palata to'lovidan (undefined — standart foizga qaytarish). */
export async function setStayPercent(staffId: ID, percent: number | undefined): Promise<void> {
  await put(`/staff/${seg(staffId)}/stay-percent`, { percent: percent ?? null })
}

/** Vrachning toifa bo'yicha yo'llanma ulushi (faqat qo'yilganlari; bo'sh / undefined — hammasi standart). */
export async function setReferralPercents(staffId: ID, percents: CategoryPercents | undefined): Promise<void> {
  await put(`/staff/${seg(staffId)}/referral-percents`, { percents: percents ?? null })
}

/** Oyni yopish: hali yopilmagan xodimlar uchun (yoki faqat `staffIds`). Yaratilgan yozuvlar sonini qaytaradi. */
export function closePayroll(input: { month: string; by?: ID; staffIds?: ID[] }): Promise<number> {
  return post<number>('/payroll/close', { month: input.month, staffIds: input.staffIds })
}

/** Yopilgan oylikni "to'landi" deb belgilash (yoki bekor qilish). */
export async function setPayrollPaid(recordId: ID, _by?: ID, paid = true): Promise<void> {
  await post(`/payroll/${seg(recordId)}/paid`, { paid })
}

/** Yopilgan oylikni qayta ochish (faqat to'lanmagan bo'lsa). */
export async function reopenPayroll(recordId: ID): Promise<void> {
  await post(`/payroll/${seg(recordId)}/reopen`)
}

// ─────────────────────────── o'z profili ───────────────────────────

/** F.I.Sh., telefon, rasm (rol, login, ulush — faqat administrator). */
export async function updateProfile(input: ProfileInput): Promise<void> {
  await patch('/auth/profile', input)
}

/** Parolni almashtirish: joriy parol noto'g'ri bo'lsa — `wrong_password`. */
/**
 * O'z parolini almashtirish. Server xodimning barcha eski tokenlarini bekor qiladi (boshqa qurilma / tab'lardagi
 * sessiyalar tugaydi) va shu tab uchun yangi token qaytaradi — sessiya uzilmaydi.
 */
export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await withTokenRenewal(async () => {
    const res = await http.post<PasswordResponse>('/auth/password', input)
    replaceToken(res.token)
  })
}
