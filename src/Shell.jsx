import { useCallback, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from './erp/auth';
import { usePlatformAccess } from './erp/modules/platform/lib';
import { CommandPalette } from './erp/modules/platform/console/CommandPalette';
import { NotificationCenter } from './erp/modules/platform/console/NotificationCenter';
import { ShortcutHelp, useConsoleShortcuts } from './erp/modules/platform/console/shortcuts';
import { ForcePasswordChange } from './erp/components/ForcePasswordChange';
import { PLATFORM_MENU_PERMS, PLATFORM_NAV } from './nav';

export function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const access = usePlatformAccess();
  const [palette, setPalette] = useState(false);
  const openPalette = useCallback(() => setPalette(true), []);
  const shortcuts = useConsoleShortcuts({ enabled: true, onPalette: openPalette });
  const items = PLATFORM_NAV.filter(([path]) => !PLATFORM_MENU_PERMS[path] || access.canAny(...PLATFORM_MENU_PERMS[path]));

  if (user?.mustChangePassword) return <ForcePasswordChange />;

  return (
    <div className="flex min-h-screen bg-surface-canvas">
      <aside className="hidden w-72 shrink-0 overflow-y-auto bg-sidebar p-4 text-white md:block">
        <div className="mb-4 flex items-center gap-2">
          <img src="/gloaro-logo.png" alt="" className="h-8 w-auto" />
          <div>
            <p className="text-sm font-semibold">Gloaro Platform</p>
            <p className="text-xs text-white/70">Management console</p>
          </div>
        </div>
        <nav className="space-y-1">
          {items.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/app'}
              className={({ isActive }) => `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-primary font-medium text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-ink-strong">{user?.firstName} {user?.lastName}</p>
            <p className="text-xs text-ink-muted">Platform level · {access.me?.role?.name || access.me?.roleKey || 'super-admin'}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-lg border border-line px-3 py-1.5 text-sm" onClick={() => setPalette(true)}>Search</button>
            <NotificationCenter />
            <button type="button" className="rounded-lg border border-line px-3 py-1.5 text-sm" onClick={() => navigate('/app/profile')}>Profile</button>
            <button type="button" className="rounded-lg border border-line px-3 py-1.5 text-sm" onClick={() => logout()}>Sign out</button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} menuItems={items} />
      <ShortcutHelp open={shortcuts.help} onClose={shortcuts.closeHelp} />
    </div>
  );
}
