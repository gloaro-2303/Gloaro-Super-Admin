import { cx } from './cx';

export const BADGE_TONES = {
  gray: 'bg-surface-sunken text-ink-soft',
  blue: 'bg-info-50 text-info-700',
  green: 'bg-success-50 text-success-700',
  amber: 'bg-warning-50 text-warning-700',
  red: 'bg-danger-50 text-danger-700',
  purple: 'bg-[#F4F3FF] text-[#5925DC]',
  primary: 'bg-primary-50 text-primary-700',
};

export function Badge({ tone = 'gray', dot = false, title, className, children }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', BADGE_TONES[tone] || BADGE_TONES.gray, className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Common ERP statuses mapped to tones; override or extend with `map`. */
export const STATUS_TONES = {
  active: 'green',
  approved: 'green',
  paid: 'green',
  present: 'green',
  published: 'green',
  completed: 'green',
  pending: 'amber',
  partial: 'amber',
  late: 'amber',
  draft: 'gray',
  inactive: 'gray',
  archived: 'gray',
  rejected: 'red',
  cancelled: 'red',
  overdue: 'red',
  absent: 'red',
  failed: 'red',
  scheduled: 'purple',
  submitted: 'blue',
  processing: 'blue',
};

export function humanize(value) {
  return String(value ?? '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export function StatusPill({ status, map, label, className }) {
  const key = String(status ?? '').toLowerCase();
  const tone = (map && map[key]) || STATUS_TONES[key] || 'gray';
  return <Badge tone={tone} dot className={className}>{label || humanize(status)}</Badge>;
}
