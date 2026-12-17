import { useEffect, useMemo, useRef, useState } from 'react';

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Two-phase loading: branded animation → skeleton → ready.
 *
 * Timing aims for ~50/50 of expected wait. If data finishes during the animation
 * phase, we finish a brief animation then go ready (skip a flash of skeleton).
 * If skeleton would only flash (~50ms), we skip it and go ready.
 * Reduced-motion users get a very short animation phase then skeleton.
 */
export function useLoadingPhase(isLoading, options = {}) {
  const reduceMotion = useMemo(() => prefersReducedMotion(), []);
  const expectedMs = options.expectedMs ?? 2400;
  const minAnimationMs =
    options.minAnimationMs ?? (reduceMotion ? 120 : Math.round(expectedMs / 2));
  const minSkeletonMs = options.minSkeletonMs ?? 280;
  const skeletonFlashMs = options.skeletonFlashMs ?? 80;

  const [phase, setPhase] = useState(() => (isLoading ? 'animation' : 'ready'));
  const startedAt = useRef(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const skeletonAt = useRef(null);
  const wasLoading = useRef(isLoading);

  useEffect(() => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (isLoading && !wasLoading.current) {
      startedAt.current = now;
      skeletonAt.current = null;
      setPhase('animation');
    }
    wasLoading.current = isLoading;
  }, [isLoading]);

  useEffect(() => {
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let timer;

    if (isLoading && phase === 'animation') {
      const remain = Math.max(0, minAnimationMs - (now() - startedAt.current));
      timer = setTimeout(() => {
        skeletonAt.current = now();
        setPhase('skeleton');
      }, remain);
    } else if (!isLoading && phase === 'animation') {
      const remain = Math.max(0, minAnimationMs - (now() - startedAt.current));
      timer = setTimeout(() => setPhase('ready'), remain);
    } else if (!isLoading && phase === 'skeleton') {
      const skElapsed = skeletonAt.current != null ? now() - skeletonAt.current : 0;
      if (skElapsed < skeletonFlashMs) {
        setPhase('ready');
      } else {
        const remain = Math.max(0, minSkeletonMs - skElapsed);
        timer = setTimeout(() => setPhase('ready'), remain);
      }
    } else if (isLoading && phase === 'ready') {
      startedAt.current = now();
      skeletonAt.current = null;
      setPhase('animation');
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isLoading, phase, minAnimationMs, minSkeletonMs, skeletonFlashMs]);

  return phase;
}
