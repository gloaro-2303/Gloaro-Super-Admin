import { afterEach, describe, expect, it } from 'vitest';
import {
  mergeLeadPrefill, openSupportSession, parseSupportFragment, slaBadge, ticketBody,
} from '../supportLib';
import { articlePayload } from '../KnowledgeBasePage';
import { leadPayload } from '../LeadsPage';
import { remaining } from '../../../support-desk/SupportSessionBanner';
import { ticketPayload } from '../../../support-desk/SupportDesk';
import {
  endSupportSession, isSupportSession, readStoredUser, startSupportSession, tokenStore,
} from '../../../../lib/tokenStore';

const NOW = Date.parse('2026-12-10T10:00:00Z');
const at = (mins) => new Date(NOW + mins * 60_000).toISOString();

describe('slaBadge', () => {
  it('flags breaches, met SLAs and due times', () => {
    expect(slaBadge(null)).toBeNull();
    expect(slaBadge({ slaBreached: true, status: 'open' })).toEqual({ tone: 'red', text: 'SLA breached' });
    expect(slaBadge({ status: 'resolved' }).text).toBe('SLA met');
    expect(slaBadge({ status: 'open', firstResponseDueAt: at(30) }, NOW)).toEqual({ tone: 'amber', text: 'First reply due in 30m' });
    expect(slaBadge({ status: 'open', firstResponseDueAt: at(-5) }, NOW).text).toBe('First reply overdue');
    expect(slaBadge({ status: 'in_progress', firstRespondedAt: at(-60), resolutionDueAt: at(3 * 1440) }, NOW)).toEqual({ tone: 'blue', text: 'Resolve due in 3d' });
  });
});

describe('payload builders', () => {
  it('ticketPayload requires subject and description and drops an empty module', () => {
    expect(ticketPayload({ subject: ' ', description: 'x', category: 'general', priority: 'normal', module: '' })).toBeNull();
    expect(ticketPayload({ subject: ' Fees ', description: ' broken ', category: 'billing', priority: 'high', module: '' }))
      .toEqual({ subject: 'Fees', description: 'broken', category: 'billing', priority: 'high' });
  });

  it('ticketBody uses FormData only when files are attached', () => {
    expect(ticketBody({ body: 'hi' })).toEqual({ body: 'hi' });
    const fd = ticketBody({ body: 'hi', isInternal: true }, [new File(['a'], 'a.png', { type: 'image/png' })]);
    expect(fd).toBeInstanceOf(FormData);
    expect(fd.get('body')).toBe('hi');
    expect(fd.getAll('files')).toHaveLength(1);
  });

  it('articlePayload trims, defaults the category and splits tags', () => {
    expect(articlePayload({ title: '', body: 'x', summary: '', category: '', audience: 'all', tags: '', status: 'draft' })).toBeNull();
    expect(articlePayload({ title: ' Login ', body: 'Steps', summary: ' ', category: ' ', audience: 'admin', tags: 'a, b,,c', status: 'published' }))
      .toEqual({ title: 'Login', summary: null, body: 'Steps', category: 'General', audience: 'admin', tags: ['a', 'b', 'c'], status: 'published' });
  });

  it('leadPayload needs a school, contact and email or phone; numbers are coerced', () => {
    const base = { schoolName: 'Green Valley', contactName: 'Ravi', email: '', phone: '', studentCount: '', expectedValue: '' };
    expect(leadPayload(base)).toBeNull();
    expect(leadPayload({ ...base, phone: '9876543210', studentCount: '800', expectedValue: '96000' }))
      .toEqual({ schoolName: 'Green Valley', contactName: 'Ravi', phone: '9876543210', studentCount: 800, expectedValue: 96000 });
  });
});

describe('mergeLeadPrefill', () => {
  it('fills the wizard from a lead without wiping typed values', () => {
    const form = { name: '', email: 'typed@x.in', phone: '', city: '', state: '', country: 'India', board: 'CBSE', contactPerson: '', trial: false, admin: { firstName: '', lastName: '', email: '', phone: '' } };
    const out = mergeLeadPrefill(form, { school: { name: 'Green Valley', email: 'lead@x.in', city: 'Chennai' }, admin: { firstName: 'Ravi', email: 'ravi@x.in' }, trial: true });
    expect(out.name).toBe('Green Valley');
    expect(out.email).toBe('lead@x.in');
    expect(out.country).toBe('India');
    expect(out.trial).toBe(true);
    expect(out.admin).toEqual({ firstName: 'Ravi', lastName: '', email: 'ravi@x.in', phone: '' });
    expect(mergeLeadPrefill(form, null)).toBe(form);
  });
});

describe('support session hand-off', () => {
  afterEach(() => { endSupportSession(); sessionStorage.clear(); localStorage.clear(); });

  it('round-trips the session through the URL fragment, unicode included', () => {
    let opened = '';
    const original = window.open;
    window.open = (url) => { opened = url; return {}; };
    openSupportSession({ accessToken: 'tok', user: { id: 'u1', firstName: 'Ārav' }, session: { id: 's1', mode: 'read_only', expiresAt: at(15), actor: { name: 'Ops' }, schoolId: 'sch' } });
    window.open = original;
    expect(opened.startsWith('/support-session#s=')).toBe(true);
    const parsed = parseSupportFragment(opened.slice(opened.indexOf('#')));
    expect(parsed.accessToken).toBe('tok');
    expect(parsed.user.firstName).toBe('Ārav');
    expect(parsed.session).toMatchObject({ id: 's1', mode: 'read_only', actorName: 'Ops' });
    expect(parseSupportFragment('#s=garbage')).toBeNull();
    expect(parseSupportFragment('')).toBeNull();
  });

  it('a support session uses its own token, never refreshes and never clears the real session', () => {
    localStorage.setItem('edusphere.refresh', 'real-refresh');
    tokenStore.setAccessToken('real-access');
    startSupportSession({ accessToken: 'imp', user: { id: 'admin1', role: 'admin' }, session: { id: 's1' } });
    expect(isSupportSession()).toBe(true);
    expect(tokenStore.getAccessToken()).toBe('imp');
    expect(tokenStore.getRefreshToken()).toBeNull();
    expect(tokenStore.canRefresh()).toBe(false);
    expect(readStoredUser()).toEqual({ id: 'admin1', role: 'admin' });
    tokenStore.setRefreshToken('ignored');
    tokenStore.clear();
    expect(isSupportSession()).toBe(false);
    expect(tokenStore.getAccessToken()).toBe('real-access');
  });

  it('remaining() renders a countdown and floors at 0:00', () => {
    expect(remaining(at(14.5), NOW)).toBe('14:30');
    expect(remaining(at(-1), NOW)).toBe('0:00');
    expect(remaining('nonsense', NOW)).toBe('0:00');
  });
});
