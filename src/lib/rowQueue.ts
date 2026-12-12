/**
 * Bitta yozuvga ketma-ket o'zgarishlar (jadvaldagi narx, faol/nofaol tugmasi): har biri oldingisi tugagach yuboriladi.
 * Vazifa yozuvni o'sha paytdagi eng so'nggi holatidan (`getDb()`) quradi — tez-tez bosilganda oldingi o'zgarish
 * ustidan ekrandagi eski nusxa yozilib ketmaydi (masalan, narx o'zgartirilib, darhol nofaol qilinsa).
 *
 *   await queueRowWrite(`services:${id}`, async () => {
 *     const cur = getDb().services.find((x) => x.id === id)
 *     await upsert('services', { ...cur, active })
 *   })
 */
const tails = new Map<string, Promise<void>>()

export function queueRowWrite(key: string, task: () => Promise<unknown>): Promise<void> {
  const prev = tails.get(key) ?? Promise.resolve()
  const run = prev.then(task).then(() => undefined)
  const tail = run.then(
    () => undefined,
    () => undefined,
  )
  tails.set(key, tail)
  void tail.then(() => {
    if (tails.get(key) === tail) tails.delete(key)
  })
  return run
}
