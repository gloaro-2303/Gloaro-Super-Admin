import { createSlice } from '@reduxjs/toolkit';

/** Academic years known to the client plus the current and the selected one. */
const academicYearSlice = createSlice({
  name: 'academicYear',
  initialState: { years: [], currentId: null, selectedId: null },
  reducers: {
    yearsLoaded(state, { payload }) {
      state.years = payload || [];
      const current = state.years.find((year) => year.isCurrent || year.current) || state.years[0];
      state.currentId = current?.id ?? null;
      if (!state.selectedId || !state.years.some((year) => year.id === state.selectedId)) state.selectedId = state.currentId;
    },
    yearSelected(state, { payload }) {
      state.selectedId = payload;
    },
  },
});

export const { yearsLoaded, yearSelected } = academicYearSlice.actions;
export default academicYearSlice.reducer;

export const selectYears = (state) => state.academicYear.years;
export const selectCurrentYear = (state) => state.academicYear.years.find((year) => year.id === state.academicYear.currentId) || null;
export const selectSelectedYear = (state) => state.academicYear.years.find((year) => year.id === state.academicYear.selectedId) || null;
