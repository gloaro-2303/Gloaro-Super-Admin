import { cx } from './cx';
import { Skeleton } from './Feedback';
import { CountUp } from './CountUp';

export function Card({ title, subtitle, actions, footer, padded = true, className, bodyClassName, children, as: Tag = 'section' }) {
  return (
    <Tag className={cx('min-w-0 max-w-full rounded-card border border-line bg-white shadow-card', className)}>
      {(title || actions) && (
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-line-soft px-4 py-4 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-ink-strong">{title}</h2>}
            {subtitle && <p className="mt-0.5 break-words text-xs text-ink-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cx('min-w-0', padded && 'p-4 sm:p-5', bodyClassName)}>{children}</div>
      {footer && <div className="min-w-0 border-t border-line-soft px-4 py-3 sm:px-5">{footer}</div>}
    </Tag>
  );
}

const TREND = { up: 'text-success-700', down: 'text-danger-700', flat: 'text-ink-muted' };

export function StatCard({ label, value, icon: Icon, hint, trend, trendLabel, tone = 'text-ink-strong', iconTint = 'bg-primary-50 text-primary', loading, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cx('w-full rounded-card border border-line bg-white p-5 text-left shadow-card', onClick && 'transition hover:border-primary-200 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</div>
          {loading ? <Skeleton className="mt-2 h-8 w-20" /> : <div className={cx('mt-1 text-2xl font-bold', tone)}><CountUp value={value} /></div>}
        </div>
        {Icon && <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', iconTint)}><Icon size={18} aria-hidden="true" /></span>}
      </div>
      {(hint || trendLabel) && (
        <div className="mt-2 flex items-center gap-2 text-xs text-ink-muted">
          {trendLabel && <span className={cx('font-semibold', TREND[trend] || TREND.flat)}>{trendLabel}</span>}
          {hint && <span className="min-w-0 break-words">{hint}</span>}
        </div>
      )}
    </Tag>
  );
}
