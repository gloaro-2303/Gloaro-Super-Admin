import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BadgeCheck,
  Bell,
  BellOff,
  Blocks,
  UserRound,
  BookMarked,
  CalendarDays,
  Building2,
  Bus,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  ListTree,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Palette,
  Pin,
  PinOff,
  PlusCircle,
  Receipt,
  ScrollText,
  Search,
  Settings,
  Settings2,
  Shield,
  Sun,
  UserCog,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import { api } from './api';
import { useAuth } from './auth';
import { StaffAvatar } from './components/StaffAvatar';
import { buildMenu } from './modules/registry';
import { filterMenuByPlan, usePlanModules } from './lib/planModules';
import { useSchoolTheme } from './lib/schoolTheme';
import { useSchoolBranding } from './lib/schoolBranding';
import { hasPermission } from './store/slices/auth';
// ---- B4 BEGIN ----
import { TenantBanner } from './components/TenantBanner';
import { LimitBanner } from './components/LimitBanner';
import { ForcePasswordChange } from './components/ForcePasswordChange';
import { on as onTenantSignal } from './lib/tenantSignals';
// ---- B4 END ----
import { unreadSet } from './store/slices/notifications';
import {
  mobileNavSet, selectMobileNavOpen, selectSidebarCollapsed, selectTheme, sidebarCollapsedSet, sidebarToggled, themeToggled,
} from './store/slices/ui';
import { NavPills, ShellTabsProvider, ShellTabsSlot } from './components/ui/Tabs';
import { GlobalSearchDialog, GlobalSearchTrigger, useGlobalSearchShortcut } from './globalSearch/GlobalSearch';
import { CountUp } from './components/ui/CountUp';
// ---- C1 BEGIN: support desk, knowledge base, leads, support-session banner ----
import { BookOpenText, Headset, Target, UserCheck } from 'lucide-react';
import { BellRing, CalendarClock } from 'lucide-react'; // D2
import { PlugZap } from 'lucide-react'; // D1
import { SupportSessionBanner } from './modules/support-desk/SupportSessionBanner';
// ---- C1 END ----
// ---- C3 BEGIN: operations, providers, platform settings, maintenance banner ----
import { SlidersHorizontal, Wrench } from 'lucide-react';
import { MaintenanceBanner } from './components/MaintenanceBanner';
// ---- C3 END ----
// ---- C4 BEGIN: live sync + Super Admin console helpers ----
import { useLiveSync } from './lib/liveSync';
import { usePlatformAccess } from './modules/platform/lib';
import { CommandPalette } from './modules/platform/console/CommandPalette';
import { NotificationCenter } from './modules/platform/console/NotificationCenter';
import { ShortcutHelp, useConsoleShortcuts } from './modules/platform/console/shortcuts';
// ---- C4 END ----
// ---- E3 BEGIN: integrations marketplace ----
import { Store } from 'lucide-react';
// ---- E3 END ----
// ---- F2 BEGIN: cross-school data hub ----
import { Network } from 'lucide-react';
// ---- F2 END ----
// ---- C2 BEGIN: billing ops, revenue analytics, platform finance, school billing ----
import { Calculator, Landmark, PieChart as PieChartIcon, Scale, TrendingUp, Wallet } from 'lucide-react';
// ---- C2 END ----

const NAV = {
  'super-admin': [
    ['/app', 'Dashboard', LayoutDashboard],
    ['/app/schools', 'All Schools', Building2],
    ['/app/organizations', 'Organizations', Building2],
    ['/app/organization-school-requests', 'School Requests', BadgeCheck],
    ['/app/data-hub', 'Schools Overview', Network], // F2
    ['/app/create-school', 'Add School', PlusCircle],
    ['/app/subscriptions', 'Subscriptions', WalletCards],
    ['/app/approvals', 'Approvals', BadgeCheck],
    ['/app/plans', 'Plan Management', LayoutTemplate],
    ['/app/platform-modules', 'Module Management', Blocks],
    ['/app/payments', 'Payments', CreditCard],
    ['/app/invoices', 'Invoices', Receipt],
    // ---- C2 BEGIN ----
    ['/app/billing-ops', 'Billing Operations', Calculator],
    ['/app/revenue-analytics', 'Revenue Analytics', TrendingUp],
    ['/app/finance-pnl', 'Profit & Loss', Landmark],
    ['/app/finance-expenses', 'Expenses', Wallet],
    ['/app/finance-budgets', 'Budgets', Scale],
    ['/app/finance-profitability', 'Profitability', PieChartIcon],
    // ---- C2 END ----
    ['/app/platform-configuration', 'Platform Configuration', Settings2],
    ['/app/appearance', 'Appearance', Palette],
    ['/app/master-menus', 'Master Menus', ListTree],
    ['/app/users-roles', 'Users & Roles', Shield],
    ['/app/platform-admins', 'Platform Admins', UserCog],
    ['/app/announcements', 'Announcements', Megaphone],
    // ---- C1 BEGIN ----
    ['/app/support-desk', 'Support Desk', Headset],
    ['/app/knowledge-base', 'Knowledge Base', BookOpenText],
    ['/app/leads', 'Leads & Demos', Target],
    ['/app/support-sessions', 'Support Sessions', UserCheck],
    // ---- C1 END ----
    // ---- D2 BEGIN ----
    ['/app/support-alerts', 'Support Alerts', BellRing],
    ['/app/support-settings', 'Business Hours & SLA', CalendarClock],
    // ---- D2 END ----
    // ---- C3 BEGIN ----
    ['/app/operations', 'Operations', Wrench],
    ['/app/platform-settings', 'Platform Settings', SlidersHorizontal],
    // ---- C3 END ----
    // ---- D1 BEGIN ----
    ['/app/integrations', 'Settings & Integrations', PlugZap],
    // ---- D1 END ----
    // ---- E3 BEGIN ----
    ['/app/marketplace', 'Integrations Marketplace', Store],
    // ---- E3 END ----
    ['/app/system-health', 'System Health', Activity],
    ['/app/settings', 'Settings', Settings],
    ['/app/notifications', 'Notifications', Bell],
    ['/app/audit-logs', 'Audit Logs', ScrollText],
  ],
  admin: [
    ['/app', 'Dashboard', LayoutDashboard],
    // §D keep: students-admission owns Student Management / gate-pass
    // (menu from modules/students-admission). Legacy /app/students|/app/admissions|/app/gate-pass
    // routes stay in App.jsx for deep links only.
    ['/app/attendance', 'Attendance', ClipboardCheck],
    ['/app/timetable', 'Timetable', CalendarDays],
    ['/app/exams', 'Exams', FileText],
    ['/app/homework', 'Homework', BookMarked],
    ['/app/fees', 'Fees', IndianRupee],
    ['/app/transport', 'Transport', Bus],
    // ---- C2 BEGIN ----
    ['/app/billing', 'Billing & Payments', Receipt],
    // ---- C2 END ----
    // ---- E3 BEGIN ----
    ['/app/school-integrations', 'Integrations', PlugZap],
    // ---- E3 END ----
  ],
  teacher: [
    ['/app', 'Dashboard', LayoutDashboard],
    // §D: prefer students-admission list (module menu also contributes for staff)
    ['/app/student-admission/students', 'Students', Users],
    ['/app/attendance', 'Attendance', ClipboardCheck],
    ['/app/timetable', 'My Timetable', CalendarDays],
    ['/app/exams', 'Exams', FileText],
    ['/app/homework', 'Homework', BookMarked],
    ['/app/transport', 'Transport', Bus],
  ],
  'school-super-admin': [
    ['/app/organization', 'Organization', LayoutDashboard],
    ['/app/organization/schools', 'Schools', Building2],
    ['/app/organization/school-requests', 'School requests', PlusCircle],
    ['/app/organization/audit', 'Organization audit', ScrollText],
  ],
  parent: [
    ['/app', 'Dashboard', LayoutDashboard],
    // §D: students-admission "My Children" is the parent surface
    ['/app/student-admission/my-children', 'My Child', Users],
    ['/app/attendance', 'Attendance', ClipboardCheck],
    ['/app/timetable', 'Timetable', CalendarDays],
    ['/app/exams', 'Exams', FileText],
    ['/app/homework', 'Homework', BookMarked],
    ['/app/fees', 'Fees', IndianRupee],
    ['/app/transport', 'Transport', Bus],
  ],
};

// ---- FINAL BEGIN: Super Admin menu gating by platform permission (any of) ----
// Paths not listed stay visible. Mirrors the GET guards of the matching backend routes.
const PLATFORM_MENU_PERMS = {
  '/app/billing-ops': ['billing.view', 'billing.manage'],
  '/app/revenue-analytics': ['billing.view', 'reports'],
  '/app/finance-pnl': ['billing.expenses.view', 'billing.expenses'],
  '/app/finance-expenses': ['billing.expenses.view', 'billing.expenses'],
  '/app/finance-budgets': ['billing.expenses.view', 'billing.expenses'],
  '/app/finance-profitability': ['billing.expenses.view', 'billing.expenses'],
  '/app/support-desk': ['support.view', 'support.manage'],
  '/app/knowledge-base': ['support.view', 'kb.manage'],
  '/app/leads': ['leads.view', 'leads.manage'],
  '/app/support-sessions': ['support.view', 'support.impersonate'],
  '/app/support-alerts': ['support.view', 'support.manage'], // D2
  '/app/support-settings': ['support.view', 'support.manage'], // D2
  '/app/operations': ['ops.view', 'ops.manage', 'system', 'audit'],
  '/app/providers': ['providers.manage', 'system', 'config'],
  '/app/platform-settings': ['settings.manage', 'config', 'system'],
  '/app/integrations': ['settings.manage', 'providers.manage', 'config', 'system'], // D1
  '/app/marketplace': ['integrations.view', 'integrations.manage'], // E3
  '/app/data-hub': ['groups.view', 'data.view'], // F2
  '/app/organizations': ['schools.view'],
  '/app/organization-school-requests': ['schools.view'],
};
// ---- FINAL END ----

const FOOTER = [
  ['/app/help', 'Help & Support', LifeBuoy],
];

// C4: stable no-op so the school-search shortcut hook can be disabled for Super Admin.
function noop() {}

function initials(user) {
  return `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase();
}

const ITEM_BASE = 'relative flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm whitespace-nowrap transition-all duration-200';
const ITEM_IDLE = 'text-white/70 hover:bg-white/10 hover:text-white';
const ITEM_ACTIVE = 'bg-primary font-medium text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.9)]';

/** True when another menu link lives under `to` (then `to` must match exactly, or both would highlight). */
export function hasSubLink(items, to) {
  const all = items.flatMap((entry) => (Array.isArray(entry) ? [entry[0]] : entry.children.map(([childTo]) => childTo)));
  return all.some((other) => other !== to && other.startsWith(`${to}/`));
}

const linkClass = (isActive) => `${ITEM_BASE} ${isActive ? ITEM_ACTIVE : ITEM_IDLE}`;

const itemKey = (item) => (Array.isArray(item) ? item[0] : `group:${item.label}`);
const itemLabel = (item) => (Array.isArray(item) ? item[1] : item.label);
const byLabel = (a, b) => itemLabel(a).localeCompare(itemLabel(b), undefined, { sensitivity: 'base' });

/** Alphabetical menu (Dashboard stays first); group children are sorted too, unless the group sets keepOrder. */
export function sortMenu(items) {
  const sorted = items.map((item) => (Array.isArray(item)
    ? item
    : { ...item, children: item.keepOrder ? [...item.children] : [...item.children].sort(byLabel) }));
  const home = sorted.filter((item) => itemKey(item) === '/app');
  return [...home, ...sorted.filter((item) => itemKey(item) !== '/app').sort(byLabel)];
}

const HOME_KEY = '/app';

/**
 * Split a sorted menu into Dashboard (always on top, never pinnable), pinned
 * items (in pin order, shown right under Dashboard) and the rest.
 */
export function splitPinned(items, pinnedKeys) {
  const home = items.filter((item) => itemKey(item) === HOME_KEY);
  const others = items.filter((item) => itemKey(item) !== HOME_KEY);
  const byKey = new Map(others.map((item) => [itemKey(item), item]));
  const pinned = pinnedKeys.map((key) => byKey.get(key)).filter(Boolean);
  const pinnedSet = new Set(pinned.map(itemKey));
  return { home, pinned, rest: others.filter((item) => !pinnedSet.has(itemKey(item))) };
}

function usePinnedMenu(userId) {
  const storageKey = `edusphere.pinnedMenu.${userId || 'anon'}`;
  const [pins, setPins] = useState([]);
  useEffect(() => {
    try { setPins(JSON.parse(localStorage.getItem(storageKey)) || []); } catch { setPins([]); }
  }, [storageKey]);
  const toggle = (key) => setPins((current) => {
    const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });
  return [pins, toggle];
}

function PinButton({ pinned, label, onToggle }) {
  const Icon = pinned ? PinOff : Pin;
  return (
    <button
      type="button"
      aria-label={pinned ? `Unpin ${label}` : `Pin ${label}`}
      title={pinned ? 'Unpin' : 'Pin to top'}
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); onToggle(); }}
      className={`absolute right-1.5 top-2 z-10 grid h-6 w-6 place-items-center rounded-md text-white/60 transition-opacity hover:bg-white/15 hover:text-white focus:opacity-100 ${pinned ? 'opacity-100' : 'opacity-0 group-hover/pin:opacity-100'}`}
    >
      <Icon size={14} />
    </button>
  );
}

function NavLabel({ icon: Icon, iconClass = '', collapsed = false, children }) {
  return (
    <>
      <Icon size={18} className={`shrink-0 ${iconClass}`} />
      <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{children}</span>
    </>
  );
}

const pathMatches = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

/** The sidebar group that owns the current route (its sub-pages show as tabs on the page). */
export function activeGroupFor(items, pathname) {
  let best = null;
  let bestLength = -1;
  items.forEach((item) => {
    if (Array.isArray(item)) return;
    item.children.forEach(([to]) => {
      if (pathMatches(pathname, to) && to.length > bestLength) { best = item; bestLength = to.length; }
    });
  });
  // A top-level link that matches more precisely wins over a group.
  const topLevel = items.some((item) => Array.isArray(item) && item[0] !== HOME_KEY && pathMatches(pathname, item[0]) && item[0].length > bestLength);
  return topLevel ? null : best;
}

/** A group is a single sidebar link (to its first page); its sub-pages are tabs on the page, not a dropdown. */
function NavGroup({ item, collapsed, onNavigate }) {
  const location = useLocation();
  const active = activeGroupFor([item], location.pathname) === item;
  const first = item.children[0]?.[0] || '/app';
  return (
    <Link
      to={first}
      title={collapsed ? item.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={`${linkClass(active)} ${collapsed ? 'justify-center px-0' : 'pr-9'}`}
      onClick={onNavigate}
    >
      <NavLabel icon={item.icon} collapsed={collapsed}>{item.label}</NavLabel>
    </Link>
  );
}

function SidebarNav({ items, pins, onTogglePin, onNavigate, collapsed = false }) {
  const { home, pinned, rest } = splitPinned(items, pins);
  const pinnedSet = new Set(pinned.map(itemKey));
  const renderItem = (item) => {
    const key = itemKey(item);
    const label = itemLabel(item);
    let body;
    if (!Array.isArray(item)) {
      body = <NavGroup item={item} collapsed={collapsed} onNavigate={onNavigate} />;
    } else {
      const [to, , Icon] = item;
      body = (
        <NavLink to={to} end={to === '/app' || hasSubLink(items, to)} title={collapsed ? label : undefined} className={({ isActive }) => `${linkClass(isActive)} ${collapsed ? 'justify-center px-0' : 'pr-9'}`} onClick={onNavigate}>
          <NavLabel icon={Icon} collapsed={collapsed}>{label}</NavLabel>
        </NavLink>
      );
    }
    return (
      <div key={key} className="group/pin relative">
        {body}
        {key !== HOME_KEY && !collapsed && <PinButton pinned={pinnedSet.has(key)} label={label} onToggle={() => onTogglePin(key)} />}
      </div>
    );
  };
  const pad = collapsed ? 'px-3' : 'pl-4 pr-5';
  return (
    <>
      <nav className={`sidebar-scroll flex-1 space-y-1 overflow-y-auto py-2 ${pad}`}>
        {home.map(renderItem)}
        {pinned.length > 0 && (
          <>
            {collapsed
              ? <div className="mx-2 my-2 border-t border-white/10" />
              : (
                <div className="flex items-center gap-1.5 px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  <Pin size={11} /> Pinned
                </div>
              )}
            {pinned.map(renderItem)}
            <div className={`${collapsed ? 'mx-2' : 'mx-3'} my-2 border-t border-white/10`} />
          </>
        )}
        {rest.map(renderItem)}
      </nav>
      <div className={`space-y-1 border-t border-white/10 pb-4 pt-3 ${pad}`}>
        {FOOTER.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} title={collapsed ? label : undefined} className={({ isActive }) => `${linkClass(isActive)} ${collapsed ? 'justify-center px-0' : ''}`} onClick={onNavigate}>
            <NavLabel icon={Icon} collapsed={collapsed}>{label}</NavLabel>
          </NavLink>
        ))}
      </div>
    </>
  );
}


export function Breadcrumb({ items }) {
  return (
    <nav className="mb-5 inline-flex flex-wrap items-center gap-1 rounded-full border border-[#E4E7EC] bg-white p-1 text-sm">
      {items.map(([label, to], index) => {
        const last = index === items.length - 1;
        return (
          <span key={label} className="flex items-center gap-1">
            {last
              ? <span className="rounded-full bg-primary px-3 py-1 font-medium text-white">{label}</span>
              : <Link to={to} className="px-3 py-1 text-[#475467] hover:text-primary">{label}</Link>}
            {!last && <ChevronRight size={14} className="text-[#98A2B3]" />}
          </span>
        );
      })}
    </nav>
  );
}

function BrandMark({ brand, onClose, collapsed = false }) {
  return (
    <div className={`flex items-center gap-3 py-5 ${collapsed ? 'justify-center px-3' : 'px-5'}`}>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-sm">
        <img src={brand.logoSrc} alt={brand.name} className={`h-full w-full rounded-lg ${brand.isDefault ? 'object-cover' : 'object-contain'}`} />
      </div>
      <div className={collapsed ? 'sr-only' : 'min-w-0 flex-1'}>
        <div className="truncate font-bold leading-tight" title={brand.name}>{brand.name}</div>
        <div className="text-xs text-white/55">School Management</div>
      </div>
      {onClose && (
        <button type="button" aria-label="Close menu" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white lg:hidden" onClick={onClose}>
          <X size={20} />
        </button>
      )}
    </div>
  );
}

function ModuleLocked({ module, plan }) {
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-card border border-line bg-white p-8 text-center shadow-card">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-surface-sunken text-ink-muted">
        <Shield size={22} aria-hidden="true" />
      </div>
      <h1 className="text-lg font-bold text-ink-strong">{module.name} is {module.source === 'override-off' || module.reason === 'disabled_by_admin' ? 'disabled for your school' : 'not available'}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {module.source === 'override-off' || module.reason === 'disabled_by_admin'
          ? 'Your platform administrator has switched this module off for your school.'
          : <>Your school is on the <strong>{plan?.name || 'current'}</strong> plan, which does not include this module.</>}
        {' '}Ask your platform administrator to upgrade the plan or enable it for your school.
      </p>
      <Link to="/app" className="mt-5 inline-flex rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white">Back to dashboard</Link>
    </div>
  );
}

export function Shell() {
  const { user, logout } = useAuth();
  // Staff (teacher) sign-ins show their employee photo in the top bar; others keep initials.
  const isStaffUser = user?.role === 'teacher';
  const myProfile = useQuery({
    queryKey: ['hr', 'me'],
    queryFn: () => api.get('/hr/me').then((res) => res.data?.data),
    enabled: isStaffUser,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const myPhoto = isStaffUser && myProfile.data?.hasPhoto ? myProfile.data : null;
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = () => setSearchOpen(true);
  // ---- C4 BEGIN: Super Admin gets the platform command palette + shortcuts instead of school search ----
  const isPlatform = user?.role === 'super-admin';
  useGlobalSearchShortcut(isPlatform ? noop : openSearch);
  const consoleKeys = useConsoleShortcuts({ enabled: isPlatform, onPalette: openSearch });
  const live = useLiveSync(user?.mustChangePassword ? null : user); // D4: /live/ticket answers 403 until the forced password change is done
  // ---- C4 END ----
  const dispatch = useDispatch();
  const dark = useSelector(selectTheme) === 'dark';
  const mobileNavOpen = useSelector(selectMobileNavOpen);
  const collapsed = useSelector(selectSidebarCollapsed);
  const [shellTabsHidden, setShellTabsHidden] = useState(0);
  const [shellTabSlots, setShellTabSlots] = useState([]);
  const authState = useSelector((state) => state.auth);
  const planModules = usePlanModules(user);
  // ---- B4 BEGIN ---- tenant signals from the API layer (§9.8)
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();
  const [deniedModule, setDeniedModule] = useState(null);
  useEffect(() => onTenantSignal('module-disabled', (detail) => {
    queryClient.invalidateQueries({ queryKey: ['school-modules'] });
    const known = planModules.data?.modules?.find((m) => m.key === detail.module);
    setDeniedModule({ key: detail.module, name: known?.name || detail.module || 'This module', reason: detail.reason, source: known?.source });
  }), [queryClient, planModules.data]);
  useEffect(() => onTenantSignal('password-change-required', () => {
    if (user && !user.mustChangePassword) updateUser({ ...user, mustChangePassword: true });
  }), [user, updateUser]);
  useEffect(() => { setDeniedModule(null); }, [location.pathname]);
  const mustChangePassword = Boolean(user?.mustChangePassword);
  // ---- B4 END ----
  // School colour theme (Master Settings > Appearance): admin, staff and parent only.
  useSchoolTheme(user);
  // School name + logo (Master Settings > School Profile); super-admin keeps the platform brand.
  const schoolBrand = useSchoolBranding(user?.school?.code || '', { enabled: Boolean(user?.school?.code) });
  const organizationMe = useQuery({
    queryKey: ['organization', 'me'],
    queryFn: async () => (await api.get('/organization/me')).data.data,
    enabled: user?.role === 'school-super-admin' && !user?.mustChangePassword,
    staleTime: 60_000,
    retry: false,
  });
  const brand = user?.role === 'school-super-admin'
    ? {
      ...schoolBrand,
      name: organizationMe.data?.organization?.name || user?.organization?.name || 'Organization',
      isDefault: false,
    }
    : schoolBrand;
  // Super Admin stays on the platform console only — school modules must not merge in.
  // School users only see modules their plan (or a Super Admin override) includes.
  const [pins, togglePin] = usePinnedMenu(user?.id);
  // ---- FINAL BEGIN ----
  const platformAccess = usePlatformAccess({ enabled: isPlatform });
  const platformNav = useMemo(() => (isPlatform
    ? (NAV['super-admin'] || []).filter(([path]) => !PLATFORM_MENU_PERMS[path] || platformAccess.canAny(...PLATFORM_MENU_PERMS[path]))
    : null), [isPlatform, platformAccess.data]); // eslint-disable-line react-hooks/exhaustive-deps
  // ---- FINAL END ----
  const items = useMemo(
    () => sortMenu(filterMenuByPlan(buildMenu(
      platformNav || NAV[user?.role] || [],
      user?.role,
      user?.role === 'super-admin' ? [] : undefined,
      (perm) => hasPermission({ auth: authState }, perm),
    ), planModules.isPathEnabled)),
    [user?.role, authState, planModules, platformNav],
  );
  const activeGroup = activeGroupFor(items, location.pathname);
  const tabGroup = activeGroup && activeGroup.children.length > 1 ? activeGroup : null;
  const shellTabs = useMemo(() => ({
    group: tabGroup, hidden: shellTabsHidden, slots: shellTabSlots, setHidden: setShellTabsHidden, setSlots: setShellTabSlots,
  }), [tabGroup, shellTabsHidden, shellTabSlots]);
  const lockedModule = planModules.isPathEnabled(location.pathname) ? null : planModules.moduleFor(location.pathname);
  const unreadQuery = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: async () => (await api.get('/notifications/unread-count')).data.data,
    // Poll so a new notification lights the bell dot without a page reload.
    refetchInterval: 60_000,
    enabled: !mustChangePassword, // D4: the API answers 403 PASSWORD_CHANGE_REQUIRED until the password is changed
  });
  const unread = Number(unreadQuery.data?.unread) || 0;
  const muted = Boolean(user?.notificationsMuted);
  useEffect(() => { dispatch(unreadSet(unread)); }, [dispatch, unread]);
  const menuRef = useRef(null);
  const closeMobileNav = () => dispatch(mobileNavSet(false));
  const profileMenu = [
    { to: '/app/profile', label: 'My Profile', hint: 'Name, phone and account', icon: UserRound, tint: 'bg-[#ECFDF3] text-[#16A34A]' },
  ];

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (event) => menuRef.current && !menuRef.current.contains(event.target) && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  // Desktop sidebar collapse (hamburger) is remembered per browser.
  useEffect(() => {
    try { dispatch(sidebarCollapsedSet(localStorage.getItem('edusphere.sidebarCollapsed') === '1')); } catch { /* storage unavailable */ }
  }, [dispatch]);
  useEffect(() => {
    try { localStorage.setItem('edusphere.sidebarCollapsed', collapsed ? '1' : '0'); } catch { /* storage unavailable */ }
  }, [collapsed]);
  const onHamburger = () => {
    const desktop = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches;
    if (desktop) dispatch(sidebarToggled());
    else dispatch(mobileNavSet(true));
  };

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('edusphere.theme', dark ? 'dark' : 'light'); } catch { /* storage unavailable */ }
    // Pages outside the shell (login) have no night-mode styles.
    return () => { document.documentElement.dataset.theme = 'light'; };
  }, [dark]);

  // Close drawer when the route changes (tap a nav link or browser back).
  useEffect(() => {
    dispatch(mobileNavSet(false));
  }, [location.pathname, dispatch]);

  // The shell owns scrolling (only <main> scrolls). Lock the document so stray absolutely
  // positioned elements (sr-only inputs, popovers) can't stretch <body> and add a second
  // page-level scrollbar with blank space under the sidebar.
  useEffect(() => {
    document.documentElement.classList.add('app-shell-lock');
    return () => document.documentElement.classList.remove('app-shell-lock');
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => { if (event.key === 'Escape') closeMobileNav(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileNavOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="app-canvas relative flex h-dvh max-h-dvh min-h-0 overflow-hidden bg-[#F7F9FC] text-[#172033]">
      {/* Desktop / large tablet: persistent sidebar */}
      <aside className={`hidden h-full min-h-0 shrink-0 flex-col bg-sidebar text-white transition-[width] duration-200 lg:flex ${collapsed ? 'w-[76px]' : 'w-72'}`}>
        <BrandMark brand={brand} collapsed={collapsed} />
        <SidebarNav items={items} pins={pins} onTogglePin={togglePin} collapsed={collapsed} />
      </aside>

      {/* Mobile / tablet drawer */}
      <div
        className={`fixed inset-0 z-40 bg-sidebar/50 transition-opacity lg:hidden ${mobileNavOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        aria-hidden={!mobileNavOpen}
        onClick={closeMobileNav}
      />
      <aside
        id="app-mobile-nav"
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(18rem,88vw)] flex-col bg-sidebar text-white shadow-xl transition-transform duration-200 ease-out lg:hidden ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-hidden={!mobileNavOpen}
      >
        <BrandMark brand={brand} onClose={closeMobileNav} />
        <SidebarNav items={items} pins={pins} onTogglePin={togglePin} onNavigate={closeMobileNav} />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex min-h-[64px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] bg-white px-3 py-2 sm:min-h-[74px] sm:gap-3 sm:px-6 sm:py-0">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label="Toggle menu"
              title="Menu"
              aria-expanded={mobileNavOpen}
              aria-controls="app-mobile-nav"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[#667085] hover:bg-[#F7F9FC]"
              onClick={onHamburger}
            >
              <Menu size={22} />
            </button>
            <div className="min-w-0 lg:hidden">
              <div className="truncate text-sm font-semibold text-[#172033]">{brand.name}</div>
              <div className="truncate text-xs text-[#667085]">School Management</div>
            </div>
          </div>
          <GlobalSearchTrigger onOpen={openSearch} className="hidden sm:flex" />
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-3">
            <button
              type="button"
              aria-label="Search"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#667085] hover:bg-[#F7F9FC] sm:hidden"
              onClick={openSearch}
            >
              <Search size={18} />
            </button>
            <button type="button" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#667085] hover:bg-[#F7F9FC]" onClick={() => dispatch(themeToggled())}>
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {/* ---- C4 BEGIN ---- */}
            <span
              className={`hidden h-2 w-2 shrink-0 rounded-full sm:inline-block ${live.state === 'live' ? 'bg-[#16A34A]' : live.state === 'off' ? 'bg-[#D0D5DD]' : 'bg-[#F79009]'}`}
              title={live.state === 'live' ? 'Live updates on' : live.state === 'off' ? 'Live updates off' : 'Reconnecting live updates…'}
              aria-label={live.state === 'live' ? 'Live updates on' : 'Live updates reconnecting'}
              role="status"
            />
            {isPlatform && <NotificationCenter />}
            {/* ---- C4 END ---- */}
            <button
              type="button"
              aria-label={muted ? 'Notifications muted' : unread > 0 ? 'Notifications, new' : 'Notifications'}
              title={muted ? 'Notifications muted' : 'Notifications'}
              className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#667085] hover:bg-[#F7F9FC]"
              onClick={() => navigate('/app/notifications')}
            >
              {muted ? <BellOff size={18} /> : <Bell size={18} />}
              {!muted && unread > 0 && <span aria-hidden className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-[#EF4444] ring-2 ring-white" />}
            </button>
            <div className="relative shrink-0" ref={menuRef}>
              <button type="button" aria-expanded={menuOpen} className="flex min-h-11 items-center gap-2 rounded-lg px-1 py-1 hover:bg-[#F7F9FC]" onClick={() => setMenuOpen((open) => !open)}>
                {myPhoto ? (
                  <StaffAvatar url="/hr/me/photo" name={`${user?.firstName || ''} ${user?.lastName || ''}`} photoVersion={myPhoto.photoVersion} size="h-9 w-9 text-xs" />
                ) : (
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-sidebar text-xs font-semibold text-white">{initials(user)}</span>
                )}
                <span className="hidden text-left sm:block">
                  <span className="block text-sm font-semibold leading-tight">{user?.firstName}</span>
                  <span className="block text-xs capitalize text-[#667085]">{user?.role?.replace('-', ' ')}</span>
                </span>
                <ChevronDown size={14} className={`text-[#98A2B3] transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
              </button>
              {menuOpen && (
                <div className="menu-pop absolute right-0 z-30 mt-2 w-[min(18rem,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white shadow-[0_18px_40px_-12px_rgba(16,42,67,0.35)]">
                  <div className="relative flex items-center gap-3 overflow-hidden bg-gradient-to-br from-sidebar to-sidebar-soft px-4 py-4 text-white">
                    <span className="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/5" />
                    {myPhoto ? (
                      <StaffAvatar url="/hr/me/photo" name={`${user?.firstName || ''} ${user?.lastName || ''}`} photoVersion={myPhoto.photoVersion} size="h-11 w-11 text-sm" className="relative ring-2 ring-white/20" />
                    ) : (
                      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold ring-2 ring-white/20">{initials(user)}</span>
                    )}
                    <div className="relative min-w-0">
                      <div className="truncate text-sm font-semibold">{user?.firstName} {user?.lastName}</div>
                      <div className="truncate text-xs text-white/65">{user?.email}</div>
                      <span className="mt-1 inline-block rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">{user?.role?.replace('-', ' ')}</span>
                    </div>
                  </div>
                  <div className="space-y-0.5 p-2">
                    {profileMenu.map((item, index) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.to}
                          type="button"
                          style={{ animationDelay: `${60 + index * 50}ms` }}
                          className="menu-item group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[#F7F9FC]"
                          onClick={() => { setMenuOpen(false); navigate(item.to); }}
                        >
                          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-transform duration-200 group-hover:scale-110 ${item.tint}`}><Icon size={17} /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-[#101828]">{item.label}</span>
                            <span className="block truncate text-xs text-[#667085]">{item.hint}</span>
                          </span>
                          <ChevronRight size={15} className="shrink-0 text-[#98A2B3] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary" />
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-[#EAECF0] p-2">
                    <button
                      type="button"
                      style={{ animationDelay: '160ms' }}
                      className="menu-item group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-semibold text-[#B42318] transition-colors hover:bg-[#FEF3F2]"
                      onClick={async () => {
                        setMenuOpen(false);
                        await logout();
                        navigate('/');
                      }}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#FEF3F2] transition-transform duration-200 group-hover:-translate-x-0.5"><LogOut size={17} /></span>
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 lg:p-6">
          <div className="mx-auto w-full min-w-0 max-w-[1200px]">
            {/* ---- C1 BEGIN ---- */}
            <SupportSessionBanner />
            {/* ---- C1 END ---- */}
            {/* ---- B4 BEGIN ---- */}
            {!mustChangePassword && <div className="mb-3 space-y-2 empty:hidden"><TenantBanner user={user} /><LimitBanner user={user} /><MaintenanceBanner user={user} />{/* C3 */}</div>}
            {/* ---- B4 END ---- */}
            {mustChangePassword ? <ForcePasswordChange /> : (lockedModule || deniedModule) ? <ModuleLocked module={lockedModule || deniedModule} plan={planModules.data?.plan} /> : (
              <ShellTabsProvider value={shellTabs}>
                {/* Fallback for pages without a heading slot; normally the tabs render under the page title. */}
                {shellTabs.group && shellTabsHidden === 0 && shellTabSlots.length === 0 && (
                  <NavPills items={shellTabs.group.children} label={shellTabs.group.label} />
                )}
                <Outlet />
              </ShellTabsProvider>
            )}
          </div>
        </main>
      </div>
      {/* ---- C4 BEGIN ---- */}
      {isPlatform
        ? <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} menuItems={items} />
        : <GlobalSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} menuItems={items} />}
      {isPlatform && <ShortcutHelp open={consoleKeys.help} onClose={consoleKeys.closeHelp} />}
      {/* ---- C4 END ---- */}
    </div>
  );
}

export function Page({ title, subtitle, action, children }) {
  return (
    <section className="min-w-0">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-[#667085]">{subtitle}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      <ShellTabsSlot />
      {children}
    </section>
  );
}

export function Modal({ title, subtitle, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-sidebar/50 p-3 sm:p-8" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} rounded-2xl bg-[#F7F9FC] shadow-xl`}>
        <div className="flex items-start justify-between gap-3 rounded-t-2xl border-b border-[#E4E7EC] bg-white px-4 py-4 sm:gap-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-[#667085]">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#667085] hover:bg-[#F7F9FC]" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function Cards({ items = [] }) {
  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <div className="text-sm text-[#667085]">{item.label}</div>
          <div className="mt-1 text-2xl font-bold"><CountUp value={item.value} /></div>
        </div>
      ))}
    </div>
  );
}

export function Table({ columns, rows }) {
  return (
    <div className="overflow-auto rounded-2xl border border-[#E4E7EC] bg-white">
      <table className="w-full text-sm">
        <thead className="bg-[#F7F9FC] text-[#667085]">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className="px-4 py-3 text-left font-medium">{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td className="px-4 py-8 text-[#667085]" colSpan={columns.length}>No records yet.</td></tr>
          )}
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-[#E4E7EC]">
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-3">{column.render ? column.render(row) : row[column.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const fieldClass = 'w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2.5 text-sm outline-none focus:border-primary';
export const buttonClass = 'rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50';
