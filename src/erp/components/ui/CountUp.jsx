import { useEffect, useRef, useState } from 'react';

/**
 * Dashboard count-up. Numbers (or strings that contain one number, e.g. "₹1,23,456",
 * "92%", "4.5 hrs", "12 / 30" -> the first number) roll from 0, or from the previous
 * value, to the real value. Prefix, suffix, grouping (Indian or western) and decimals
 * are kept exactly as the final value is written. Anything else renders unchanged.
 */

const NUMBER = /-?\d[\d,]*(?:\.\d+)?/;

function reducedMotion() {
  if (import.meta.env?.MODE === 'test') return true;
  try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}

/** Splits a value into { prefix, number, suffix, decimals, grouping } or null when it is not numeric. */
export function parseCountable(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const decimals = Number.isInteger(value) ? 0 : Math.min(String(value).split('.')[1]?.length || 0, 2);
    return { prefix: '', suffix: '', number: value, decimals, grouping: null, raw: true };
  }
  if (typeof value !== 'string') return null;
  // Times, dates and ranges ("09:10", "2026-10-02", "12/30") are shown as written.
  if (/\d\s?:\s?\d|\d\/\d|\d-\d/.test(value)) return null;
  const match = value.match(NUMBER);
  if (!match) return null;
  const text = match[0];
  if (/^-?0\d/.test(text)) return null;
  const number = Number(text.replace(/,/g, ''));
  if (!Number.isFinite(number)) return null;
  const decimals = text.includes('.') ? text.split('.')[1].length : 0;
  let grouping = null;
  if (text.includes(',')) {
    const intPart = text.split('.')[0].replace('-', '');
    const groups = intPart.split(',');
    grouping = groups.length > 2 && groups.slice(1, -1).every((g) => g.length === 2) ? 'en-IN' : 'en-US';
  }
  return { prefix: value.slice(0, match.index), suffix: value.slice(match.index + text.length), number, decimals, grouping, raw: false };
}

function format(n, parsed) {
  if (parsed.raw) return parsed.decimals ? n.toFixed(parsed.decimals) : String(Math.round(n));
  const fixed = parsed.grouping
    ? n.toLocaleString(parsed.grouping, { minimumFractionDigits: parsed.decimals, maximumFractionDigits: parsed.decimals })
    : n.toFixed(parsed.decimals);
  return `${parsed.prefix}${fixed}${parsed.suffix}`;
}

const ease = (t) => 1 - (1 - t) ** 3;

/** Animated number between renders; returns the current display value. */
export function useCountUp(target, { duration = 900 } = {}) {
  const [current, setCurrent] = useState(() => (reducedMotion() ? target : 0));
  const from = useRef(reducedMotion() ? target : 0);
  const shown = useRef(from.current);
  useEffect(() => {
    if (!Number.isFinite(target)) return undefined;
    if (reducedMotion() || typeof window.requestAnimationFrame !== 'function') {
      shown.current = target;
      setCurrent(target);
      return undefined;
    }
    from.current = shown.current;
    let frame;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const value = from.current + (target - from.current) * ease(t);
      shown.current = value;
      setCurrent(t >= 1 ? target : value);
      if (t < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [target, duration]);
  return current;
}

function Counting({ parsed, duration }) {
  const n = useCountUp(parsed.number, { duration });
  // Keep the final text for screen readers; the rolling digits are decorative.
  return (
    <span className="tabular-nums" aria-label={format(parsed.number, parsed)}>
      <span aria-hidden="true">{format(n, parsed)}</span>
    </span>
  );
}

/** Renders `value`, counting up when it is numeric. */
export function CountUp({ value, duration = 900 }) {
  const parsed = parseCountable(value);
  if (!parsed) return value ?? null;
  return <Counting parsed={parsed} duration={duration} />;
}
