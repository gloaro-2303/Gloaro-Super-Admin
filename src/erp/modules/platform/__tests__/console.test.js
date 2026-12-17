import { beforeEach, describe, expect, it } from 'vitest';
import { planForEvent } from '../../../lib/liveSync';
import { matchPages } from '../console/CommandPalette';
import { unseenCount } from '../console/NotificationCenter';
import { parseIds, MAX_COMPARE } from '../console/SchoolComparePage';
import { bulkPayload, deleteView, loadViews, saveView } from '../console/schoolsBulk';
import { shortcutFor } from '../console/shortcuts';

describe('planForEvent (web live sync)', () => {
  it('signs a school user out on revocation or a denied status', () => {
    expect(planForEvent({ type: 'tenant.session_revoked', data: {} }).signOut).toEqual({ code: 'SESSION_REVOKED', message: null });
    expect(planForEvent({ type: 'tenant.status_changed', data: { allowed: false, code: 'TENANT_BLOCKED', message: 'x' } }).signOut)
      .toEqual({ code: 'TENANT_BLOCKED', message: 'x' });
  });

  it('invalidates the right school queries', () => {
    expect(planForEvent({ type: 'limits.changed' }).invalidate).toEqual([['school-limits-me'], ['school-subscription-usage']]);
    const st = planForEvent({ type: 'tenant.status_changed', data: { allowed: true, status: 'grace_period' } });
    expect(st.signOut).toBeNull();
    expect(st.status).toBe('grace_period');
    expect(planForEvent({ type: 'unknown.thing' }).invalidate).toEqual([]);
    expect(planForEvent(null)).toMatchObject({ signOut: null, invalidate: [] });
  });

  it('super admin refreshes the console instead, and is not signed out by a school suspension', () => {
    const p = planForEvent({ type: 'tenant.status_changed', schoolId: 's1', data: { allowed: false } }, { superAdmin: true });
    expect(p).toMatchObject({ signOut: null, platform: true, invalidate: [] });
    expect(planForEvent({ type: 'tenant.session_revoked', schoolId: 's1' }, { superAdmin: true }).signOut).toBeNull();
    expect(planForEvent({ type: 'tenant.session_revoked', data: {} }, { superAdmin: true }).signOut).toMatchObject({ code: 'SESSION_REVOKED' });
  });
});

describe('console helpers', () => {
  beforeEach(() => localStorage.clear());

  it('matchPages searches flat and grouped menu entries', () => {
    const menu = [['/app/schools', 'All schools'], { label: 'Billing', children: [['/app/invoices', 'Invoices']] }];
    expect(matchPages(menu, 'inv').map((r) => r.href)).toEqual(['/app/invoices']);
    expect(matchPages(menu, '  ')).toEqual([]);
  });

  it('unseenCount ignores info items and already-seen ones', () => {
    const items = [
      { at: '2026-12-10T10:00:00Z', level: 'warning' },
      { at: '2026-12-10T12:00:00Z', level: 'critical' },
      { at: '2026-12-10T12:00:00Z', level: 'info' },
    ];
    expect(unseenCount(items, 0)).toBe(2);
    expect(unseenCount(items, new Date('2026-12-10T11:00:00Z').getTime())).toBe(1);
  });

  it('parseIds dedupes, trims and caps', () => {
    expect(parseIds(' a,b,,a ,c,d,e')).toEqual(['a', 'b', 'c', 'd'].slice(0, MAX_COMPARE));
    expect(parseIds(null)).toEqual([]);
  });

  it('bulkPayload builds per-action bodies; suspend carries the typed confirmation', () => {
    expect(bulkPayload('suspend', ['a', 'b'], { reason: 'Unpaid', mfaCode: '123456' }))
      .toEqual({ action: 'suspend', schoolIds: ['a', 'b'], reason: 'Unpaid', confirm: true, mfaCode: '123456', confirmText: 'SUSPEND 2' });
    expect(bulkPayload('assign_plan', ['a'], { reason: 'r', planId: 'p' })).toMatchObject({ planId: 'p', billingCycle: 'annual' });
    expect(bulkPayload('extend', ['a'], { reason: 'r', months: '3' }).months).toBe(3);
    expect(bulkPayload('message', ['a'], { reason: 'r', title: 't', body: 'b' }).audience).toBe('admins');
  });

  it('saved views persist, replace by name and delete', () => {
    let views = saveView([], 'Trials', { status: 'trial', q: '' });
    views = saveView(views, 'Trials', { status: 'trial', plan: 'gold' });
    expect(views).toEqual([{ name: 'Trials', filters: { status: 'trial', plan: 'gold' } }]);
    expect(loadViews()).toEqual(views);
    expect(deleteView(views, 'Trials')).toEqual([]);
    expect(loadViews()).toEqual([]);
  });

  it('shortcutFor: palette, help and g-prefixed navigation', () => {
    expect(shortcutFor('k', { ctrl: true }).action).toEqual({ type: 'palette' });
    expect(shortcutFor('/').action).toEqual({ type: 'palette' });
    expect(shortcutFor('?').action).toEqual({ type: 'help' });
    const g = shortcutFor('g');
    expect(g).toEqual({ action: null, pendingG: true });
    expect(shortcutFor('s', g).action).toEqual({ type: 'go', to: '/app/schools' });
    expect(shortcutFor('z', g)).toEqual({ action: null, pendingG: false });
  });
});
