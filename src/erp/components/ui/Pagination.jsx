import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from './cx';

/** Page numbers with ellipses: [1, '…', 4, 5, 6, '…', 20]. */
export function pageWindow(page, totalPages, span = 1) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = new Set([1, totalPages]);
  for (let p = page - span; p <= page + span; p += 1) if (p > 1 && p < totalPages) pages.add(p);
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? ['…', p] : [p]));
}

/**
 * 1-based pagination. `total` is the full record count from the server.
 * `onPageSizeChange` (optional) shows the rows-per-page select.
 */
export function Pagination({ page = 1, pageSize = 20, total = 0, onPageChange, onPageSizeChange, pageSizeOptions = [10, 20, 50, 100], label = 'records', className }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const go = (p) => p >= 1 && p <= totalPages && p !== page && onPageChange?.(p);
  const btn = 'grid h-10 min-w-10 place-items-center rounded-md px-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 sm:min-w-8';

  return (
    <nav aria-label="Pagination" className={cx('flex min-w-0 flex-col gap-3 text-sm text-ink-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between', className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <span className="min-w-0 break-words">Showing <strong className="font-semibold text-ink-body">{from}–{to}</strong> of <strong className="font-semibold text-ink-body">{total}</strong> {label}</span>
        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span className="sr-only sm:not-sr-only">Rows</span>
            <select className="h-10 rounded-md border border-line bg-white px-2 text-sm text-ink-body sm:h-8" value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
              {pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        <button type="button" className={cx(btn, 'hover:bg-surface-sunken')} aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
        {pageWindow(page, totalPages).map((p, i) => (p === '…'
          ? <span key={`gap-${i}`} className="px-1" aria-hidden="true">…</span>
          : (
            <button key={p} type="button" aria-label={`Page ${p}`} aria-current={p === page ? 'page' : undefined} className={cx(btn, p === page ? 'bg-primary font-semibold text-white' : 'text-ink-body hover:bg-surface-sunken')} onClick={() => go(p)}>{p}</button>
          )))}
        <button type="button" className={cx(btn, 'hover:bg-surface-sunken')} aria-label="Next page" disabled={page >= totalPages} onClick={() => go(page + 1)}><ChevronRight size={16} aria-hidden="true" /></button>
      </div>
    </nav>
  );
}
