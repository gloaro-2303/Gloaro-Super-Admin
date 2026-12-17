import { useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { filtersCleared, filtersSet, selectFilters } from '../../store/slices/filters';

/**
 * Shared, per-module filter state kept in the Redux `filters` slice, so it
 * survives navigating away and back.
 *
 *   const { filters, setFilter, reset, isDirty } = useFilters('students.list', { classId: '', status: 'active' });
 */
export function useFilters(scope, defaults = {}) {
  const dispatch = useDispatch();
  const stored = useSelector(useMemo(() => selectFilters(scope), [scope]));
  const defaultsKey = JSON.stringify(defaults);
  const filters = useMemo(() => ({ ...defaults, ...stored }), [stored, defaultsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const setFilter = useCallback((key, value) => dispatch(filtersSet({ scope, values: { [key]: value } })), [dispatch, scope]);
  const setFilters = useCallback((values) => dispatch(filtersSet({ scope, values })), [dispatch, scope]);
  const reset = useCallback(() => dispatch(filtersCleared(scope)), [dispatch, scope]);
  const isDirty = Object.keys(stored).some((key) => stored[key] !== defaults[key]);

  return { filters, setFilter, setFilters, reset, isDirty };
}
