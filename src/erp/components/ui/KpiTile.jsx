import { cx } from './cx';
import { Skeleton } from './Feedback';
import { CountUp } from './CountUp';

/**
 * One KPI tile for every module. `tone` is a Tailwind text-colour class (e.g. "text-[#067647]");
 * it colours the value, the icon chip and the left accent so a tile reads at a glance
 * (green = good, red = needs action, ...). Legacy modules pass their existing tone classes, so
 * they inherit this look without changing any page code.
 */
export function KpiTile({ label, value, hint, icon: Icon, tone = 'text-primary', loading, className }) {
  return (
    <div
      className={cx(
        'kpi-tile group relative min-w-0 overflow-hidden rounded-2xl border border-line bg-white p-4 shadow-card transition duration-200',
        'hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        tone,
        className,
      )}
    >
      <span className="absolute inset-y-0 left-0 w-1 bg-current opacity-70" aria-hidden="true" />
      {/* Label row and value are separate so the value gets the full tile width; the value never
          breaks mid-number (it shrinks via the .kpi-tile container query in index.css and ellipsizes
          as a last resort, with the full figure in the title). */}
      <div className="flex items-start justify-between gap-2 pl-1.5">
        <div className="min-w-0 flex-1 break-words text-xs font-medium uppercase leading-snug tracking-wide text-ink-muted">{label}</div>
        {Icon && (
          <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl">
            <span className="absolute inset-0 rounded-xl bg-current opacity-10" aria-hidden="true" />
            <Icon size={18} className="relative" aria-hidden="true" />
          </span>
        )}
      </div>
      {loading
        ? <Skeleton className="ml-1.5 mt-1 h-8 w-20" />
        : <div className="kpi-value mt-1 truncate pl-1.5 text-2xl font-bold leading-tight tabular-nums" title={typeof value === 'string' || typeof value === 'number' ? String(value) : undefined}><CountUp value={value} /></div>}
      {hint && <div className="mt-1 pl-1.5 text-xs text-ink-muted">{hint}</div>}
    </div>
  );
}
