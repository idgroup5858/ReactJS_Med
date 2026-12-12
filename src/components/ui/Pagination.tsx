import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTr } from '@/i18n'
import { cx } from './cx'

/** Ro'yxatni sahifalash: const { page, setPage, pageItems, pages } = usePagination(list, 20) */
export function usePagination<T>(items: T[], perPage = 20) {
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(items.length / perPage))
  useEffect(() => {
    if (page > pages) setPage(pages)
  }, [page, pages])
  const pageItems = items.slice((page - 1) * perPage, page * perPage)
  return { page: Math.min(page, pages), setPage, pages, pageItems, total: items.length }
}

export function Pagination({ page, pages, total, onChange, className }: { page: number; pages: number; total?: number; onChange: (p: number) => void; className?: string }) {
  const tr = useTr()
  if (pages <= 1) return null
  const nums: (number | '…')[] = []
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i)
    else if (nums[nums.length - 1] !== '…') nums.push('…')
  }
  const btn = 'grid h-8 min-w-8 cursor-pointer place-items-center rounded-lg px-2 text-[13px] font-semibold transition disabled:cursor-default disabled:opacity-40'
  return (
    <div className={cx('flex items-center justify-between gap-3 px-4 py-3', className)}>
      <div className="text-xs text-slate-500">{total !== undefined && tr(`Jami: ${total}`, `Всего: ${total}`)}</div>
      <div className="flex items-center gap-1">
        <button type="button" className={cx(btn, 'text-slate-600 hover:bg-slate-100')} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft size={16} />
        </button>
        {nums.map((n, i) =>
          n === '…' ? (
            <span key={`e${i}`} className="px-1 text-slate-400">
              …
            </span>
          ) : (
            <button key={n} type="button" onClick={() => onChange(n)} className={cx(btn, n === page ? 'bg-brand-100 text-brand-700' : 'text-slate-600 hover:bg-slate-100')}>
              {n}
            </button>
          ),
        )}
        <button type="button" className={cx(btn, 'text-slate-600 hover:bg-slate-100')} disabled={page >= pages} onClick={() => onChange(page + 1)}>
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}
