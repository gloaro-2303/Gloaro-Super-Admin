import { createSlice } from '@reduxjs/toolkit';

/**
 * Per-module filter state keyed by a scope string such as "students.list".
 * Filters survive navigating away and back.
 */
const filtersSlice = createSlice({
  name: 'filters',
  initialState: {},
  reducers: {
    filtersSet(state, { payload: { scope, values } }) {
      state[scope] = { ...(state[scope] || {}), ...values };
    },
    filtersReplaced(state, { payload: { scope, values } }) {
      state[scope] = { ...values };
    },
    filtersCleared(state, { payload: scope }) {
      delete state[scope];
    },
  },
});

export const { filtersSet, filtersReplaced, filtersCleared } = filtersSlice.actions;
export default filtersSlice.reducer;

const EMPTY = Object.freeze({});
export const selectFilters = (scope) => (state) => state.filters[scope] || EMPTY;
