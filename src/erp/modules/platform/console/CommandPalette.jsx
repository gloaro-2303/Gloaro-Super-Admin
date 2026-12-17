import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Building2, CornerDownLeft, FileText, Layers, LifeBuoy, Search, UserCog, X } from 'lucide-react';
import { api } from '../../../api';
import { cx } from '../../../components/ui';

/*
 * Super Admin command palette (C4): Ctrl/⌘+K or "/" opens it. Searches schools, platform admins,
 * invoices, plans and (when the support track provides them) tickets through
 * GET /platform/console/search, plus the console's own pages. ↑/↓ to move, Enter to open.
 */

const TYPE_META = {
  page: { label: 'Page', icon: Layers },
  school: { label: 'School', icon: Building2 },
  admin: { label: 'Admin', icon: UserCog },
  invoice: { label: 'Invoice', icon: FileText },
  plan: { label: 'Plan', icon: Layers },
  ticket: { label: 'Ticket', icon: LifeBuoy },
};

export function useDebounced(value, ms = 200) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Pages from the sidebar menu that match the text (pure, unit-tested). */
export function matchPages(menuItems = [], text = '') {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const flat = menuItems.flatMap((entry) => (Array.isArray(entry) ? [entry] : (entry.children || [])));
  return flat
    .filter(([, label]) => String(label).toLowerCase().includes(q))
    .slice(0, 5)
    .map(([to, label]) => ({ type: 'page', id: to, title: label, subtitle: to, href: to }));
}

export function CommandPalette({ open, onClose, menuItems = [] }) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const q = useDebounced(text.trim(), 200);

  useEffect(() => {
    if (open) { setText(''); setActive(0); setTimeout(() => inputRef.current?.focus(), 0); }
  }, [open]);

  const search = useQuery({
    queryKey: ['platform', 'console-search', q],
    queryFn: async () => (await api.get('/platform/console/search', { params: { q } })).data.data,
    enabled: open && q.length >= 1,
    staleTime: 15_000,
  });

  const results = useMemo(() => [...matchPages(menuItems, text), ...(search.data?.results || [])], [menuItems, text, search.data]);
  useEffect(() => { setActive(0); }, [q]);

  if (!open) return null;

  const go = (item) => {
    if (!item) return;
    onClose();
    navigate(item.href);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => Math.min(results.length - 1, i + 1)); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    if (event.key === 'Enter') { event.preventDefault(); go(results[active]); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-3 pt-[10vh]" role="presentation" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the platform"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-white shadow-pop"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line-soft px-4">
          <Search size={18} className="shrink-0 text-ink-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search schools, invoices, plans, admins, tickets…"
            aria-label="Search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="command-results"
            aria-activedescendant={results[active] ? `cmd-${active}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-faint"
          />
          <button type="button" aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg text-ink-muted hover:bg-surface-subtle" onClick={onClose}><X size={16} /></button>
        </div>
        <ul id="command-results" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
          {!text.trim() && <li className="px-3 py-6 text-center text-sm text-ink-muted">Type to search. Shortcuts: <kbd className="rounded border border-line px-1">g</kbd> then <kbd className="rounded border border-line px-1">s</kbd> schools · <kbd className="rounded border border-line px-1">?</kbd> all shortcuts</li>}
          {text.trim() && search.isFetching && results.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-muted">Searching…</li>}
          {text.trim() && search.isError && <li role="alert" className="px-3 py-6 text-center text-sm text-danger-700">Search failed. Try again.</li>}
          {text.trim() && !search.isFetching && !search.isError && results.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-muted">No matches for “{text.trim()}”.</li>}
          {results.map((item, index) => {
            const meta = TYPE_META[item.type] || TYPE_META.page;
            const Icon = meta.icon;
            return (
              <li
                key={`${item.type}-${item.id}`}
                id={`cmd-${index}`}
                role="option"
                aria-selected={index === active}
                className={cx('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5', index === active ? 'bg-primary-50' : 'hover:bg-surface-subtle')}
                onMouseEnter={() => setActive(index)}
                onClick={() => go(item)}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-sunken text-ink-soft"><Icon size={16} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink-strong">{item.title}</span>
                  <span className="block truncate text-xs text-ink-muted">{item.subtitle}</span>
                </span>
                <span className="shrink-0 rounded-full bg-surface-sunken px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-soft">{meta.label}</span>
                {index === active && <CornerDownLeft size={14} className="shrink-0 text-ink-faint" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
