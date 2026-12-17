import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, MoreVertical, Search } from 'lucide-react';
import { api } from '../../api';
import { cx } from './cx';
import { Button } from './Button';
import { EmptyState, ErrorState, SchoolLoadingAnimation, SkeletonRows } from './Feedback';
import { useLoadingPhase } from './useLoadingPhase';
import { Pagination } from './Pagination';
import { cellValue, useCsvExport } from './csv';

function TableLoadingRows({ colCount, cols }) {
  const phase = useLoadingPhase(true, { expectedMs: 2000 });
  if (phase === 'animation') {
    return (
      <tr>
        <td colSpan={colCount} className="p-0">
          <SchoolLoadingAnimation label="Loading" compact />
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <td colSpan={colCount} className="p-0">
        <SkeletonRows rows={5} cols={cols} />
      </td>
    </tr>
  );
}

/* -------------------------------------------------------------- helpers */

export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function compare(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/** Sort/search/paginate an in-memory array the same way the server would. */
export function applyClientTable(rows, columns, { page, pageSize, sort, search }) {
  let list = rows;
  if (search) {
    const needle = search.toLowerCase();
    const searchable = columns.filter((c) => c.searchable !== false);
    list = list.filter((row) => searchable.some((c) => String(cellValue(row, c) ?? '').toLowerCase().includes(needle)));
  }
  if (sort?.key) {
    const column = columns.find((c) => (c.sortKey || c.key) === sort.key);
    if (column) {
      const dir = sort.order === 'desc' ? -1 : 1;
      list = [...list].sort((a, b) => dir * compare(cellValue(a, column), cellValue(b, column)));
    }
  }
  const total = list.length;
  return { rows: list.slice((page - 1) * pageSize, page * pageSize), total };
}

/* ---------------------------------------------------- server table hook */

/**
 * Table state + react-query fetch for a standard list endpoint
 * (?page&limit&sortBy&order&q + extra `params`), reading
 * { data, pagination: { total } } (also accepts meta.total / data.items).
 *
 *   const table = useServerTable({ key: 'students', url: '/students', params: filters });
 *   <DataTable columns={columns} {...table.tableProps} />
 */
export function useServerTable({ key, url, params = {}, fetcher, pageSize: initialSize = 20, sort: initialSort = null, enabled = true, select } = {}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialSize);
  const [sort, setSort] = useState(initialSort);
  const [search, setSearch] = useState('');
  const paramsKey = JSON.stringify(params);

  // Any filter/search/sort change starts again from page 1.
  useEffect(() => { setPage(1); }, [paramsKey, search, sort?.key, sort?.order, pageSize]);

  const query = {
    page, limit: pageSize, ...(search ? { q: search } : {}), ...(sort?.key ? { sortBy: sort.key, order: sort.order } : {}), ...params,
  };
  const result = useQuery({
    // Spread array keys (e.g. ['notice-board']) so invalidateQueries({ queryKey: key }) prefix-matches.
    queryKey: [...(Array.isArray(key) ? key : [key || url]), query],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      if (fetcher) return fetcher(query, { signal });
      const { data } = await api.get(url, { params: query, signal });
      return data;
    },
  });

  const body = result.data || {};
  const rawRows = Array.isArray(body.data) ? body.data : body.data?.items || body.items || (Array.isArray(body) ? body : []);
  const rows = select ? select(rawRows) : rawRows;
  const total = body.pagination?.total ?? body.meta?.total ?? body.data?.total ?? body.total ?? rows.length;

  return {
    ...result,
    rows,
    total,
    query,
    state: { page, pageSize, sort, search },
    tableProps: {
      rows,
      total,
      page,
      pageSize,
      sort,
      search,
      loading: result.isLoading,
      fetching: result.isFetching,
      error: result.error,
      onRetry: result.refetch,
      onPageChange: setPage,
      onPageSizeChange: setPageSize,
      onSortChange: setSort,
      onSearchChange: setSearch,
    },
  };
}

/* ----------------------------------------------------------- row actions */

/** Approximate menu size before the first layout pass (item py-2 + padding). */
const MENU_ITEM_ESTIMATE = 36;
const MENU_PAD_ESTIMATE = 8;
const MENU_GAP = 4;
const MENU_VIEWPORT_PAD = 8;

function RowActions({ row, actions }) {
  const list = (typeof actions === 'function' ? actions(row) : actions).filter((a) => a && !a.hidden);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const wrap = useRef(null);
  const btn = useRef(null);
  const menu = useRef(null);

  const placeMenu = useCallback(() => {
    const trigger = btn.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const height = menu.current?.offsetHeight || list.length * MENU_ITEM_ESTIMATE + MENU_PAD_ESTIMATE;
    const width = menu.current?.offsetWidth || 160;
    const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP;
    const spaceAbove = rect.top - MENU_GAP;
    const openUp = spaceBelow < height && spaceAbove > spaceBelow;
    const rawTop = openUp ? rect.top - MENU_GAP - height : rect.bottom + MENU_GAP;
    const top = Math.min(
      Math.max(MENU_VIEWPORT_PAD, rawTop),
      Math.max(MENU_VIEWPORT_PAD, window.innerHeight - height - MENU_VIEWPORT_PAD),
    );
    const left = Math.min(
      Math.max(MENU_VIEWPORT_PAD, rect.right - width),
      Math.max(MENU_VIEWPORT_PAD, window.innerWidth - width - MENU_VIEWPORT_PAD),
    );
    setCoords((prev) => (prev && prev.top === top && prev.left === left ? prev : { top, left }));
  }, [list.length]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return undefined;
    }
    placeMenu();
  }, [open, placeMenu]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (wrap.current?.contains(event.target) || menu.current?.contains(event.target)) return;
      setOpen(false);
    };
    // Arm scroll/resize dismiss after mount so portal insert cannot self-close.
    let armed = false;
    const arm = requestAnimationFrame(() => { armed = true; });
    const onDismiss = () => { if (armed) setOpen(false); };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onDismiss);
    // Nested table/main scrollports — close rather than fighting clipped ancestors.
    window.addEventListener('scroll', onDismiss, true);
    return () => {
      cancelAnimationFrame(arm);
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('scroll', onDismiss, true);
    };
  }, [open]);

  if (list.length === 0) return null;

  // Up to two actions render inline; more collapse into a menu.
  if (list.length <= 2) {
    return (
      <div className="flex justify-end gap-1">
        {list.map((action) => {
          const Icon = action.icon;
          return (
            <Button key={action.label} size="sm" variant={action.tone === 'danger' ? 'ghost' : 'secondary'} className={action.tone === 'danger' ? 'text-danger-700 hover:bg-danger-50' : undefined} disabled={action.disabled} onClick={() => action.onClick(row)} aria-label={action.ariaLabel || action.label}>
              {Icon && <Icon size={14} aria-hidden="true" />}{!action.iconOnly && action.label}
            </Button>
          );
        })}
      </div>
    );
  }

  const onMenuKey = (event) => {
    const items = [...(menu.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    const index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') { event.preventDefault(); items[(index + 1) % items.length]?.focus(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); items[(index - 1 + items.length) % items.length]?.focus(); }
    if (event.key === 'Escape') { setOpen(false); btn.current?.focus(); }
  };

  return (
    <div ref={wrap} className="relative flex justify-end" onKeyDown={onMenuKey}>
      <button ref={btn} type="button" aria-label="Row actions" aria-haspopup="menu" aria-expanded={open} className="grid h-8 w-8 place-items-center rounded-full text-ink-muted hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => setOpen((v) => !v)}>
        <MoreVertical size={16} aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={menu}
          role="menu"
          style={{ top: coords?.top ?? 0, left: coords?.left ?? 0, visibility: coords ? 'visible' : 'hidden' }}
          className="fixed z-modal min-w-40 rounded-btn border border-line bg-white p-1 shadow-pop"
          onKeyDown={onMenuKey}
        >
          {list.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                className={cx('flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm disabled:opacity-40', action.tone === 'danger' ? 'text-danger-700 hover:bg-danger-50' : 'text-ink-body hover:bg-surface-subtle')}
                onClick={() => { setOpen(false); action.onClick(row); }}
              >
                {Icon && <Icon size={14} aria-hidden="true" />}{action.label}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ------------------------------------------------------------ DataTable */

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

/**
 * Data table with server (default) or client pagination.
 *
 * columns: [{ key, header, accessor?, render?(row), sortable?, sortKey?, align?, width?,
 *             className?, export?: false, exportValue?(row), searchable?: false }]
 *
 * Server mode (pass `total` + handlers, typically via useServerTable().tableProps)
 * Client mode (`mode="client"`): pass all rows; sorting/search/paging happen locally.
 * Uncontrolled: page/sort/search props may be omitted; the table keeps its own state.
 */
export function DataTable({
  columns,
  rows = [],
  mode = 'server',
  total,
  page: pageProp,
  pageSize: pageSizeProp,
  sort: sortProp,
  search: searchProp,
  onPageChange,
  onPageSizeChange,
  onSortChange,
  onSearchChange,
  loading = false,
  fetching = false,
  error,
  onRetry,
  rowActions,
  getRowId = (row) => row.id,
  onRowClick,
  searchable = true,
  searchPlaceholder = 'Search…',
  toolbar,
  exportable = false,
  exportFilename = 'export.csv',
  fetchAllForExport,
  emptyTitle = 'No records found',
  emptyDescription,
  emptyAction,
  caption,
  label = 'records',
  pageSizeOptions,
  className,
  tableClassName,
}) {
  const [ownPage, setOwnPage] = useState(1);
  const [ownSize, setOwnSize] = useState(pageSizeProp || 20);
  const [ownSort, setOwnSort] = useState(sortProp || null);
  const [ownSearch, setOwnSearch] = useState(searchProp || '');

  const page = pageProp ?? ownPage;
  const pageSize = pageSizeProp ?? ownSize;
  const sort = sortProp !== undefined ? sortProp : ownSort;
  const appliedSearch = searchProp !== undefined ? searchProp : ownSearch;

  const setPage = (p) => { setOwnPage(p); onPageChange?.(p); };
  const setSize = (s) => { setOwnSize(s); setOwnPage(1); onPageSizeChange?.(s); };
  const setSort = (s) => { setOwnSort(s); setOwnPage(1); onSortChange?.(s); };

  // Search box is local text; the applied value is debounced.
  const [text, setText] = useState(appliedSearch || '');
  const debounced = useDebouncedValue(text, 300);
  const lastSent = useRef(appliedSearch || '');
  useEffect(() => {
    if (debounced === lastSent.current) return;
    lastSent.current = debounced;
    setOwnSearch(debounced);
    setOwnPage(1);
    onSearchChange?.(debounced);
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  const view = useMemo(() => {
    if (mode !== 'client') return { rows, total: total ?? rows.length };
    return applyClientTable(rows, columns, { page, pageSize, sort, search: appliedSearch });
  }, [mode, rows, total, columns, page, pageSize, sort, appliedSearch]);

  const { exportCsv, exporting } = useCsvExport({ columns, filename: exportFilename, fetchAll: fetchAllForExport });
  const exportRows = useCallback(() => exportCsv(mode === 'client' ? rows : view.rows), [exportCsv, mode, rows, view.rows]);

  const toggleSort = (column) => {
    const key = column.sortKey || column.key;
    const preferDesc = column.sortDefault === 'desc';
    if (sort?.key !== key) {
      setSort({ key, order: preferDesc ? 'desc' : 'asc' });
      return;
    }
    if (preferDesc) {
      if (sort.order === 'desc') setSort({ key, order: 'asc' });
      else setSort(null);
      return;
    }
    if (sort.order === 'asc') setSort({ key, order: 'desc' });
    else setSort(null);
  };

  // `hidden: true` columns are export-only: they go into the CSV but are not rendered.
  const shown = useMemo(() => columns.filter((column) => !column.hidden), [columns]);
  const colCount = shown.length + (rowActions ? 1 : 0);
  const showToolbar = searchable || toolbar || exportable;

  return (
    // Do NOT put overflow-hidden on this card: with a nested overflow-x-auto wrapper,
    // CSS forces overflow-y to auto as well and can clip tbody rows while pagination
    // (a sibling outside the scrollport) still shows the full total.
    <div className={cx('min-w-0 max-w-full rounded-card border border-line bg-white shadow-card', className)}>
      {showToolbar && (
        <div className="flex min-w-0 flex-col gap-3 border-b border-line-soft px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-4">
          {searchable && (
            <div className="relative min-w-0 w-full sm:max-w-xs">
              <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input type="search" aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={text} onChange={(event) => setText(event.target.value)} className="h-10 w-full rounded-btn border border-line bg-white pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary-100 sm:h-9" />
            </div>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:ml-auto">
            {toolbar}
            {exportable && <Button size="sm" variant="secondary" icon={Download} loading={exporting} onClick={exportRows} disabled={loading || view.total === 0}>Export CSV</Button>}
          </div>
        </div>
      )}

      {error ? (
        <div className="p-4"><ErrorState error={error} onRetry={onRetry} /></div>
      ) : (
        // `display:grid` + single child keeps horizontal scroll without collapsing row height.
        <div className="grid min-w-0 grid-cols-1">
          <div className="min-w-0 overflow-x-auto overflow-y-hidden [container-type:inline-size]">
            <table
              className={cx('w-full text-sm', tableClassName)}
              aria-busy={loading || fetching || undefined}
            >
              {caption && <caption className="sr-only">{caption}</caption>}
              <thead className="bg-surface-canvas text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
                <tr>
                  {shown.map((column) => {
                    const key = column.sortKey || column.key;
                    const active = sort?.key === key;
                    const ariaSort = column.sortable ? (active ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none') : undefined;
                    const SortIcon = active ? (sort.order === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
                    return (
                      <th key={column.key} scope="col" aria-sort={ariaSort} style={column.width ? { width: column.width } : undefined} className={cx('px-3 py-3 sm:px-4', ALIGN[column.align] || ALIGN.left, column.className)}>
                        {column.sortable ? (
                          <button type="button" className={cx('inline-flex max-w-full items-center gap-1 uppercase hover:text-ink-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', active && 'text-ink-body')} onClick={() => toggleSort(column)}>
                            <span className="truncate">{column.header}</span>
                            <SortIcon size={13} aria-hidden="true" className={cx('shrink-0', active ? 'text-primary' : 'text-ink-faint')} />
                          </button>
                        ) : column.header}
                      </th>
                    );
                  })}
                  {rowActions && <th scope="col" className="w-px px-3 py-3 text-right sm:px-4"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <TableLoadingRows colCount={colCount} cols={Math.min(colCount, 6)} />
                )}
                {!loading && view.rows.length === 0 && (
                  <tr><td colSpan={colCount}>{/* sticky + 100cqw keeps the empty state inside the visible part of a wide, scrolling table */}<div className="sticky left-0 w-[100cqw] max-w-full"><EmptyState title={appliedSearch ? 'No matching records' : emptyTitle} description={appliedSearch ? `Nothing matches "${appliedSearch}".` : emptyDescription} action={appliedSearch ? undefined : emptyAction} /></div></td></tr>
                )}
                {!loading && view.rows.map((row, index) => (
                  <tr
                    key={getRowId(row) ?? index}
                    className={cx('border-t border-line-soft transition-colors', onRowClick && 'cursor-pointer hover:bg-surface-subtle', fetching && 'opacity-60')}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {shown.map((column) => (
                      <td key={column.key} className={cx('break-words px-3 py-3 text-ink-body sm:px-4', ALIGN[column.align] || ALIGN.left, column.className)}>
                        {column.render ? column.render(row, index) : (cellValue(row, column) ?? '—')}
                      </td>
                    ))}
                    {rowActions && (
                      <td className="w-px px-3 py-2 text-right sm:px-4" onClick={(event) => event.stopPropagation()}>
                        <RowActions row={row} actions={rowActions} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!error && view.total > 0 && (onPageChange || mode === 'client' || pageProp === undefined) && (
        <div className="min-w-0 border-t border-line-soft px-3 py-3 sm:px-4">
          <Pagination page={page} pageSize={pageSize} total={view.total} onPageChange={setPage} onPageSizeChange={onPageSizeChange || mode === 'client' || pageSizeProp === undefined ? setSize : undefined} pageSizeOptions={pageSizeOptions} label={label} />
        </div>
      )}
    </div>
  );
}
