/**
 * Session token holder.
 *
 * - The access token lives in memory only (never localStorage, never Redux).
 * - The refresh token strategy is chosen by VITE_AUTH_REFRESH_MODE:
 *     'cookie'  -> nothing is stored client-side; /auth/refresh is called with
 *                  credentials so an httpOnly cookie set by the API is used.
 *     'storage' -> (default, transitional) the refresh token is kept in
 *                  localStorage under the legacy key so a page reload keeps the
 *                  session, because the API does not yet issue an httpOnly
 *                  refresh cookie. Switch to 'cookie' once it does.
 * - The user profile (non-secret) stays under `edusphere.user` because several
 *   screens and tests read it for hydration.
 */
const storagePrefix = String(
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_AUTH_STORAGE_PREFIX) || 'edusphere',
).replace(/\.+$/, '') || 'edusphere';

export const STORAGE_KEYS = {
  token: `${storagePrefix}.token`,
  refresh: `${storagePrefix}.refresh`,
  user: `${storagePrefix}.user`,
  child: `${storagePrefix}.child`,
  theme: `${storagePrefix}.theme`,
};

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
export const REFRESH_MODE = env.VITE_AUTH_REFRESH_MODE === 'cookie' ? 'cookie' : 'storage';

let accessToken = null;
let memoryRefresh = null;

function safe(fn, fallback = null) {
  try { return fn(); } catch { return fallback; }
}

// ---- C1 BEGIN: support session (Super Admin impersonation) tab ----
// A support session lives only in this browser tab (sessionStorage): its access token (<= 30 min,
// no refresh token) and the impersonated user. The Super Admin's own session in other tabs
// (localStorage) is never touched.
export const IMP_KEYS = { token: `${storagePrefix}.imp.token`, user: `${storagePrefix}.imp.user`, session: `${storagePrefix}.imp.session` };
function ss(fn, fallback = null) {
  try { return fn(window.sessionStorage); } catch { return fallback; }
}
export function isSupportSession() {
  return Boolean(ss((s) => s.getItem(IMP_KEYS.token)));
}
export function startSupportSession({ accessToken, user, session }) {
  ss((s) => {
    s.setItem(IMP_KEYS.token, accessToken);
    s.setItem(IMP_KEYS.user, JSON.stringify(user));
    s.setItem(IMP_KEYS.session, JSON.stringify(session || {}));
  });
}
export function supportSessionInfo() {
  return ss((s) => JSON.parse(s.getItem(IMP_KEYS.session) || 'null'));
}
export function endSupportSession() {
  ss((s) => Object.values(IMP_KEYS).forEach((k) => s.removeItem(k)));
}
// ---- C1 END ----

// One-time cleanup: access tokens are no longer persisted.
safe(() => localStorage.removeItem(STORAGE_KEYS.token));

export const tokenStore = {
  mode: REFRESH_MODE,
  getAccessToken: () => (isSupportSession() ? ss((st) => st.getItem(IMP_KEYS.token)) : accessToken), // C1
  setAccessToken: (token) => { accessToken = token || null; },
  getRefreshToken() {
    if (isSupportSession()) return null; // C1
    if (REFRESH_MODE === 'cookie') return memoryRefresh;
    return memoryRefresh || safe(() => localStorage.getItem(STORAGE_KEYS.refresh));
  },
  setRefreshToken(token) {
    if (isSupportSession()) return; // C1
    memoryRefresh = token || null;
    if (REFRESH_MODE === 'storage') {
      safe(() => (token ? localStorage.setItem(STORAGE_KEYS.refresh, token) : localStorage.removeItem(STORAGE_KEYS.refresh)));
    }
  },
  /** Store both tokens from an auth response payload ({ accessToken, refreshToken }). */
  setSession({ accessToken: access, refreshToken } = {}) {
    this.setAccessToken(access);
    if (refreshToken) this.setRefreshToken(refreshToken);
  },
  /** True when a silent refresh is worth attempting. */
  canRefresh() {
    if (isSupportSession()) return false; // C1
    return REFRESH_MODE === 'cookie' || Boolean(this.getRefreshToken());
  },
  clear() {
    if (isSupportSession()) { endSupportSession(); return; } // C1: never clears the Super Admin's own session
    accessToken = null;
    memoryRefresh = null;
    safe(() => {
      localStorage.removeItem(STORAGE_KEYS.token);
      localStorage.removeItem(STORAGE_KEYS.refresh);
    });
  },
};

export function readStoredUser() {
  if (isSupportSession()) return ss((st) => JSON.parse(st.getItem(IMP_KEYS.user) || 'null')); // C1
  return safe(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.user);
    return raw ? JSON.parse(raw) : null;
  });
}

export function writeStoredUser(user) {
  if (isSupportSession()) { if (user) ss((st) => st.setItem(IMP_KEYS.user, JSON.stringify(user))); return; } // C1
  safe(() => (user ? localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user)) : localStorage.removeItem(STORAGE_KEYS.user)));
}

const listeners = new Set();
/** Subscribe to session changes coming from outside React (e.g. silent refresh). */
export function onSessionChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function emitSessionChange(event) {
  listeners.forEach((listener) => listener(event));
}
