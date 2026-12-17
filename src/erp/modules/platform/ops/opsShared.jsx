import { api, API_ORIGIN } from '../../../api';
import { Badge } from '../../../components/ui';

/* C3 shared helpers for operations, providers, settings and exports screens. */

export function bytes(value) {
  const n = Number(value) || 0;
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export const num = (v) => Number(v || 0).toLocaleString('en-IN');

const LEVEL_TONE = { normal: 'green', warning: 'amber', critical: 'amber', reached: 'red' };
export function LevelBadge({ level }) {
  return <Badge tone={LEVEL_TONE[level] || 'gray'}>{level || 'normal'}</Badge>;
}

const STATUS_TONE = {
  healthy: 'green', ok: 'green', ready: 'green', running: 'blue', queued: 'blue',
  stale: 'amber', unknown: 'gray', disabled: 'gray', expired: 'gray', failing: 'red', failed: 'red',
};
export function StatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status] || 'gray'}>{status || '—'}</Badge>;
}

/** Any of the listed permissions (the server accepts the same fallbacks). */
export const canAny = (can, ...perms) => perms.some((p) => can(p));

/** Ask the API for a signed, short-lived link and open it. `linkUrl` is the POST endpoint. */
export async function openExportLink(linkUrl) {
  const { data } = await api.post(linkUrl, {});
  const url = data?.data?.url;
  if (url) window.open(/^https?:/i.test(url) ? url : `${API_ORIGIN}${url}`, '_blank', 'noopener');
  return data?.data;
}

/** "2026-12-10T10:00" for <input type="datetime-local"> from an ISO string. */
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);
