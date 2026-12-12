import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { useTr } from '@/i18n'
import { prepareStaffPhoto } from '@/lib/image'
import { toast } from '@/lib/swal'

/**
 * Vrach kartochkasining o'ng tomoni: o'ngdan chapga so'nuvchi gradient + ustida vrach rasmi (pastga tegib turadi).
 * Rasm QAT'IY o'lchamli quti ichida (8.5rem eni, kartochka balandligi) — rasm qanday kattalikda bo'lmasin,
 * kartochka o'lchami o'zgarmaydi, matnga ham chiqmaydi. Ota element: `relative overflow-hidden`.
 */
export function PhotoBackdrop({ photo }: { photo?: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-3/5">
      <div className="absolute inset-0 bg-gradient-to-l from-brand-300/55 via-aqua-100/45 to-transparent" />
      {photo && (
        <div className="absolute top-1.5 right-2 bottom-0 w-[8.5rem]">
          <img src={photo} alt="" draggable={false} className="size-full object-contain object-bottom" />
        </div>
      )}
    </div>
  )
}

/** Kartochka matni: rasm bo'lsa — o'ng tomonda rasm qutisi uchun joy qoldiradi (gradient ustida turadi). */
export function PhotoCardText({ photo, children }: { photo?: string; children: ReactNode }) {
  return <div className={cx('relative min-w-0 flex-1', photo && 'pr-[8.5rem]')}>{children}</div>
}

/** Rasm yuklash/o'chirish + kartochka qanday chiqishining jonli ko'rinishi (profil va admin oynasida). */
export function StaffPhotoField({ name, sub, extra, photo, onChange }: { name: string; sub: ReactNode; extra?: ReactNode; photo?: string; onChange: (photo: string | undefined) => void }) {
  const tr = useTr()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const pick = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast(tr('Faqat rasm fayli', 'Только файл изображения'), 'error')
    if (file.size > 15 * 1024 * 1024) return toast(tr('Rasm juda katta (15 MB dan oshmasin)', 'Слишком большой файл (до 15 МБ)'), 'error')
    setBusy(true)
    try {
      onChange(await prepareStaffPhoto(file))
    } catch {
      toast(tr("Rasmni o'qib bo'lmadi", 'Не удалось прочитать изображение'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="relative flex min-h-[7rem] overflow-hidden rounded-2xl border-2 border-slate-200 bg-white p-3">
        <PhotoBackdrop photo={photo} />
        <PhotoCardText photo={photo}>
          <div className="truncate text-[15px] font-semibold text-brand-950">{name}</div>
          <div className="truncate text-[12.5px] text-slate-500">{sub}</div>
          {extra && <div className="mt-0.5 truncate text-[12px] text-slate-500">{extra}</div>}
        </PhotoCardText>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept="image/png,image/webp,image/jpeg" className="hidden" onChange={(e) => void pick(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
        <Button size="sm" variant="secondary" icon={ImagePlus} loading={busy} onClick={() => input.current?.click()}>
          {photo ? tr("Rasmni almashtirish", 'Заменить фото') : tr('Rasm yuklash', 'Загрузить фото')}
        </Button>
        {photo && (
          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => onChange(undefined)} className="text-rose-600 hover:text-rose-700">
            {tr("O'chirish", 'Удалить')}
          </Button>
        )}
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        {tr(
          "PNG, foni olib tashlangan (shaffof) rasm eng chiroyli chiqadi: oq xalatda, belidan yuqorisi. Qabulxonada vrach kartochkasida ko'rinadi.",
          'Лучше всего — PNG без фона (прозрачный): в белом халате, по пояс. Показывается в карточке врача в регистратуре.',
        )}
      </p>
    </div>
  )
}
