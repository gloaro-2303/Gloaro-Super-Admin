import { Link } from 'react-router-dom';
import { ChevronRight, RotateCcw } from 'lucide-react';
import { cx } from './cx';
import { Button } from './Button';
import { ShellTabsSlot } from './Tabs';

/**
 * breadcrumbs: [{ label, to? }] (the last item is the current page).
 * Also accepts the shell.jsx tuple form [['Label', '/to'], ...].
 */
export function Breadcrumbs({ items = [], className }) {
  const list = items.map((item) => (Array.isArray(item) ? { label: item[0], to: item[1] } : item));
  if (list.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-muted">
        {list.map((item, index) => {
          const last = index === list.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1">
              {last || !item.to
                ? <span aria-current={last ? 'page' : undefined} className={last ? 'font-medium text-ink-body' : undefined}>{item.label}</span>
                : <Link to={item.to} className="hover:text-primary">{item.label}</Link>}
              {!last && <ChevronRight size={14} aria-hidden="true" className="text-ink-faint" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageHeader({ title, subtitle, breadcrumbs, actions, className }) {
  return (
    <header className={cx('mb-5 min-w-0 space-y-2', className)}>
      <Breadcrumbs items={breadcrumbs} />
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-ink sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <ShellTabsSlot className="pt-3" />
    </header>
  );
}

/**
 * Horizontal filter strip. Put plain controls inside (FilterSelect /
 * FilterInput below, or any inputs); pair with useFilters() for state.
 */
export function FilterBar({ children, onReset, resetDisabled, actions, className }) {
  return (
    <div role="search" className={cx('mb-4 flex min-w-0 flex-wrap items-end gap-3 rounded-card border border-line bg-white p-3 shadow-card sm:p-4', className)}>
      {children}
      <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        {actions}
        {onReset && <Button variant="ghost" size="sm" icon={RotateCcw} onClick={onReset} disabled={resetDisabled}>Reset</Button>}
      </div>
    </div>
  );
}

const filterControl = 'h-10 w-full rounded-btn border border-line bg-white px-3 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary-100 sm:h-9';

export function FilterSelect({ label, value, onChange, options = [], placeholder = 'All', className }) {
  return (
    <label className={cx('flex w-full min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted sm:w-auto sm:min-w-[10rem]', className)}>
      {label}
      <select className={filterControl} value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => {
          const o = typeof option === 'object' ? option : { value: option, label: option };
          return <option key={o.value} value={o.value}>{o.label}</option>;
        })}
      </select>
    </label>
  );
}

export function FilterInput({ label, value, onChange, type = 'text', placeholder, className }) {
  return (
    <label className={cx('flex w-full min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted sm:w-auto sm:min-w-[10rem]', className)}>
      {label}
      <input type={type} className={filterControl} value={value ?? ''} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
