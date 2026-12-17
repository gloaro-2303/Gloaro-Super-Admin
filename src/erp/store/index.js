import { combineReducers, configureStore } from '@reduxjs/toolkit';
import auth, { sessionStarted, childSelected } from './slices/auth';
import academicYear from './slices/academicYear';
import schoolConfig from './slices/schoolConfig';
import ui, { themeSet } from './slices/ui';
import filters from './slices/filters';
import notifications from './slices/notifications';
import { STORAGE_KEYS, readStoredUser } from '../lib/tokenStore';

export const rootReducer = combineReducers({ auth, academicYear, schoolConfig, ui, filters, notifications });

function safeRead(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

/**
 * Builds a store. Unless `preloadedState` is given it hydrates the non-secret
 * bits (user profile, selected child, theme) from localStorage, so a reload
 * keeps the signed-in shell while the API session is restored silently.
 */
export function createAppStore({ preloadedState, hydrate = !preloadedState } = {}) {
  const store = configureStore({ reducer: rootReducer, preloadedState });
  if (hydrate) {
    const user = readStoredUser();
    if (user) store.dispatch(sessionStarted(user));
    const child = safeRead(STORAGE_KEYS.child);
    if (child) store.dispatch(childSelected(child));
    if (safeRead(STORAGE_KEYS.theme) === 'dark') store.dispatch(themeSet('dark'));
  }
  return store;
}

export * from './hooks';
