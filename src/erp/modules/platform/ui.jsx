import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cx } from '../../components/ui';

/*
 * Super Admin console look. Every platform screen opens with a <ConsoleHeader>: a dark gradient
 * banner with the module's icon, title, breadcrumb, actions and live KPI chips. Each module has
 * its own colour theme so a screen is recognisable at a glance while the structure stays the same.
 * (Class names are written out in full so Tailwind can see them.)
 */
export const THEMES = {
  indigo: { grad: 'from-[#10163a] via-[#232a6b] to-[#4454c3]', glow: 'bg-secondary/20', accent: 'text-indigo-200' },
  teal: { grad: 'from-[#042f2e] via-[#115e59] to-[#0d9488]', glow: 'bg-emerald-300/20', accent: 'text-teal-200' },
  amber: { grad: 'from-[#451a03] via-[#92400e] to-[#d97706]', glow: 'bg-yellow-200/20', accent: 'text-amber-200' },
  violet: { grad: 'from-[#2e1065] via-[#5b21b6] to-[#8b5cf6]', glow: 'bg-fuchsia-300/20', accent: 'text-violet-200' },
  emerald: { grad: 'from-[#052e16] via-[#166534] to-[#16a34a]', glow: 'bg-lime-200/20', accent: 'text-emerald-200' },
  sky: { grad: 'from-[#082f49] via-[#075985] to-[#0ea5e9]', glow: 'bg-cyan-200/20', accent: 'text-sky-200' },
  slate: { grad: 'from-[#0f172a] via-[#1e293b] to-[#475569]', glow: 'bg-slate-300/20', accent: 'text-slate-200' },
  rose: { grad: 'from-[#4c0519] via-[#9f1239] to-[#e11d48]', glow: 'bg-orange-200/20', accent: 'text-rose-200' },
  pink: { grad: 'from-[#500724] via-[#9d174d] to-[#ec4899]', glow: 'bg-violet-300/20', accent: 'text-pink-200' },
  cyan: { grad: 'from-[#083344] via-[#155e75] to-[#06b6d4]', glow: 'bg-blue-200/20', accent: 'text-cyan-200' },
  blue: { grad: 'from-[#172554] via-primary-800 to-[#3b82f6]', glow: 'bg-indigo-200/20', accent: 'text-blue-200' },
};

/** Button styles that read well on the gradient banner. */
export const consoleBtn = {
  solid: 'inline-flex items-center gap-2 rounded-btn bg-white px-4 py-2 text-sm font-semibold text-ink-strong shadow-sm transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60',
  ghost: 'inline-flex items-center gap-2 rounded-btn border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60',
};

export function ConsoleHeader({
  icon: Icon, title, subtitle, crumbs = [], actions, stats = [], theme = 'indigo', loading,
}) {
  const t = THEMES[theme] || THEMES.indigo;
  return (
    <header className={cx('relative mb-5 overflow-hidden rounded-card bg-gradient-to-br p-5 text-white shadow-card sm:p-6', t.grad)}>
      <div className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
      <div className={cx('pointer-events-none absolute -bottom-20 right-28 h-48 w-48 rounded-full blur-3xl', t.glow)} aria-hidden="true" />
      <div className="relative">
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-white/70">
            {crumbs.map((crumb, index) => (
              <span key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1">
                {index > 0 && <ChevronRight size={12} aria-hidden="true" />}
                {crumb.to
                  ? <Link to={crumb.to} className="hover:text-white hover:underline">{crumb.label}</Link>
                  : <span className="font-medium text-white/90" aria-current="page">{crumb.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {Icon && (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/15 backdrop-blur-sm">
                <Icon size={22} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="text-2xl font-bold leading-tight sm:text-[1.7rem]">{title}</h1>
              {subtitle && <p className={cx('mt-1 max-w-2xl text-sm', t.accent)}>{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {stats.length > 0 && (
          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {stats.map((stat) => (
              <div key={stat.label} className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-white/70">{stat.label}</dt>
                <dd className="mt-0.5 text-xl font-bold">
                  {loading ? <span className="inline-block h-6 w-14 animate-pulse rounded bg-white/20" /> : stat.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </header>
  );
}

/** School avatar + name + code, used in every school-related table. */
export function SchoolCell({ name, code }) {
  const initials = String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-xs font-bold text-primary">{initials}</span>
      <div className="min-w-0">
        <p className="truncate font-medium text-ink-strong" title={name}>{name}</p>
        {code && <p className="truncate text-xs text-ink-muted">{code}</p>}
      </div>
    </div>
  );
}

/** Section card with an icon chip, for forms and settings. */
export function Section({ icon: Icon, title, hint, children, className }) {
  return (
    <section className={cx('rounded-card border border-line bg-white p-5 shadow-card', className)}>
      <div className="mb-4 flex items-start gap-3">
        {Icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary"><Icon size={17} aria-hidden="true" /></span>}
        <div>
          <h2 className="text-sm font-semibold text-ink-strong">{title}</h2>
          {hint && <p className="text-xs text-ink-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export const sumBy = (rows, pick) => rows.reduce((total, row) => total + Number(pick(row) || 0), 0);
export const countWhere = (rows, test) => rows.filter(test).length;
