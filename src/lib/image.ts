/**
 * Xodim rasmi (PNG, foni olib tashlangan) → kichik data URL.
 * Shaffof chetlarini kesadi (odam kartochkada to'liq balandlikda turishi uchun), butun bo'yli bo'lsa — belidan yuqorisini oladi, eng uzun tomoni `max` px gacha
 * kichraytiradi va WebP (shaffoflik saqlanadi) qiladi — localStorage to'lib qolmasin.
 */
export async function prepareStaffPhoto(file: File, max = 360): Promise<string> {
  const bmp = await createImageBitmap(file)
  // 1) ishlash uchun o'rtacha o'lcham
  const k1 = Math.min(1, 900 / Math.max(bmp.width, bmp.height))
  const w1 = Math.round(bmp.width * k1)
  const h1 = Math.round(bmp.height * k1)
  const work = document.createElement('canvas')
  work.width = w1
  work.height = h1
  const wctx = work.getContext('2d', { willReadFrequently: true })
  if (!wctx) throw new Error('canvas')
  wctx.drawImage(bmp, 0, 0, w1, h1)
  bmp.close()

  // 2) shaffof chetlarni kesish
  const { data } = wctx.getImageData(0, 0, w1, h1)
  let top = h1
  let left = w1
  let right = -1
  let bottom = -1
  for (let y = 0; y < h1; y++) {
    for (let x = 0; x < w1; x++) {
      if (data[(y * w1 + x) * 4 + 3] > 12) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
    }
  }
  if (right < 0) throw new Error('empty')
  let cw = right - left + 1
  // butun bo'yli rasm (eni bo'yidan 1.8 martadan ko'p kichik) — belidan yuqorisi qoldiriladi, aks holda kartochkada mitti chiqadi
  const fullH = bottom - top + 1
  const ch = fullH > cw * 1.8 ? Math.round(cw * 1.5) : fullH
  // foni bor (shaffof emas) keng rasm — o'rtasidan portret qilib kesiladi (odam odatda markazda)
  const opaque = cw === w1 && fullH === h1 && data[3] === 255 && data[data.length - 1] === 255
  if (opaque && cw > ch * 0.85) {
    const nw = Math.round(ch * 0.85)
    left += Math.round((cw - nw) / 2)
    cw = nw
  }

  // 3) yakuniy o'lcham
  const k2 = Math.min(1, max / Math.max(cw, ch))
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(cw * k2))
  out.height = Math.max(1, Math.round(ch * k2))
  const octx = out.getContext('2d')
  if (!octx) throw new Error('canvas')
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(work, left, top, cw, ch, 0, 0, out.width, out.height)
  const webp = out.toDataURL('image/webp', 0.88)
  return webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/png')
}
