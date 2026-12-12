import { getLang, localize, translate, type Lang } from '@/i18n'
import { ApiError } from './http'

/**
 * Xato matni joriy tilda. Server xatosida — serverning o'z matni (`text: { uz, ru }`, kirillchasi lotindan
 * avtomatik); tarmoq uzilsa — "Serverga ulanib bo'lmadi"; boshqa (kod xatosi) — uning `message`.
 */
export function errorText(error: unknown, lang: Lang = getLang()): string {
  if (error instanceof ApiError) {
    if (error.code === 'network')
      return translate(lang, "Serverga ulanib bo'lmadi — internet yoki serverni tekshiring", 'Нет связи с сервером — проверьте интернет или сервер')
    if (error.text) return localize(lang, error.text)
    if (error.status >= 500) return translate(lang, 'Serverda xatolik yuz berdi', 'Ошибка на сервере')
    if (error.status === 413) return translate(lang, "Yuborilgan ma'lumot juda katta (masalan, rasm)", 'Слишком большой объём данных (например, фото)')
    return error.message
  }
  return error instanceof Error ? error.message : String(error)
}

/** Shu kodli server xatosimi (masalan, `isApiError(e, 'wrong_password')` — maydon ostida ko'rsatish uchun). */
export function isApiError(error: unknown, code: ApiError['code']): error is ApiError {
  return error instanceof ApiError && error.code === code
}
