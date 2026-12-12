/** className birlashtirish: cx('a', cond && 'b', undefined) */
export function cx(...parts: (string | false | null | undefined | 0)[]): string {
  return parts.filter(Boolean).join(' ')
}
