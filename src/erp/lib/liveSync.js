import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, API_ORIGIN, endSessionFor } from '../api';
import { emit, setTenantStatus } from './tenantSignals';

/**
 * Live sync (C4): one Server-Sent Events connection per signed-in tab.
 *
 *   POST /api/v1/live/ticket -> short-lived ticket (EventSource cannot send Authorization)
 *   GET  /api/v1/live/stream?ticket=...&lastEventId=...
 *
 * What each event does on the client:
 *   tenant.session_revoked / tenant.status_changed (allowed=false) -> sign out now, with the reason
 *   tenant.status_changed (allowed)  -> status banner refresh (X-Tenant-Status equivalent)
 *   entitlements.changed / plan.version_applied -> menu / locked-module refresh
 *   limits.changed -> limit banner + Subscription & Usage page
 *   communication.changed -> restriction banner
 *   announcement.published -> inbox + unread count
 *   super admin: any school event -> debounced refresh of the platform console queries
 *
 * Reconnects with a fresh ticket (backoff 2 s .. 30 s) and replays missed events via lastEventId.
 * When EventSource is unavailable the app keeps its existing polling.
 */

const SCHOOL_KEYS = {
  'entitlements.changed': [['school-modules'], ['school-subscription-usage']],
  'plan.version_applied': [['school-modules'], ['school-status-me'], ['school-subscription-usage']],
  'limits.changed': [['school-limits-me'], ['school-subscription-usage']],
  'communication.changed': [['school-communication-restrictions'], ['school-subscription-usage']],
  'announcement.published': [['school-announcements'], ['notifications-unread']],
  'tenant.status_changed': [['school-status-me'], ['school-subscription-usage']],
  'maintenance.changed': [['platform-maintenance']],
  'flags.changed': [['platform-maintenance']], // FINAL: /school/ops/me carries feature flags
};

/** Decide what one event means for this client. Pure (unit-tested). */
export function planForEvent(event, { superAdmin = false } = {}) {
  const type = event?.type;
  const data = event?.data || {};
  if (!type) return { signOut: null, invalidate: [], platform: false };
  if (!superAdmin && (type === 'tenant.session_revoked' || (type === 'tenant.status_changed' && data.allowed === false))) {
    return {
      signOut: { code: data.code || (type === 'tenant.session_revoked' ? 'SESSION_REVOKED' : 'TENANT_SUSPENDED'), message: data.message || null },
      invalidate: [],
      platform: false,
    };
  }
  if (superAdmin && type === 'tenant.session_revoked' && !event.schoolId) {
    // Only a revocation addressed to this super admin reaches this connection without a school.
    return { signOut: { code: 'SESSION_REVOKED', message: data.message || null }, invalidate: [], platform: false };
  }
  return {
    signOut: null,
    invalidate: superAdmin ? [] : (SCHOOL_KEYS[type] || []),
    status: !superAdmin && type === 'tenant.status_changed' ? data.status || null : null,
    platform: superAdmin,
  };
}

export function liveSupported() {
  return typeof window !== 'undefined' && typeof window.EventSource === 'function';
}

/**
 * Mount once in the shell. Returns { state: 'off'|'connecting'|'live'|'retrying', lastEventAt }.
 */
export function useLiveSync(user) {
  const queryClient = useQueryClient();
  const [state, setState] = useState('off');
  const [lastEventAt, setLastEventAt] = useState(null);
  const lastIdRef = useRef(null);

  useEffect(() => {
    if (!user?.id || !liveSupported() || import.meta.env?.MODE === 'test') return undefined;
    const superAdmin = user.role === 'super-admin';
    let source = null;
    let stopped = false;
    let retryTimer = null;
    let attempt = 0;
    let platformTimer = null;

    const refreshPlatform = () => {
      clearTimeout(platformTimer);
      platformTimer = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['platform'], refetchType: 'active' });
      }, 1200);
    };

    const handle = (event) => {
      if (event?.id) lastIdRef.current = event.id;
      setLastEventAt(Date.now());
      const plan = planForEvent(event, { superAdmin });
      if (plan.signOut) {
        stopped = true;
        source?.close();
        endSessionFor({ response: { status: 401, data: plan.signOut } });
        return;
      }
      if (plan.status) setTenantStatus(plan.status);
      plan.invalidate.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      if (plan.platform) refreshPlatform();
      emit('live-event', event);
    };

    const scheduleRetry = () => {
      if (stopped) return;
      setState('retrying');
      attempt += 1;
      const delay = Math.min(30_000, 2000 * 2 ** Math.min(attempt - 1, 4));
      retryTimer = setTimeout(connect, delay);
    };

    async function connect() {
      if (stopped) return;
      setState('connecting');
      let streamUrl;
      try {
        const { data } = await api.post('/live/ticket');
        streamUrl = data.data.streamUrl;
      } catch {
        scheduleRetry();
        return;
      }
      if (stopped) return;
      const resume = lastIdRef.current ? `&lastEventId=${encodeURIComponent(lastIdRef.current)}` : '';
      source = new window.EventSource(`${API_ORIGIN}${streamUrl}${resume}`);
      source.addEventListener('ready', () => {
        attempt = 0;
        setState('live');
        // Catch up on anything that changed while disconnected.
        if (!superAdmin) Object.values(SCHOOL_KEYS).flat().forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      });
      Object.keys(SCHOOL_KEYS).concat(['tenant.session_revoked']).forEach((type) => {
        source.addEventListener(type, (message) => {
          try { handle(JSON.parse(message.data)); } catch { /* ignore malformed */ }
        });
      });
      source.onerror = () => {
        // The server closes the stream after a revocation; tickets expire after 2 minutes.
        source?.close();
        source = null;
        scheduleRetry();
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearTimeout(platformTimer);
      source?.close();
      setState('off');
    };
  }, [user?.id, user?.role, queryClient]);

  return { state, lastEventAt };
}
