/*
 * Pure helpers for the Schools Overview hub (track F2). Kept free of React so vitest can cover them.
 */

export const GROUP_TYPES = [
  { value: 'trust', label: 'Trust' },
  { value: 'chain', label: 'Chain' },
  { value: 'region', label: 'Region' },
  { value: 'zone', label: 'Zone' },
  { value: 'franchise', label: 'Franchise' },
  { value: 'tag', label: 'Tag' },
  { value: 'custom', label: 'Custom' },
];

export const groupTypeLabel = (t) => GROUP_TYPES.find((g) => g.value === t)?.label || t || 'Custom';

/** Query params for a saved global filter ({ groupIds, groupMatch, includeSubgroups }); {} when no groups. */
export function scopeParams(filter) {
  const ids = Array.isArray(filter?.groupIds) ? filter.groupIds.filter(Boolean) : [];
  if (!ids.length) return {};
  return {
    groupIds: ids.join(','),
    ...(filter.groupMatch === 'all' ? { groupMatch: 'all' } : {}),
    ...(filter.includeSubgroups === false ? { includeSubgroups: 'false' } : {}),
  };
}

/** Bulk scope body from the same filter. */
export function bulkScope(filter) {
  return {
    groupIds: Array.isArray(filter?.groupIds) ? filter.groupIds : [],
    groupMatch: filter?.groupMatch === 'all' ? 'all' : 'any',
    includeSubgroups: filter?.includeSubgroups !== false,
  };
}

/** Background class for an attendance-rate heatmap cell. */
export function heatClass(rate) {
  if (rate === null || rate === undefined) return 'bg-surface-sunken text-ink-muted';
  if (rate >= 90) return 'bg-success text-white';
  if (rate >= 75) return 'bg-success-50 text-success-700';
  if (rate >= 60) return 'bg-warning-50 text-warning-700';
  return 'bg-danger-50 text-danger-700';
}

export function pctText(v) {
  return v === null || v === undefined ? '—' : `${Number(v).toFixed(1).replace(/\.0$/, '')}%`;
}

export function bytesText(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let x = v / 1024;
  let i = 0;
  while (x >= 1024 && i < units.length - 1) { x /= 1024; i += 1; }
  return `${x.toFixed(x >= 10 ? 0 : 1)} ${units[i]}`;
}

export const LEADERBOARD_OPTIONS = [
  { value: 'studentsEnd', label: 'Students' },
  { value: 'studentGrowth', label: 'Student growth' },
  { value: 'attendanceRate', label: 'Attendance %' },
  { value: 'collectionRate', label: 'Fee collection %' },
  { value: 'feeOutstanding', label: 'Fees outstanding' },
  { value: 'mobileAdoption', label: 'Mobile adoption %' },
  { value: 'platformRevenue', label: 'Platform revenue' },
];

export const BULK_ACTIONS = [
  { value: 'assign_plan', label: 'Assign plan', perm: 'subscriptions.manage' },
  { value: 'apply_version', label: 'Apply latest plan version', perm: 'subscriptions.manage' },
  { value: 'module_override', label: 'Module on / off / inherit', perm: 'modules.override' },
  { value: 'communication', label: 'Communication channels', perm: 'communication.manage' },
  { value: 'limits', label: 'Student / staff limits', perm: 'limits.manage' },
  { value: 'maintenance', label: 'Maintenance window', perm: 'ops.manage' },
  { value: 'announcement', label: 'Announcement', perm: 'announcements.manage' },
];

/** Builds the bulk `payload` from the simple form state of each action. */
export function bulkPayload(action, f = {}) {
  const num = (v) => (v === '' || v === undefined || v === null ? undefined : Number(v));
  switch (action) {
    case 'assign_plan': return { planId: f.planId, billingCycle: f.billingCycle || 'annual' };
    case 'apply_version': return { planId: f.planId };
    case 'module_override': return { changes: [{ key: f.moduleKey, mode: f.mode || 'on' }] };
    case 'communication': {
      const out = {};
      if (f.channel) out[f.channel] = f.channelOn === true || f.channelOn === 'on';
      return out;
    }
    case 'limits': {
      const out = {};
      if (num(f.studentLimit) !== undefined) out.studentLimit = num(f.studentLimit);
      if (num(f.staffLimit) !== undefined) out.staffLimit = num(f.staffLimit);
      if (f.studentPolicy) out.studentPolicy = f.studentPolicy;
      if (f.staffPolicy) out.staffPolicy = f.staffPolicy;
      return out;
    }
    case 'maintenance': return f.clear ? { clear: true } : { active: true, message: f.message || null };
    case 'announcement': return { title: f.title, body: f.body, channels: f.channels?.length ? f.channels : ['in_app'], recipients: f.recipients || 'admins' };
    default: return {};
  }
}
