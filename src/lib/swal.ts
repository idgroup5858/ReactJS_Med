import Swal from 'sweetalert2'
import { trNow } from '@/i18n'

/** SweetAlert2 ilova uslubida (ko'rinishi global.css da). Tugma yozuvlari joriy tilda. */
function appSwal() {
  return Swal.mixin({
    reverseButtons: true,
    confirmButtonText: 'OK',
    cancelButtonText: trNow('Bekor qilish', 'Отмена'),
  })
}

/** Tasdiqlash oynasi: "Ha" bosilsa true. [cancelText] — amalning o'zi "bekor qilish" bo'lsa: ikki tugma bir xil o'qilmasin. */
export async function confirmDialog(title: string, text?: string, confirmText?: string, danger = false, cancelText?: string): Promise<boolean> {
  const result = await appSwal().fire({
    icon: danger ? 'warning' : 'question',
    title,
    text,
    showCancelButton: true,
    confirmButtonText: confirmText ?? trNow('Tasdiqlash', 'Подтвердить'),
    ...(cancelText && { cancelButtonText: cancelText }),
  })
  return result.isConfirmed
}

/** Matn so'rash (masalan, izoh). Bekor qilinsa — null. */
export async function promptText(title: string, placeholder?: string, initial = ''): Promise<string | null> {
  const result = await appSwal().fire({
    title,
    input: 'textarea',
    inputValue: initial,
    inputPlaceholder: placeholder,
    showCancelButton: true,
    confirmButtonText: trNow('Saqlash', 'Сохранить'),
  })
  return result.isConfirmed ? String(result.value ?? '') : null
}

export function toast(title: string, icon: 'success' | 'error' | 'info' | 'warning' = 'success'): void {
  void appSwal().fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 2200, timerProgressBar: true })
}

/** Xabarnoma (burchakda, uzoqroq turadi, yopish tugmasi bilan): masalan, "Natija tayyor". */
export function notify(title: string, text?: string): void {
  void appSwal().fire({ toast: true, position: 'top-end', icon: 'info', title, text, showConfirmButton: false, showCloseButton: true, timer: 8000, timerProgressBar: true })
}

export function alertError(title: string, text?: string): void {
  void appSwal().fire({ icon: 'error', title, text })
}
