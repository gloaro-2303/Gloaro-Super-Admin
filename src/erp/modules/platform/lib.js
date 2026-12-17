import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';

export const PLATFORM = 'platform';

export function money(value) {
  const amount = Number(value || 0);
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatWhen(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function usePlatformQuery(key, url, params, enabled = true) {
  return useQuery({
    queryKey: [PLATFORM, key, params || {}],
    queryFn: async () => (await api.get(url, { params })).data.data,
    enabled,
  });
}

/**
 * Current platform admin's role + effective permissions (GET /platform/me). Used only to hide or
 * disable actions the role lacks; the server enforces every permission regardless.
 * While loading (or if the call fails) everything is shown, so nothing flickers away wrongly.
 */
export function usePlatformAccess({ enabled = true } = {}) {
  const query = useQuery({
    queryKey: [PLATFORM, 'me'],
    queryFn: async () => (await api.get('/platform/me')).data.data,
    staleTime: 60_000,
    enabled,
  });
  const perms = query.data?.permissions;
  const set = Array.isArray(perms) ? new Set(perms) : null;
  const can = (...needed) => !set || needed.every((p) => set.has(p));
  // Any one of the given permissions (menu gating). Unknown/loading = visible; the server still enforces.
  const canAny = (...needed) => !set || needed.some((p) => set.has(p));
  return { ...query, me: query.data || null, can, canAny };
}

export const SCHOOL_TYPES = ['Private', 'Public', 'Government-Aided', 'International'];
export const BOARDS = ['CBSE', 'ICSE', 'State Board', 'IB', 'Other'];
export const PAYMENT_METHODS = ['UPI', 'Net Banking', 'Credit Card', 'Prototype Simulation', 'Manual'];
export const REPORT_TYPES = [
  { value: 'school', label: 'School' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'revenue', label: 'Revenue & Payment' },
  { value: 'activity', label: 'Platform Activity' },
  { value: 'user', label: 'User' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'fee', label: 'Fee' },
  { value: 'login', label: 'Login' },
  { value: 'engagement', label: 'Engagement' },
  { value: 'communication', label: 'Communication' },
  { value: 'history', label: 'Report History' },
];

export const ACCESS_CYCLE = ['none', 'read', 'write', 'full'];
export function nextAccess(current) {
  const flags = current || {};
  const level = flags.delete && flags.write ? 'full' : flags.write ? 'write' : flags.read ? 'read' : 'none';
  const idx = ACCESS_CYCLE.indexOf(level);
  return ACCESS_CYCLE[(idx + 1) % ACCESS_CYCLE.length];
}
export function accessLabel(flags) {
  if (!flags) return 'None';
  if (flags.delete && flags.write) return 'Full';
  if (flags.write) return 'Write';
  if (flags.read) return 'Read';
  return 'None';
}

// ---- B4 super-admin SaaS helpers ----

/** Every tenant status the API can return (SUPER_ADMIN_ARCHITECTURE.md §5). */
export const TENANT_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'trial', label: 'Trial' },
  { value: 'payment_pending', label: 'Payment pending' },
  { value: 'grace', label: 'Grace period' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'expired', label: 'Expired' },
  { value: 'pending', label: 'Pending' },
];

/** StatusPill tone map for tenant, subscription, invoice and plan statuses. */
export const STATUS_MAP = {
  active: 'green',
  trial: 'blue',
  payment_pending: 'amber',
  grace: 'amber',
  pending: 'amber',
  suspended: 'red',
  blocked: 'red',
  expired: 'red',
  inactive: 'gray',
  archived: 'gray',
  draft: 'gray',
  issued: 'blue',
  partially_paid: 'amber',
  paid: 'green',
  overdue: 'red',
  void: 'gray',
  scheduled: 'purple',
  sent: 'green',
  sending: 'blue',
  cancelled: 'gray',
  failed: 'red',
  successful: 'green',
};

export const statusLabel = (value) => TENANT_STATUSES.find((s) => s.value === value)?.label
  || String(value || '—').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** Utilization bands (§7): normal <70, approaching 70–89, critical 90–99, reached ≥100. */
export function utilizationLevel(used, limit) {
  // null/undefined/'' = unlimited; 0 = no seats, i.e. already at the limit (matches the backend).
  if (limit == null || limit === '') return 'normal';
  if (Number(limit) <= 0) return 'reached';
  const percent = (Number(used || 0) / Number(limit)) * 100;
  if (percent >= 100) return 'reached';
  if (percent >= 90) return 'critical';
  if (percent >= 70) return 'approaching';
  return 'normal';
}

export const LEVEL_STYLE = {
  normal: { bar: 'bg-success', text: 'text-success-700', label: 'Normal', tone: 'green' },
  approaching: { bar: 'bg-warning', text: 'text-warning-700', label: 'Approaching limit', tone: 'amber' },
  critical: { bar: 'bg-orange-500', text: 'text-orange-700', label: 'Critical', tone: 'red' },
  reached: { bar: 'bg-danger', text: 'text-danger-700', label: 'Limit reached', tone: 'red' },
};

export const RANGE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom range' },
];

/** Query params for a range filter value { range, from, to }; custom without both dates falls back to 30d. */
export function rangeParams({ range = '30d', from, to } = {}) {
  if (range === 'custom') return from && to ? { range, from, to } : { range: '30d' };
  return { range };
}

export const BILLING_CYCLES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half-yearly' },
  { value: 'annual', label: 'Annual' },
];

export const SUPPORT_LEVELS = ['standard', 'priority', 'premium', 'dedicated'];

/** Unwraps the paginated envelope ({ data:[...], pagination }) or a plain array. */
export function listOf(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}

/** Error code from an axios error ({ code } in the API envelope). */
export const errorCode = (error) => error?.response?.data?.code || null;

/** Every key in queryClient that holds platform data. */
export const invalidatePlatform = (queryClient) => queryClient.invalidateQueries({ queryKey: [PLATFORM] });

export function percentOf(used, limit) {
  if (limit == null || limit === '') return null;
  if (Number(limit) <= 0) return 100;
  return Math.min(999, Math.round((Number(used || 0) / Number(limit)) * 100));
}

/** GET /platform/modules returns { modules, plans }; tolerate a bare array too. */
export const modulesOf = (data) => (Array.isArray(data) ? data : data?.modules || []);
