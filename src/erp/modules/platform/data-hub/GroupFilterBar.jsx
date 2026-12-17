import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Layers, X } from 'lucide-react';
import { api, errorMessage } from '../../../api';
import { useNotify } from '../../../components/ui';
import { PLATFORM, usePlatformAccess } from '../lib';
import { inputCls } from '../components';
import { groupTypeLabel, scopeParams } from './lib';

/*
 * Global group / region / tag filter (track F2). Saved per platform admin on the server
 * (GET/PUT /platform/data-hub/me/filter) so it follows the admin across devices and pages.
 * Pages read it with useGlobalGroupFilter() and pass scopeParams(filter) to their list APIs.
 */

const EMPTY = { groupIds: [], groupMatch: 'any', includeSubgroups: true, groups: [] };

export function useGlobalGroupFilter() {
  const { canAny } = usePlatformAccess();
  const allowed = canAny('groups.view');
  const query = useQuery({
    queryKey: [PLATFORM, 'data-hub', 'filter'],
    queryFn: async () => (await api.get('/platform/data-hub/me/filter')).data.data,
    staleTime: 60_000,
    enabled: allowed,
  });
  const filter = allowed ? (query.data || EMPTY) : EMPTY;
  return { filter, params: scopeParams(filter), allowed, loading: query.isLoading };
}

export function useGroups(params, enabled = true) {
  return useQuery({
    queryKey: [PLATFORM, 'data-hub', 'groups', params || {}],
    queryFn: async () => (await api.get('/platform/data-hub/groups', { params })).data.data,
    enabled,
  });
}

export function GroupFilterBar({ className = '' }) {
  const { filter, allowed } = useGlobalGroupFilter();
  const groups = useGroups(undefined, allowed);
  const queryClient = useQueryClient();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  if (!allowed) return null;

  const save = async (next) => {
    setBusy(true);
    try {
      const body = { groupIds: next.groupIds, groupMatch: next.groupMatch, includeSubgroups: next.includeSubgroups };
      const res = await api.put('/platform/data-hub/me/filter', body);
      queryClient.setQueryData([PLATFORM, 'data-hub', 'filter'], res.data.data);
      queryClient.invalidateQueries({ queryKey: [PLATFORM], predicate: (q) => q.queryKey[1] !== 'data-hub' || q.queryKey[2] !== 'filter' });
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const list = Array.isArray(groups.data) ? groups.data : [];
  const chosen = new Set(filter.groupIds || []);
  const available = list.filter((g) => !chosen.has(g.id));
  const nameOf = (id) => list.find((g) => g.id === id) || filter.groups?.find((g) => g.id === id);

  return (
    <div className={`mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-white px-3 py-2 text-sm shadow-card ${className}`} aria-label="Group filter">
      <span className="inline-flex items-center gap-1.5 font-semibold text-ink-muted"><Layers size={15} aria-hidden="true" /> Groups</span>
      {(filter.groupIds || []).map((id) => {
        const g = nameOf(id);
        return (
          <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-700">
            {g?.name || 'Group'}{g?.type ? <span className="text-ink-muted">· {groupTypeLabel(g.type)}</span> : null}
            <button type="button" aria-label={`Remove ${g?.name || 'group'} filter`} disabled={busy} onClick={() => save({ ...filter, groupIds: filter.groupIds.filter((x) => x !== id) })}><X size={12} /></button>
          </span>
        );
      })}
      <select
        className={`${inputCls} w-auto py-1.5 text-xs`}
        value=""
        disabled={busy || !available.length}
        aria-label="Add group filter"
        onChange={(e) => e.target.value && save({ ...filter, groupIds: [...(filter.groupIds || []), e.target.value] })}
      >
        <option value="">{list.length ? '+ Add group, region or tag' : 'No groups yet'}</option>
        {available.map((g) => <option key={g.id} value={g.id}>{g.name} ({groupTypeLabel(g.type)}, {g.schoolCount ?? 0})</option>)}
      </select>
      {(filter.groupIds || []).length > 1 && (
        <select className={`${inputCls} w-auto py-1.5 text-xs`} value={filter.groupMatch} disabled={busy} aria-label="Match" onChange={(e) => save({ ...filter, groupMatch: e.target.value })}>
          <option value="any">In any group</option>
          <option value="all">In all groups</option>
        </select>
      )}
      {(filter.groupIds || []).length > 0 && (
        <>
          <label className="inline-flex items-center gap-1 text-xs text-ink-muted">
            <input type="checkbox" checked={filter.includeSubgroups !== false} disabled={busy} onChange={(e) => save({ ...filter, includeSubgroups: e.target.checked })} /> Include sub-groups
          </label>
          <button type="button" className="text-xs font-semibold text-primary hover:underline" disabled={busy} onClick={() => save({ groupIds: [], groupMatch: 'any', includeSubgroups: true })}>Clear</button>
        </>
      )}
    </div>
  );
}
