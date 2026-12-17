import { useEffect, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { configLoaded } from '../store/slices/schoolConfig';

/**
 * Plan modules for the signed-in user's school (GET /school-modules/me).
 * `isPathEnabled('/app/library')` is false when the longest matching uiPrefix belongs to a
 * module the school's plan (or a Super Admin override) does not include. Unknown paths and
 * super-admin sessions are always allowed. The API enforces the same rule server-side.
 */
/** A module is usable on the web ERP when it is enabled AND its web channel is on (§6: m.web). */
export const webEnabled = (mod) => (typeof mod.web === 'boolean' ? mod.web : Boolean(mod.enabled));

export function usePlanModules(user) {
  const dispatch = useDispatch();
  const enabled = Boolean(user && user.role !== 'super-admin' && user.schoolId !== null);
  const query = useQuery({
    queryKey: ['school-modules', user?.id],
    queryFn: async () => (await api.get('/school-modules/me')).data.data,
    enabled,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!query.data?.modules) return;
    dispatch(configLoaded({ modules: Object.fromEntries(query.data.modules.map((m) => [m.key, webEnabled(m)])) }));
  }, [dispatch, query.data]);

  return useMemo(() => {
    const data = query.data;
    const matcher = (path) => {
      // Unrestricted schools (no plan) can still have modules switched off by a Super Admin override.
      if (!data?.modules?.length) return null;
      if (!data.restricted && data.modules.every(webEnabled)) return null;
      let best = null;
      let length = -1;
      for (const mod of data.modules) {
        for (const prefix of mod.uiPrefixes || []) {
          if ((path === prefix || path.startsWith(`${prefix}/`)) && prefix.length > length) {
            best = mod;
            length = prefix.length;
          }
        }
      }
      return best;
    };
    return {
      data,
      moduleFor: matcher,
      isPathEnabled: (path) => {
        const mod = matcher(path);
        return !mod || webEnabled(mod);
      },
    };
  }, [query.data]);
}

/** Drops menu entries (tuples [to, label, Icon] and groups) whose screens are not in the plan. */
export function filterMenuByPlan(items, isPathEnabled) {
  return items
    .map((entry) => {
      if (Array.isArray(entry)) return isPathEnabled(entry[0]) ? entry : null;
      const children = entry.children.filter(([to]) => isPathEnabled(to));
      return children.length ? { ...entry, children } : null;
    })
    .filter(Boolean);
}
