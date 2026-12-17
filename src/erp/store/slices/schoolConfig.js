import { createSlice } from '@reduxjs/toolkit';

/** Tenant/school settings (name, logo, timezone, currency, enabled modules). */
const initialState = {
  loaded: false,
  school: null,
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  locale: 'en-IN',
  dateFormat: 'dd/MM/yyyy',
  modules: {},
};

const schoolConfigSlice = createSlice({
  name: 'schoolConfig',
  initialState,
  reducers: {
    configLoaded(state, { payload = {} }) {
      return { ...state, ...payload, modules: { ...state.modules, ...(payload.modules || {}) }, loaded: true };
    },
    configReset() {
      return initialState;
    },
  },
});

export const { configLoaded, configReset } = schoolConfigSlice.actions;
export default schoolConfigSlice.reducer;

export const selectSchoolConfig = (state) => state.schoolConfig;
/** Modules default to enabled unless the config explicitly disables them. */
export const selectModuleEnabled = (key) => (state) => state.schoolConfig.modules[key] !== false;
