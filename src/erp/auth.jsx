import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Provider, ReactReduxContext, useDispatch, useSelector } from 'react-redux';
import { QueryClientContext } from '@tanstack/react-query';
import { api } from './api';
import { createAppStore } from './store';
import {
  childSelected, selectChildId, selectUser, sessionEnded, sessionStarted, userUpdated,
} from './store/slices/auth';
import {
  STORAGE_KEYS, onSessionChange, tokenStore, writeStoredUser,
} from './lib/tokenStore';

/**
 * Auth API kept stable for existing screens: `useAuth()` returns
 * { user, childId, updateUser, setChildId, login, logout }.
 * State lives in the Redux `auth` slice. Tokens are held by lib/tokenStore,
 * never in Redux.
 */
const AuthContext = createContext(null);

/** Key of the persisted react-query cache (main.jsx createSyncStoragePersister). */
export const QUERY_CACHE_KEY = 'edusphere.rq';

/**
 * Drop every cached API response (memory + localStorage). Query keys are not user-scoped, so a
 * new session must never see the previous user's cached dashboards, lists or notifications.
 */
function resetQueryCache(queryClient) {
  queryClient?.clear();
  try { localStorage.removeItem(QUERY_CACHE_KEY); } catch { /* storage unavailable */ }
}

function AuthBridge({ children }) {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const childId = useSelector(selectChildId);
  // Optional: isolated test mounts have no QueryClientProvider.
  const queryClient = useContext(QueryClientContext);

  useEffect(() => onSessionChange((event) => {
    if (event.type === 'refresh' && event.user) dispatch(userUpdated(event.user));
    if (event.type === 'logout') {
      resetQueryCache(queryClient);
      dispatch(sessionEnded());
    }
  }), [dispatch, queryClient]);

  const value = useMemo(() => ({
    user,
    childId,
    updateUser: (next) => {
      writeStoredUser(next);
      dispatch(userUpdated(next));
    },
    setChildId: (id) => {
      try { localStorage.setItem(STORAGE_KEYS.child, id); } catch { /* storage unavailable */ }
      dispatch(childSelected(id));
    },
    async login(email, password) {
      const { data } = await api.post('/auth/login', { email, password });
      // Super Admin with MFA: no session yet, the caller asks for a TOTP code (verifyMfa).
      if (data.data?.mfaRequired) return { mfaRequired: true, mfaToken: data.data.mfaToken };
      resetQueryCache(queryClient);
      tokenStore.setSession(data.data);
      writeStoredUser(data.data.user);
      dispatch(sessionStarted(data.data.user));
      return data.data.user;
    },
    async verifyMfa(mfaToken, code) {
      const { data } = await api.post('/auth/mfa/verify', { mfaToken, code });
      resetQueryCache(queryClient);
      tokenStore.setSession(data.data);
      writeStoredUser(data.data.user);
      dispatch(sessionStarted(data.data.user));
      return data.data.user;
    },
    async logout() {
      const refreshToken = tokenStore.getRefreshToken();
      await api.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => {});
      tokenStore.clear();
      writeStoredUser(null);
      resetQueryCache(queryClient);
      dispatch(sessionEnded());
    },
  }), [user, childId, dispatch, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Uses the surrounding Redux store when there is one (main.jsx); otherwise it
 * creates its own so existing tests and isolated mounts keep working.
 */
export function AuthProvider({ children }) {
  const outer = useContext(ReactReduxContext);
  const [ownStore] = useState(() => (outer?.store ? null : createAppStore()));
  if (ownStore) {
    return <Provider store={ownStore}><AuthBridge>{children}</AuthBridge></Provider>;
  }
  return <AuthBridge>{children}</AuthBridge>;
}

export function useAuth() {
  return useContext(AuthContext);
}
