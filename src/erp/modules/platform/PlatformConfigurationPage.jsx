import { Link } from 'react-router-dom';
import { ArrowUpRight, ListTree, Palette, Settings2, Shield, SlidersHorizontal } from 'lucide-react';
import { ConsoleHeader } from './ui';

const LINKS = [
  {
    to: '/app/appearance', label: 'Appearance', icon: Palette,
    hint: 'Brand name, colours, logo and support contacts, with a live preview.',
    note: 'Records only. Not auto-applied to the live theme.',
    chip: 'from-pink-500 to-rose-500',
  },
  {
    to: '/app/master-menus', label: 'Master Menus', icon: ListTree,
    hint: 'The menu registry that describes navigation for each role.',
    note: 'Live role navigation is not changed by these records.',
    chip: 'from-cyan-500 to-sky-500',
  },
  {
    to: '/app/plans', label: 'Plan Management', icon: Settings2,
    hint: 'Catalogue prices, student limits, storage caps and module bundles.',
    note: 'Editing a plan never rewrites existing subscriptions.',
    chip: 'from-violet-500 to-indigo-500',
  },
  {
    to: '/app/users-roles', label: 'Users & Roles', icon: Shield,
    hint: 'Platform-wide user directory and the permission matrix.',
    note: 'Click an access badge to cycle none, read, write, full.',
    chip: 'from-blue-500 to-indigo-600',
  },
];

export function PlatformConfigurationPage() {
  return (
    <div>
      <ConsoleHeader
        theme="slate"
        icon={SlidersHorizontal}
        title="Platform Configuration"
        subtitle="System-wide platform controls"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Platform Configuration' }]}
        stats={[{ label: 'Control areas', value: LINKS.length }]}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {LINKS.map(({ to, label, hint, note, icon: Icon, chip }) => (
          <Link
            key={to}
            to={to}
            className="group relative overflow-hidden rounded-card border border-line bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <div className="flex items-start gap-4">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-sm ${chip}`}>
                <Icon size={22} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-ink-strong">{label}</h2>
                  <ArrowUpRight size={18} className="text-ink-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
                </div>
                <p className="mt-1 text-sm text-ink-body">{hint}</p>
                <p className="mt-2 text-xs text-ink-muted">{note}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
      <p className="mt-4 rounded-card border border-dashed border-line bg-white/60 px-4 py-3 text-sm text-ink-muted">
        Payment gateway, SMS / WhatsApp / push / email providers, maintenance mode, feature flags and security policy live under
        Messaging Providers, Billing Operations, Operations and Platform Settings in the sidebar.
      </p>
    </div>
  );
}
