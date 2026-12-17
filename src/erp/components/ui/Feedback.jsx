import { AlertTriangle, Inbox } from 'lucide-react';
import { cx } from './cx';
import { Button } from './Button';
import { SchoolLoadingAnimation } from './SchoolLoadingAnimation';
import { PageLoadingState } from './PageLoadingState';
import { useLoadingPhase } from './useLoadingPhase';

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={cx('animate-pulse rounded-md bg-line-soft', className)} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 5, cols = 4 }) {
  return (
    <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }, (__, col) => <Skeleton key={col} className="h-4" />)}
        </div>
      ))}
    </div>
  );
}

function PageSkeletonLayout() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading page">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <div className="rounded-xl border border-line-soft bg-white">
        <SkeletonRows rows={6} cols={4} />
      </div>
    </div>
  );
}

function CompactSkeletonLayout() {
  return (
    <div className="space-y-3 py-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6 max-w-full" />
      <Skeleton className="h-4 w-2/3 max-w-full" />
      <Skeleton className="mt-2 h-24 w-full" />
    </div>
  );
}

/**
 * Full-page / route loading: school animation first, then page skeleton (~50/50).
 * Used as Suspense fallback and by screens that `return <PageSkeleton />`.
 */
export function PageSkeleton({ label = 'Loading page', expectedMs = 2400 }) {
  const phase = useLoadingPhase(true, { expectedMs });
  if (phase === 'animation') {
    return <SchoolLoadingAnimation label={label} />;
  }
  return <PageSkeletonLayout />;
}

/**
 * Block / panel loader with the same two-phase UX (compact animation → compact skeleton).
 * Replaces the old circular Loader2 spinner for data-loading screens.
 */
export function Spinner({
  size = 18,
  label = 'Loading',
  className,
  compact = true,
  expectedMs = 2000,
}) {
  // Tiny inline indicators (e.g. nested in dense toolbars) stay compact animation-only.
  if (size <= 14) {
    return (
      <span role="status" className={cx('inline-flex items-center gap-2 text-ink-muted', className)}>
        <SchoolLoadingAnimation label="" compact className="!min-h-0 !p-0 scale-[0.45] origin-left [&_.school-loader__label]:hidden" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }

  return (
    <PageLoadingState
      loading
      label={label}
      compact={compact}
      expectedMs={expectedMs}
      className={className}
      skeleton={<CompactSkeletonLayout />}
    />
  );
}

export { SchoolLoadingAnimation, PageLoadingState, useLoadingPhase };

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', description, action, className }) {
  return (
    <div className={cx('flex flex-col items-center gap-2 px-6 py-12 text-center', className)}>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-surface-sunken text-ink-muted"><Icon size={22} aria-hidden="true" /></span>
      <div className="font-semibold text-ink-strong">{title}</div>
      {description && <p className="max-w-md text-sm text-ink-muted">{description}</p>}
      {action}
    </div>
  );
}

/** Pull a readable message from an axios error / AppError envelope / Error. */
export function messageOf(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  return error.response?.data?.message || error.message || 'Something went wrong. Please try again.';
}

export function ErrorState({ error, title = 'Could not load data', onRetry, className }) {
  return (
    <div role="alert" className={cx('flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECDCA] bg-danger-50 px-4 py-3 text-sm text-danger-700', className)}>
      <span className="flex items-center gap-2">
        <AlertTriangle size={16} aria-hidden="true" />
        <span><strong className="font-semibold">{title}.</strong> {messageOf(error)}</span>
      </span>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
