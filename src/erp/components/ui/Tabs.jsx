import { createContext, useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cx } from './cx';

/**
 * WAI-ARIA tabs (Left/Right/Home/End move between tabs).
 * tabs: [{ key, label, badge?, disabled?, content? }]
 * Controlled with `value` + `onChange`, or uncontrolled with `defaultValue`.
 * Panels render `tab.content`, or `children(activeKey)` when given.
 */
export function Tabs({ tabs = [], value, defaultValue, onChange, variant = 'underline', className, children }) {
  const listTabs = Array.isArray(tabs) ? tabs : [];
  const [own, setOwn] = useState(defaultValue ?? listTabs[0]?.key);
  const active = value ?? own;
  const base = useId();
  const list = useRef(null);

  const select = (key) => { setOwn(key); onChange?.(key); };
  const enabled = listTabs.filter((tab) => !tab.disabled);

  const onKeyDown = (event) => {
    const index = enabled.findIndex((tab) => tab.key === active);
    let next = null;
    if (event.key === 'ArrowRight') next = enabled[(index + 1) % enabled.length];
    if (event.key === 'ArrowLeft') next = enabled[(index - 1 + enabled.length) % enabled.length];
    if (event.key === 'Home') next = enabled[0];
    if (event.key === 'End') next = enabled[enabled.length - 1];
    if (!next) return;
    event.preventDefault();
    select(next.key);
    list.current?.querySelector(`[data-tab="${next.key}"]`)?.focus();
  };

  const current = listTabs.find((tab) => tab.key === active);
  const styles = variant === 'pills'
    ? { list: 'inline-flex max-w-full gap-1 rounded-full border border-line bg-white p-1', on: 'bg-primary text-white', off: 'text-ink-soft hover:text-primary', tab: 'rounded-full px-4 py-1.5' }
    : { list: 'flex gap-4 border-b border-line', on: 'border-primary text-primary', off: 'border-transparent text-ink-muted hover:text-ink-body', tab: '-mb-px border-b-2 px-1 py-2.5' };

  return (
    <div className={className}>
      <div ref={list} role="tablist" className={cx(styles.list, 'overflow-x-auto')} onKeyDown={onKeyDown}>
        {listTabs.map((tab) => {
          const on = tab.key === active;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              data-tab={tab.key}
              id={`${base}-tab-${tab.key}`}
              aria-selected={on}
              aria-controls={`${base}-panel-${tab.key}`}
              tabIndex={on ? 0 : -1}
              disabled={tab.disabled}
              className={cx('inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40', styles.tab, on ? styles.on : styles.off)}
              onClick={() => select(tab.key)}
            >
              {tab.label}
              {tab.badge != null && <span className={cx('rounded-full px-1.5 text-xs', on ? 'bg-primary-50 text-primary-700' : 'bg-surface-sunken text-ink-soft', variant === 'pills' && on && 'bg-white/20 text-white')}>{tab.badge}</span>}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${base}-panel-${active}`} aria-labelledby={`${base}-tab-${active}`} tabIndex={0} className="pt-4 focus-visible:outline-none">
        {children ? children(active) : current?.content}
      </div>
    </div>
  );
}

/**
 * Route-based pill tabs: the one sub-navigation look used across the ERP
 * (page heading, then these tabs, then the content).
 * items: [[to, label, Icon?]] or [{ to, label, icon?, hint? }].
 * The longest matching `to` is the active tab, so '/app/x' and '/app/x/new'
 * never highlight together. keepSearch carries the current ?query along.
 */
export function NavPills({ items = [], pathname: pathnameProp, label = 'Section', keepSearch = false, className }) {
  const location = useLocation();
  const pathname = pathnameProp ?? location.pathname;
  const list = items.map((item) => (Array.isArray(item) ? { to: item[0], label: item[1], icon: item[2] } : item));
  if (list.length === 0) return null;
  const matches = (to) => pathname === to || pathname?.startsWith(`${to}/`);
  const activeTo = list.filter((item) => matches(item.to)).sort((a, b) => b.to.length - a.to.length)[0]?.to;
  return (
    <nav aria-label={label} className={cx('no-print max-w-full overflow-x-auto', className ?? 'mb-5')}>
      <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white p-1 shadow-card">
        {list.map(({ to, label: text, icon: Icon, hint }) => {
          const on = to === activeTo;
          return (
            <Link
              key={to}
              to={keepSearch ? { pathname: to, search: location.search } : to}
              title={hint}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                on ? 'bg-primary text-white shadow-sm' : 'text-ink-soft hover:text-primary',
              )}
            >
              {Icon && (typeof Icon === 'function' || typeof Icon === 'object') ? <Icon size={15} aria-hidden="true" /> : null}
              {text}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/*
 * Shell <-> page wiring for the sidebar group's tabs.
 * - Page headings render <ShellTabsSlot /> so the tabs sit right under the title.
 * - A page with its own module nav calls useHideShellTabs() so only one tab row shows.
 * - Pages with neither get the tabs from the shell, above the content.
 */
const ShellTabsContext = createContext(null);
export const ShellTabsProvider = ShellTabsContext.Provider;

export function useHideShellTabs() {
  const setHidden = useContext(ShellTabsContext)?.setHidden;
  useLayoutEffect(() => {
    if (!setHidden) return undefined;
    setHidden((count) => count + 1);
    return () => setHidden((count) => count - 1);
  }, [setHidden]);
}

export function ShellTabsSlot({ className }) {
  const ctx = useContext(ShellTabsContext);
  const setSlots = ctx?.setSlots;
  const id = useId();
  useLayoutEffect(() => {
    if (!setSlots) return undefined;
    setSlots((slots) => [...slots, id]);
    return () => setSlots((slots) => slots.filter((slot) => slot !== id));
  }, [setSlots, id]);
  if (!ctx?.group || ctx.hidden > 0 || ctx.slots[0] !== id) return null;
  return <NavPills items={ctx.group.children} label={ctx.group.label} className={className} />;
}
