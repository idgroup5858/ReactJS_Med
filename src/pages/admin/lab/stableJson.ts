/**
 * Taqqoslash uchun JSON — kalitlar tartibiga bog'liq emas: serverdan kelgan yozuvda (jsonb) ichki obyekt
 * maydonlarining tartibi o'zgaradi, saqlangandan keyin ham "o'zgargan" bo'lib qolmasin.
 */
export const stableJson = (value: unknown) =>
  JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v,
  )
