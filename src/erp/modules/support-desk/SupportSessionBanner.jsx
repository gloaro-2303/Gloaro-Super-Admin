import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { api } from '../../api';
import { Button } from '../../components/ui';
import { endSupportSession, isSupportSession, supportSessionInfo } from '../../lib/tokenStore';

/*
 * Shown on every page of a support-session tab: who is acting, read-only or write, time left, and
 * an End button that ends the session on the server and closes the tab.
 */

export function remaining(expiresAt, now = Date.now()) {
  const ms = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function finish() {
  endSupportSession();
  window.close();
  // window.close() is ignored for tabs the script did not open; fall back to a signed-out page.
  setTimeout(() => window.location.replace('/'), 300);
}

export function SupportSessionBanner() {
  const active = isSupportSession();
  const info = active ? supportSessionInfo() : null;
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => {
      tick((n) => n + 1);
      if (info?.expiresAt && new Date(info.expiresAt).getTime() <= Date.now()) finish();
    }, 1000);
    return () => clearInterval(timer);
  }, [active, info?.expiresAt]);
  if (!active) return null;
  const end = async () => {
    setBusy(true);
    await api.post('/support/impersonation/end').catch(() => {});
    finish();
  };
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-2.5 text-sm text-warning-700">
      <span className="flex items-center gap-2">
        <ShieldAlert size={16} aria-hidden="true" />
        <span>
          <strong>Support session</strong>
          {info?.actorName ? ` by ${info.actorName}` : ''} · {info?.mode === 'write' ? 'read & write' : 'read-only'}
          {info?.expiresAt ? ` · ends in ${remaining(info.expiresAt)}` : ''}
        </span>
      </span>
      <Button size="sm" variant="secondary" onClick={end} loading={busy}>End session</Button>
    </div>
  );
}
