import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Applies filters passed in the URL (dashboard drill-down links) once, then removes those params
 * from the URL so later manual filter changes are not overridden by them.
 *
 * - keys: query params to read.
 * - apply(values): sets the page's filter state.
 * - ready: wait until options that `resolve` needs (class list, departments, ...) are loaded.
 * - resolve(values): optional mapping, e.g. a class name to its id.
 */
export function useLinkedFilters(keys, apply, { ready = true, resolve } = {}) {
  const [params, setParams] = useSearchParams();
  const applied = useRef('');
  useEffect(() => {
    if (!ready) return;
    const values = {};
    for (const key of keys) {
      const value = params.get(key);
      if (value !== null && value !== '') values[key] = value;
    }
    if (!Object.keys(values).length) return;
    const signature = JSON.stringify(values);
    if (applied.current === signature) return; // React strict mode runs effects twice
    applied.current = signature;
    apply(resolve ? resolve(values) : values);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      keys.forEach((key) => next.delete(key));
      return next;
    }, { replace: true });
  }, [ready, params]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Id of the row whose name matches (case and spacing ignored), e.g. a class or department name. */
export function idByName(rows, name, { id = 'id', label = 'name' } = {}) {
  if (!name) return '';
  const wanted = String(name).trim().toLowerCase();
  return (rows || []).find((row) => String(row?.[label] ?? '').trim().toLowerCase() === wanted)?.[id] || '';
}
