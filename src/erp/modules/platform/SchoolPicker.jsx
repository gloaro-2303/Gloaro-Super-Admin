import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../../api';
import { PLATFORM } from './lib';
import { inputCls } from './components';

/**
 * Searchable school picker for the Super Admin console (F1).
 * Works at any number of schools: it asks the server for at most 20 matches per search
 * (GET /platform/schools/options?q=) instead of downloading the whole school list.
 *
 *   <SchoolPicker value={id} onChange={setId} />                 single
 *   <SchoolPicker multiple value={ids} onChange={setIds} />      several
 */
function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

async function fetchOptions(params) {
  const res = await api.get('/platform/schools/options', { params });
  return res.data.data || { items: [], total: 0 };
}

export function SchoolPicker({ value, onChange, multiple = false, placeholder = 'Search schools by name, code or city', status, disabled = false, className = '', 'aria-label': ariaLabel = 'School' }) {
  const listId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef(null);
  const q = useDebounced(text.trim());
  const selectedIds = useMemo(() => (multiple ? (value || []) : value ? [value] : []), [multiple, value]);

  const search = useQuery({
    queryKey: [PLATFORM, 'school-options', q, status || ''],
    queryFn: () => fetchOptions({ q: q || undefined, status: status || undefined, limit: 20 }),
    enabled: open && !disabled,
    staleTime: 30_000,
  });
  // Labels for the current selection (also when it was set before this picker loaded).
  const chosen = useQuery({
    queryKey: [PLATFORM, 'school-options-ids', selectedIds.join(',')],
    queryFn: () => fetchOptions({ ids: selectedIds.join(',') }),
    enabled: selectedIds.length > 0,
    staleTime: 60_000,
  });
  const labelOf = useMemo(() => new Map((chosen.data?.items || []).map((s) => [s.id, s])), [chosen.data]);
  const items = search.data?.items || [];

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const pick = (school) => {
    if (multiple) {
      const next = selectedIds.includes(school.id) ? selectedIds.filter((id) => id !== school.id) : [...selectedIds, school.id];
      onChange(next);
    } else {
      onChange(school.id);
      setOpen(false);
      setText('');
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && open && items[active]) { e.preventDefault(); pick(items[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  const single = !multiple && value ? labelOf.get(value) : null;

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      {multiple && selectedIds.length > 0 && (
        <div className="mb-1 flex flex-wrap gap-1">
          {selectedIds.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs">
              {labelOf.get(id)?.name || '…'}
              <button type="button" aria-label={`Remove ${labelOf.get(id)?.name || 'school'}`} onClick={() => onChange(selectedIds.filter((x) => x !== id))}><X size={12} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          className={inputCls}
          disabled={disabled}
          placeholder={single ? `${single.name} (${single.code})` : placeholder}
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {!multiple && value && (
          <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted" aria-label="Clear school" onClick={() => onChange('')}><X size={14} /></button>
        )}
      </div>
      {!multiple && single && !text && (
        <div className="mt-1 text-xs text-ink-muted">Selected: {single.name} ({single.code})</div>
      )}
      {open && (
        <ul id={listId} role="listbox" aria-multiselectable={multiple || undefined} className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg">
          {search.isLoading && <li className="px-2 py-1.5 text-sm text-ink-muted">Searching…</li>}
          {search.error && <li className="px-2 py-1.5 text-sm text-danger">Could not load schools</li>}
          {!search.isLoading && !search.error && items.length === 0 && <li className="px-2 py-1.5 text-sm text-ink-muted">No schools match</li>}
          {items.map((s, i) => {
            const selected = selectedIds.includes(s.id);
            return (
              <li
                key={s.id}
                role="option"
                aria-selected={selected}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-sm ${i === active ? 'bg-surface-muted' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); pick(s); }}
              >
                <span className="truncate">{multiple && <input type="checkbox" readOnly checked={selected} className="mr-2 align-middle" tabIndex={-1} />}{s.name} <span className="text-xs text-ink-muted">{s.code}{s.city ? ` · ${s.city}` : ''}</span></span>
                <span className="text-xs text-ink-muted">{s.status}</span>
              </li>
            );
          })}
          {search.data && search.data.total > items.length && (
            <li className="px-2 py-1 text-xs text-ink-muted">Showing {items.length} of {search.data.total}. Type to narrow the list.</li>
          )}
        </ul>
      )}
    </div>
  );
}

export default SchoolPicker;
