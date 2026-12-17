import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Star, Trash2, Users } from 'lucide-react';
import { api, errorMessage } from '../../../api';
import { Button, useNotify } from '../../../components/ui';
import { PLATFORM } from '../lib';

/*
 * D2: saved filter views per account (server-side, GET/POST/PATCH/DELETE /platform/me/views).
 * Views can be shared with the team (read-only for others) and one can be the default, applied
 * once when the list first opens. Views saved in this browser by the older local version are
 * imported once (POST /platform/me/views/import) and the local copy is removed.
 */

export const VIEW_SCOPES = ['schools', 'tickets', 'invoices', 'leads'];

/** Drop empty values so a view only stores what was actually filtered. Pure (tested). */
export function cleanFilters(filters) {
  return Object.fromEntries(Object.entries(filters || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined));
}

/** Browser-saved views from the pre-D2 version, or [] — never throws. */
export function readLegacyViews(legacyKey) {
  if (!legacyKey) return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(legacyKey) || '[]');
    return Array.isArray(raw) ? raw.filter((v) => v && v.name && v.filters).map((v) => ({ name: String(v.name).slice(0, 60), filters: v.filters })) : [];
  } catch {
    return [];
  }
}

const viewsKey = (scope) => [PLATFORM, 'saved-views', scope];

export function useSavedViews(scope) {
  return useQuery({
    queryKey: viewsKey(scope),
    queryFn: async () => (await api.get('/platform/me/views', { params: { scope } })).data.data,
    staleTime: 60_000,
  });
}

export function SavedViews({ scope, filters, onApply, legacyKey = null, applyDefault = true }) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const query = useSavedViews(scope);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const importedRef = useRef(false);
  const defaultAppliedRef = useRef(false);
  const views = query.data || [];

  const refresh = () => queryClient.invalidateQueries({ queryKey: viewsKey(scope) });

  // One-off import of views saved in this browser by the older local-only version.
  useEffect(() => {
    if (importedRef.current || !query.isSuccess) return;
    importedRef.current = true;
    const legacy = readLegacyViews(legacyKey);
    if (!legacy.length) return;
    api.post('/platform/me/views/import', { scope, views: legacy })
      .then(() => {
        try { window.localStorage.removeItem(legacyKey); } catch { /* storage unavailable */ }
        refresh();
      })
      .catch(() => { /* keep the local copy; try again next visit */ });
  }, [query.isSuccess]); // eslint-disable-line react-hooks/exhaustive-deps

  // Apply the default view once, when the list first opens.
  useEffect(() => {
    if (!applyDefault || defaultAppliedRef.current || !query.isSuccess) return;
    defaultAppliedRef.current = true;
    const def = views.find((v) => v.isDefault && v.mine);
    if (def) onApply(def.filters || {});
  }, [query.isSuccess]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, success) => {
    setBusy(true);
    try {
      await fn();
      if (success) notify.success(success);
      refresh();
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    run(async () => {
      await api.post('/platform/me/views', { scope, name: clean, filters: cleanFilters(filters), shared });
      setName('');
      setShared(false);
      setNaming(false);
    }, 'View saved');
  };

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" data-testid={`saved-views-${scope}`}>
      <Bookmark size={15} className="text-ink-muted" aria-hidden="true" />
      <span className="text-xs font-semibold text-ink-muted">Saved views</span>
      {query.isLoading && <span className="text-xs text-ink-faint">loading…</span>}
      {query.isError && <span className="text-xs text-danger-700">Could not load views</span>}
      {query.isSuccess && views.length === 0 && <span className="text-xs text-ink-faint">none yet</span>}
      {views.map((v) => (
        <span key={v.id} className="inline-flex items-center overflow-hidden rounded-full border border-line text-xs">
          <button type="button" className="inline-flex items-center gap-1 px-2.5 py-1 hover:bg-surface-subtle" onClick={() => onApply(v.filters || {})} title={v.mine ? 'Apply view' : 'Shared by a teammate'}>
            {v.isDefault && v.mine && <Star size={11} className="text-warning-600" aria-label="Default view" />}
            {!v.mine && <Users size={11} className="text-ink-muted" aria-label="Shared view" />}
            {v.name}
          </button>
          {v.mine && (
            <>
              <button
                type="button"
                aria-label={v.isDefault ? `Unset ${v.name} as default` : `Make ${v.name} the default view`}
                className="border-l border-line px-1.5 py-1 text-ink-muted hover:bg-surface-subtle"
                disabled={busy}
                onClick={() => run(() => api.patch(`/platform/me/views/${v.id}`, { isDefault: !v.isDefault }), v.isDefault ? 'Default cleared' : 'Default view set')}
              >
                <Star size={12} />
              </button>
              <button
                type="button"
                aria-label={v.shared ? `Stop sharing ${v.name}` : `Share ${v.name} with the team`}
                className={`border-l border-line px-1.5 py-1 hover:bg-surface-subtle ${v.shared ? 'text-primary' : 'text-ink-muted'}`}
                disabled={busy}
                onClick={() => run(() => api.patch(`/platform/me/views/${v.id}`, { shared: !v.shared }), v.shared ? 'View is private now' : 'View shared with the team')}
              >
                <Users size={12} />
              </button>
              <button
                type="button"
                aria-label={`Delete view ${v.name}`}
                className="border-l border-line px-1.5 py-1 text-ink-muted hover:bg-surface-subtle"
                disabled={busy}
                onClick={() => run(() => api.delete(`/platform/me/views/${v.id}`), 'View deleted')}
              >
                <Trash2 size={12} />
              </button>
            </>
          )}
        </span>
      ))}
      {naming ? (
        <form className="inline-flex flex-wrap items-center gap-1" onSubmit={save}>
          <input autoFocus className="h-8 w-40 rounded-lg border border-line bg-white px-2 text-xs" placeholder="View name" aria-label="View name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <label className="flex items-center gap-1 text-xs text-ink-soft">
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Share with team
          </label>
          <Button size="sm" type="submit" disabled={!name.trim() || busy}>Save</Button>
          <Button size="sm" variant="secondary" type="button" onClick={() => setNaming(false)}>Cancel</Button>
        </form>
      ) : (
        <button type="button" className="rounded-full border border-dashed border-line px-2.5 py-1 text-xs text-ink-body hover:bg-surface-subtle" onClick={() => setNaming(true)}>+ Save current filters</button>
      )}
    </div>
  );
}
