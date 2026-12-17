import { SchoolLoadingAnimation } from './SchoolLoadingAnimation';
import { useLoadingPhase } from './useLoadingPhase';
import { cx } from './cx';

/**
 * Orchestrates branded animation → skeleton while `loading` is true.
 * When loading ends mid-animation, finishes a brief animation then shows children
 * (skips a skeleton flash).
 */
export function PageLoadingState({
  loading,
  skeleton,
  children = null,
  label = 'Loading',
  compact = false,
  expectedMs = 2400,
  minAnimationMs,
  className,
}) {
  const phase = useLoadingPhase(Boolean(loading), {
    expectedMs,
    minAnimationMs,
  });

  if (!loading && phase === 'ready') {
    return children;
  }

  if (phase === 'animation' || (loading && phase === 'ready')) {
    return (
      <div className={cx(className)}>
        <SchoolLoadingAnimation label={label} compact={compact} />
      </div>
    );
  }

  // skeleton phase (or holding briefly after load completes)
  if (skeleton) {
    return <div className={cx(className)} aria-busy="true">{skeleton}</div>;
  }

  return (
    <div className={cx(className)}>
      <SchoolLoadingAnimation label={label} compact={compact} />
    </div>
  );
}
