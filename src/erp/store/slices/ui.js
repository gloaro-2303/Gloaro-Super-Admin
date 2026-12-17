import { createSlice } from '@reduxjs/toolkit';

const uiSlice = createSlice({
  name: 'ui',
  initialState: { sidebarCollapsed: false, mobileNavOpen: false, theme: 'light' },
  reducers: {
    sidebarToggled(state) { state.sidebarCollapsed = !state.sidebarCollapsed; },
    sidebarCollapsedSet(state, { payload }) { state.sidebarCollapsed = Boolean(payload); },
    mobileNavSet(state, { payload }) { state.mobileNavOpen = Boolean(payload); },
    themeSet(state, { payload }) { state.theme = payload === 'dark' ? 'dark' : 'light'; },
    themeToggled(state) { state.theme = state.theme === 'dark' ? 'light' : 'dark'; },
  },
});

export const { sidebarToggled, sidebarCollapsedSet, mobileNavSet, themeSet, themeToggled } = uiSlice.actions;
export default uiSlice.reducer;

export const selectTheme = (state) => state.ui.theme;
export const selectSidebarCollapsed = (state) => state.ui.sidebarCollapsed;
export const selectMobileNavOpen = (state) => state.ui.mobileNavOpen;
