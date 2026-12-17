/**
 * Client side of the Super Admin tenant controls (SUPER_ADMIN_ARCHITECTURE.md §9.8).
 *
 * The API interceptor (api.js) feeds this module; React components subscribe to it:
 * - session-ending codes (TENANT_SUSPENDED / TENANT_BLOCKED / TENANT_EXPIRED / SESSION_REVOKED)
 *   leave a one-shot notice for the login screen (sessionStorage, survives the redirect);
 * - the X-Tenant-Status response header drives the trial / payment-pending / grace banner;
 * - MODULE_DISABLED, LIMIT_REACHED and COMMUNICATION_* errors are broadcast so the shell can
 *   refresh the menu, show the locked-module screen or the limit banner.
 */

export const SESSION_ENDING_CODES = ['TENANT_SUSPENDED', 'TENANT_BLOCKED', 'TENANT_EXPIRED', 'SESSION_REVOKED'];
export const MODULE_CODES = ['MODULE_DISABLED', 'MODULE_NOT_IN_PLAN'];
export const BANNER_STATUSES = ['trial', 'payment_pending', 'grace'];

const NOTICE_KEY = 'edusphere.sessionNotice';

const DEFAULT_MESSAGES = {
  TENANT_SUSPENDED: 'Your school account has been suspended. Please contact your school administrator or support.',
  TENANT_BLOCKED: 'Access to your school account has been blocked. Please contact support.',
  TENANT_EXPIRED: "Your school's subscription has expired. Please contact your school administrator.",
  SESSION_REVOKED: 'You were signed out by an administrator. Please sign in again.',
};

/** True when a 401/403 must end the session without trying a token refresh. */
export function isSessionEnding(error) {
  const status = error?.response?.status;
  const code = error?.response?.data?.code;
  return (status === 401 || status === 403) && SESSION_ENDING_CODES.includes(code);
}

/** Message to show for a session-ending error (server message first). */
export function sessionEndingMessage(error) {
  const data = error?.response?.data || {};
  return data.message || DEFAULT_MESSAGES[data.code] || 'Your session has ended. Please sign in again.';
}

function safe(fn, fallback = null) {
  try { return fn(); } catch { return fallback; }
}

export function setSessionNotice(code, message) {
  safe(() => sessionStorage.setItem(NOTICE_KEY, JSON.stringify({ code, message: message || DEFAULT_MESSAGES[code] || '' , at: Date.now() })));
}

/** Read and clear the notice (shown once on the login screen). */
export function takeSessionNotice() {
  return safe(() => {
    const raw = sessionStorage.getItem(NOTICE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(NOTICE_KEY);
    return JSON.parse(raw);
  });
}

/* -------- tiny pub/sub -------- */
const listeners = new Map(); // event -> Set(fn)
export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event)?.delete(fn);
}
export function emit(event, payload) {
  listeners.get(event)?.forEach((fn) => { try { fn(payload); } catch { /* listener errors never break the API layer */ } });
}

/* -------- X-Tenant-Status -------- */
let tenantStatus = null;
export function getTenantStatus() { return tenantStatus; }
export function setTenantStatus(next) {
  const value = next ? String(next) : null;
  if (value === tenantStatus) return;
  tenantStatus = value;
  emit('tenant-status', value);
}
export function resetTenantSignals() {
  tenantStatus = null;
  emit('tenant-status', null);
}

/**
 * Inspect one API failure and broadcast what the UI should react to. Returns the event name
 * ('session-ended' | 'password-change-required' | 'module-disabled' | 'limit-reached' | 'communication-restricted' | 'maintenance') or null.
 */
export function classifyApiError(error) {
  const status = error?.response?.status;
  const data = error?.response?.data || {};
  if (isSessionEnding(error)) return 'session-ended';
  if (status === 503 && data.code === 'MAINTENANCE') return 'maintenance'; // C3: maintenance window (banner)
  if (status === 403 && data.code === 'PASSWORD_CHANGE_REQUIRED') return 'password-change-required';
  if (status === 403 && MODULE_CODES.includes(data.code)) return 'module-disabled';
  if (status === 409 && data.code === 'LIMIT_REACHED') return 'limit-reached';
  if ((status === 403 && data.code === 'COMMUNICATION_DISABLED') || (status === 429 && data.code === 'COMMUNICATION_LIMIT_REACHED')) return 'communication-restricted';
  return null;
}
