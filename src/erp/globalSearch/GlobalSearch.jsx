import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, FileSearch, Loader2, Search, TrendingUp, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useDebouncedValue } from '../components/ui';
import { useFocusTrap } from '../components/ui/Modal';
import { flattenMenuItems, searchMenuItems } from './menuSearch';
import {
  addSearchTerm,
  frequentSearches,
  loadSearchHistory,
  recentSearches,
  removeSearchTerm,
  saveSearchHistory,
} from './searchHistory';

const TYPE_HINT = {
  student: 'Student',
  staff: 'Staff',
  admission: 'Admission',
  fee_structure: 'Fee structure',
  fee_name: 'Fee name',
  fee_category: 'Fee category',
  library_book: 'Book',
  transport_route: 'Route',
  school: 'School',
};

function Kbd({ children }) {
  return (
    <kbd className="hidden rounded border border-[#E4E7EC] bg-[#F7F9FC] px-1.5 py-0.5 text-[10px] font-medium text-[#667085] sm:inline">
      {children}
    </kbd>
  );
}

function ResultRow({ active, icon: Icon, title, meta, hint, onPick, onHover, className = '' }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      onClick={onPick}
      className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${active ? 'bg-primary/10 text-[#101828]' : 'hover:bg-[#F7F9FC] text-[#344054]'} ${className}`}
    >
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${active ? 'bg-primary text-white' : 'bg-[#F2F4F7] text-[#667085] group-hover:bg-white'}`}>
        <Icon size={17} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        {meta && <span className="block truncate text-xs text-[#667085]">{meta}</span>}
      </span>
      {hint && <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#98A2B3]">{hint}</span>}
      <ArrowRight size={14} className={`shrink-0 text-[#98A2B3] ${active ? 'text-primary' : 'opacity-0 group-hover:opacity-100'}`} />
    </button>
  );
}

export function GlobalSearchTrigger({ onOpen, className = '' }) {
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 text-sm text-[#667085] transition-colors hover:border-[#D0D5DD] hover:bg-white sm:max-w-md lg:max-w-lg ${className}`}
      aria-label="Open search"
    >
      <Search size={18} className="shrink-0 text-[#98A2B3]" />
      <span className="min-w-0 flex-1 truncate text-left">Search pages and records…</span>
      <span className="hidden items-center gap-0.5 sm:flex">
        <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  );
}

export function GlobalSearchDialog({ open, onClose, menuItems }) {
  const navigate = useNavigate();
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const debounced = useDebouncedValue(query, 280);
  const { user } = useAuth();
  const userKey = user?.id ? String(user.id) : '';
  const [history, setHistory] = useState([]);

  // Empty box: show recent and frequent searches instead of results.
  const showHistory = query.trim().length < 1;
  const recent = useMemo(() => recentSearches(history), [history]);
  const frequent = useMemo(() => frequentSearches(history), [history]);

  useEffect(() => {
    if (open) setHistory(loadSearchHistory(userKey));
  }, [open, userKey]);

  const updateHistory = useCallback((change) => {
    setHistory((prev) => {
      const next = change(prev);
      saveSearchHistory(userKey, next);
      return next;
    });
  }, [userKey]);

  const searchFor = useCallback((term) => {
    setQuery(term);
    inputRef.current?.focus();
  }, []);

  const flatMenu = useMemo(() => flattenMenuItems(menuItems), [menuItems]);
  const menuHits = useMemo(
    () => (debounced.trim().length >= 1 ? searchMenuItems(flatMenu, debounced, 8) : []),
    [flatMenu, debounced],
  );

  const recordsQuery = useQuery({
    queryKey: ['global-search', debounced],
    queryFn: async () => (await api.get('/global-search', { params: { q: debounced, limit: 6 } })).data.data,
    enabled: open && debounced.trim().length >= 2,
    staleTime: 30_000,
  });

  const dataGroups = recordsQuery.data?.data || recordsQuery.data?.records?.filter((g) => ['student', 'staff', 'admission', 'school'].includes(g.key)) || [];
  const detailGroups = recordsQuery.data?.details || recordsQuery.data?.records?.filter((g) => !['student', 'staff', 'admission', 'school'].includes(g.key)) || [];

  const flatResults = useMemo(() => {
    const rows = [];
    menuHits.forEach((hit) => rows.push({
      kind: 'menu',
      key: `menu:${hit.to}`,
      title: hit.label,
      meta: [hit.group || 'Menu', hit.module].filter(Boolean).join(' · '),
      hint: 'Menu item',
      path: hit.to,
      icon: Search,
    }));
    dataGroups.forEach((group) => {
      group.items.forEach((item) => rows.push({
        kind: 'data',
        key: `data:${group.key}:${item.id}`,
        title: item.title,
        meta: item.subtitle,
        hint: TYPE_HINT[item.type] || group.label,
        path: item.path,
        icon: FileSearch,
      }));
    });
    detailGroups.forEach((group) => {
      group.items.forEach((item) => rows.push({
        kind: 'detail',
        key: `detail:${group.key}:${item.id}`,
        title: item.title,
        meta: item.subtitle,
        hint: TYPE_HINT[item.type] || group.label,
        path: item.path,
        icon: FileSearch,
      }));
    });
    return rows;
  }, [menuHits, dataGroups, detailGroups]);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setActiveIndex(0);
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [debounced, flatResults.length, showHistory]);

  // Arrow keys move through recent searches while the box is empty, results otherwise.
  const navRows = showHistory ? recent.map((term) => ({ kind: 'history', term })) : flatResults;

  useFocusTrap(panelRef, { active: open, onEscape: onClose });
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const pick = useCallback((row) => {
    if (row?.kind === 'history') {
      searchFor(row.term);
      return;
    }
    updateHistory((prev) => addSearchTerm(prev, query));
    onClose();
    if (row?.path) navigate(row.path);
  }, [navigate, onClose, query, searchFor, updateHistory]);

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => (navRows.length ? (i + 1) % navRows.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => (navRows.length ? (i - 1 + navRows.length) % navRows.length : 0));
    } else if (event.key === 'Enter' && navRows[activeIndex]) {
      event.preventDefault();
      pick(navRows[activeIndex]);
    }
  };

  if (!open) return null;

  // `debounced` lags the box by a moment, so results are hidden as soon as the box is cleared.
  const showMenuSection = !showHistory && menuHits.length > 0;
  const searchingRecords = !showHistory && debounced.trim().length >= 2 && recordsQuery.isFetching;
  const showDataSection = !showHistory && (dataGroups.length > 0 || searchingRecords);
  const showDetailsSection = !showHistory && detailGroups.length > 0;
  const empty = !showHistory && debounced.trim().length >= 2 && !recordsQuery.isFetching && !showMenuSection && !dataGroups.length && !detailGroups.length;

  const renderGroupRows = (groups, keyPrefix) => groups.map((group) => (
    <div key={`${keyPrefix}:${group.key}`} className="mb-1">
      <p className="px-3 py-1 text-xs font-medium text-[#475467]">{group.label}</p>
      <ul>
        {group.items.map((item) => {
          const index = flatResults.findIndex((r) => r.key === `${keyPrefix}:${group.key}:${item.id}`);
          const row = flatResults[index];
          if (!row) return null;
          return (
            <li key={item.id}>
              <ResultRow
                active={activeIndex === index}
                icon={row.icon}
                title={row.title}
                meta={row.meta}
                hint={row.hint}
                onHover={() => setActiveIndex(index)}
                onPick={() => pick(row)}
              />
            </li>
          );
        })}
      </ul>
    </div>
  ));

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-sidebar/45 p-3 pt-[min(12vh,6rem)] sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Global search"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white shadow-[0_24px_48px_-12px_rgba(16,42,67,0.28)]"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 border-b border-[#E4E7EC] px-4 py-3">
          <Search size={20} className="shrink-0 text-[#98A2B3]" />
          <input
            ref={inputRef}
            data-autofocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search menu, students, staff, fees…"
            className="min-w-0 flex-1 bg-transparent text-sm text-[#101828] outline-none placeholder:text-[#98A2B3]"
            autoComplete="off"
            spellCheck={false}
          />
          {recordsQuery.isFetching && <Loader2 size={18} className="shrink-0 animate-spin text-[#98A2B3]" />}
          <button type="button" aria-label="Close search" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#667085] hover:bg-[#F7F9FC]" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[min(60vh,28rem)] overflow-y-auto p-2" role="listbox">
          {showHistory && history.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-[#667085]">
              Type to search navigation or school records.
              <span className="mt-1 block text-xs text-[#98A2B3]">Your recent and frequent searches will show here.</span>
            </p>
          )}

          {showHistory && frequent.length > 0 && (
            <section className="mb-2">
              <h3 className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">Frequent searches</h3>
              <div className="flex flex-wrap gap-2 px-3 pb-2 pt-1">
                {frequent.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => searchFor(term)}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] transition-colors hover:border-primary/40 hover:bg-primary/5"
                  >
                    <TrendingUp size={13} className="shrink-0 text-primary" aria-hidden />
                    <span className="truncate">{term}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {showHistory && recent.length > 0 && (
            <section className="mb-2">
              <div className="flex items-center justify-between px-3 pb-1 pt-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">Recent searches</h3>
                <button
                  type="button"
                  onClick={() => updateHistory(() => [])}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Clear
                </button>
              </div>
              <ul>
                {recent.map((term, index) => (
                  <li key={term} className="relative">
                    <ResultRow
                      active={activeIndex === index}
                      icon={Clock}
                      title={term}
                      className="pr-16"
                      onHover={() => setActiveIndex(index)}
                      onPick={() => searchFor(term)}
                    />
                    <button
                      type="button"
                      aria-label={`Remove "${term}" from recent searches`}
                      onClick={() => updateHistory((prev) => removeSearchTerm(prev, term))}
                      className="absolute right-9 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-[#98A2B3] hover:bg-white hover:text-[#344054]"
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {showMenuSection && (
            <section className="mb-2">
              <h3 className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">Menu items</h3>
              <ul>
                {menuHits.map((hit) => {
                  const index = flatResults.findIndex((r) => r.key === `menu:${hit.to}`);
                  const row = flatResults[index];
                  if (!row) return null;
                  return (
                    <li key={hit.to}>
                      <ResultRow
                        active={activeIndex === index}
                        icon={row.icon}
                        title={row.title}
                        meta={row.meta}
                        hint={row.hint}
                        onHover={() => setActiveIndex(index)}
                        onPick={() => pick(row)}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {showDataSection && (
            <section className="mb-2">
              <h3 className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">Data</h3>
              {searchingRecords && !dataGroups.length && !detailGroups.length && (
                <p className="px-3 py-4 text-sm text-[#667085]">Searching records…</p>
              )}
              {renderGroupRows(dataGroups, 'data')}
            </section>
          )}

          {showDetailsSection && (
            <section className="mb-2">
              <h3 className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">Details</h3>
              {renderGroupRows(detailGroups, 'detail')}
            </section>
          )}

          {empty && (
            <p className="px-3 py-8 text-center text-sm text-[#667085]">No matches for “{debounced.trim()}”.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] bg-[#F7F9FC] px-4 py-2 text-xs text-[#667085]">
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate · <Kbd>Enter</Kbd> open</span>
          <span><Kbd>Esc</Kbd> close</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Registers Cmd/Ctrl+K to open search. */
export function useGlobalSearchShortcut(onOpen) {
  useEffect(() => {
    const onKey = (event) => {
      const key = event.key?.toLowerCase();
      if (key !== 'k') return;
      if (!(event.metaKey || event.ctrlKey)) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return;
      event.preventDefault();
      onOpen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOpen]);
}