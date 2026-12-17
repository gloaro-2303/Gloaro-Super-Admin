import axios from 'axios';
import {
  REFRESH_MODE, STORAGE_KEYS, emitSessionChange, tokenStore, writeStoredUser,
} from './lib/tokenStore';
import { attachFormFreeze } from './lib/formFreeze';
import {
  classifyApiError, emit, isSessionEnding, resetTenantSignals, sessionEndingMessage, setSessionNotice, setTenantStatus,
} from './lib/tenantSignals';

// Backend origin comes from VITE_API_URL (e.g. "http://localhost:5000/api"); a trailing
// "/api" is stripped because the clients below append "/api/v1" themselves.
const configuredApi = (import.meta.env?.VITE_API_URL || '').trim();
export const API_ORIGIN = configuredApi
  ? configuredApi.replace(/\/+$/, '').replace(/\/api$/, '')
  : 'http://localhost:5000';

export const api = axios.create({
  baseURL: `${API_ORIGIN}/api/v1`,
  // Lets an httpOnly refresh cookie flow once the API issues one.
  withCredentials: REFRESH_MODE === 'cookie',
});

let refreshing = null;

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout'];
const skipsRefresh = (url = '') => NO_REFRESH.some((path) => url.startsWith(path));

function endSession(notice) {
  if (notice) setSessionNotice(notice.code, notice.message);
  tokenStore.clear();
  writeStoredUser(null);
  resetTenantSignals();
  emitSessionChange({ type: 'logout', reason: notice?.code || null });
  if (window.location.pathname !== '/') window.location.assign('/');
}

async function refreshSession() {
  const refreshToken = tokenStore.getRefreshToken();
  if (!tokenStore.canRefresh()) throw new Error('No refresh token');
  const { data } = await axios.post(
    `${API_ORIGIN}/api/v1/auth/refresh`,
    refreshToken ? { refreshToken } : {},
    { withCredentials: REFRESH_MODE === 'cookie' },
  );
  tokenStore.setSession(data.data);
  if (data.data.user) {
    writeStoredUser(data.data.user);
    emitSessionChange({ type: 'refresh', user: data.data.user });
  }
  return data.data.accessToken;
}

function sharedRefresh() {
  refreshing = refreshing || refreshSession().finally(() => { refreshing = null; });
  return refreshing;
}

api.interceptors.request.use(async (config) => {
  let token = tokenStore.getAccessToken();
  // Access tokens are memory-only, so after a reload restore one before the first call.
  if (!token && !skipsRefresh(config.url) && tokenStore.canRefresh() && localStorage.getItem(STORAGE_KEYS.user)) {
    token = await sharedRefresh().catch(() => null);
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Ends the session for a suspended / blocked / expired school or a revoked session (§9.8). Never refreshes. */
export function endSessionFor(error) {
  endSession({ code: error.response.data.code, message: sessionEndingMessage(error) });
}

api.interceptors.response.use(
  (response) => {
    const tenant = response.headers?.['x-tenant-status'];
    if (tenant) setTenantStatus(tenant);
    return response;
  },
  async (error) => {
    const original = error.config;
    const tenant = error.response?.headers?.['x-tenant-status'];
    if (tenant) setTenantStatus(tenant);
    // Login itself shows TENANT_* on the form; everywhere else a session-ending code logs out at once.
    if (isSessionEnding(error) && !(original?.url || '').startsWith('/auth/login')) {
      endSessionFor(error);
      return Promise.reject(error);
    }
    const signal = classifyApiError(error);
    if (signal) emit(signal, { ...(error.response.data?.details || {}), code: error.response.data?.code, message: error.response.data?.message, url: original?.url });
    const expired = error.response?.status === 401 && original && !original._retry && !skipsRefresh(original.url);
    if (!expired) return Promise.reject(error);
    original._retry = true;
    try {
      const token = await sharedRefresh();
      original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch (refreshError) {
      // The refresh endpoint answers 401 TENANT_* / SESSION_REVOKED for a suspended school.
      if (isSessionEnding(refreshError)) endSessionFor(refreshError);
      else endSession();
      return Promise.reject(error);
    }
  },
);

// Registered after the refresh interceptor so a form stays frozen through a 401 retry.
attachFormFreeze(api);

export function errorMessage(error) {
  return error?.response?.data?.message || 'Something went wrong. Please try again.';
}

export function fileUrl(path) {
  if (!path) return null;
  return /^https?:\/\//i.test(path) ? path : `${API_ORIGIN}${path}`;
}
