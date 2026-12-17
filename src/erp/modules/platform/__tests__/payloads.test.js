import { describe, expect, it } from 'vitest';
import { buildSchoolPayload, validateStep } from '../CreateSchoolPage';
import { hasPriceChange, planPayload } from '../PlanManagementPage';
import { limitsPayload } from '../school/LimitsTab';
import { communicationDiff } from '../school/CommunicationTab';
import { schoolDiff } from '../school/SettingsTab';
import { announcementPayload } from '../AnnouncementsPage';
import { auditChanges } from '../AuditLogsPage';
import { grantedSet } from '../PlatformAdminsPage';
import { rangeParams } from '../lib';

const schoolForm = (over = {}) => ({
  name: 'Green Valley', code: 'gv01', type: 'Private', registrationNo: '', email: 'office@gv.in', phone: '9000000000', board: 'CBSE', academicYearLabel: '2026-27', website: '', logoUrl: '',
  address: '', country: 'India', state: 'TN', city: 'Chennai', contactPerson: '', contactPhone: '', contactEmail: '',
  planId: 'p1', billingCycle: 'annual', startDate: '2026-12-01', endDate: '2027-12-01', trial: false, studentLimit: '', staffLimit: '40', modules: { library: false },
  admin: { firstName: 'Asha', lastName: '', email: 'asha@gv.in', phone: '', passwordMode: 'generate', password: '', sendCredentials: true, mustChangePassword: true },
  ...over,
});

describe('create school wizard', () => {
  it('validates required fields per step', () => {
    expect(validateStep('school', schoolForm({ name: '', email: 'bad' }))).toMatchObject({ name: expect.any(String), email: expect.any(String) });
    expect(validateStep('plan', schoolForm({ endDate: '2026-01-01' }))).toHaveProperty('endDate');
    expect(validateStep('admin', schoolForm({ admin: { ...schoolForm().admin, passwordMode: 'set', password: 'short' } }))).toHaveProperty('adminPassword');
    expect(validateStep('school', schoolForm())).toEqual({});
  });
  it('builds the POST body: code upper-cased, empties dropped, no password when generated', () => {
    const body = buildSchoolPayload(schoolForm());
    expect(body).toMatchObject({ name: 'Green Valley', code: 'GV01', planId: 'p1', staffLimit: 40, modules: { library: false } });
    expect(body).not.toHaveProperty('studentLimit');
    expect(body).not.toHaveProperty('website');
    expect(body.admin).toEqual({ firstName: 'Asha', email: 'asha@gv.in', sendCredentials: true, mustChangePassword: true });
  });
  it('sends no plan fields without a plan', () => {
    const body = buildSchoolPayload(schoolForm({ planId: '' }));
    expect(body).not.toHaveProperty('planId');
    expect(body).not.toHaveProperty('billingCycle');
  });
});

describe('plan editor payload', () => {
  const plan = { name: 'Silver', code: 'SILVER', perStudentMonthly: 10, monthlyPrice: 0, studentLimit: 500, modules: ['attendance', 'fees'], excludedModules: [], customFeatures: [], billingBasis: 'per_student', status: 'active' };
  const form = { ...plan, description: '', quarterlyPrice: '', halfYearlyPrice: '', annualPrice: '', perStudentAnnual: '', minStudents: '', teacherLimit: '', storageGb: '', maxBranches: '', trialDays: '', durationMonths: '', graceDays: '', supportLevel: '', changeNote: '' };
  it('only sends changed keys on update', () => {
    expect(planPayload({ ...form, studentLimit: '600' }, plan)).toEqual({ studentLimit: 600 });
    expect(planPayload({ ...form, modules: ['fees', 'attendance'] }, plan)).toEqual({});
  });
  it('detects price changes (need plans.pricing + reason)', () => {
    expect(hasPriceChange(planPayload({ ...form, perStudentMonthly: '12' }, plan))).toBe(true);
    expect(hasPriceChange(planPayload({ ...form, studentLimit: '700' }, plan))).toBe(false);
  });
});

describe('limits payload', () => {
  const limits = { studentLimit: 1000, staffLimit: null, studentPolicy: 'hard', staffPolicy: 'hard', tempStudentExtra: 0, tempStaffExtra: 0, tempUntil: null };
  it('sends only changes plus reason', () => {
    const body = limitsPayload({ studentLimit: '1200', staffLimit: '', studentPolicy: 'soft', staffPolicy: 'hard', tempStudentExtra: 0, tempStaffExtra: 0, tempUntil: '', reason: ' growth ' }, limits);
    expect(body).toEqual({ reason: 'growth', studentLimit: 1200, studentPolicy: 'soft' });
  });
  it('clearing a limit sends null', () => {
    expect(limitsPayload({ studentLimit: '', staffLimit: '', studentPolicy: 'hard', staffPolicy: 'hard', tempStudentExtra: 0, tempStaffExtra: 0, tempUntil: '', reason: 'x' }, limits)).toHaveProperty('studentLimit', null);
  });
});

describe('communication diff', () => {
  it('reports switched channels and changed caps', () => {
    const saved = { enabled: true, smsEnabled: true, smsDailyLimit: null };
    expect(communicationDiff({ ...saved, smsEnabled: false, smsDailyLimit: '500' }, saved)).toEqual({ smsEnabled: false, smsDailyLimit: 500 });
    expect(communicationDiff({ ...saved }, saved)).toEqual({});
  });
});

describe('school settings diff', () => {
  it('sends changed fields only; blank clears', () => {
    expect(schoolDiff({ name: 'New', website: '' }, { name: 'Old', website: 'https://x' })).toEqual({ name: 'New', website: null });
  });
});

describe('announcement payload', () => {
  const base = { title: 'Maintenance', body: 'Tonight', channels: ['in_app'], audienceType: 'all', schoolIds: [], planIds: [], statuses: [], recipients: 'admins', schedule: false, scheduledAt: '' };
  it('builds audiences', () => {
    expect(announcementPayload(base).audience).toEqual({ type: 'all' });
    expect(announcementPayload({ ...base, audienceType: 'plan', planIds: ['p1'] }).audience).toEqual({ type: 'plan', planIds: ['p1'] });
  });
  it('rejects incomplete forms', () => {
    expect(announcementPayload({ ...base, channels: [] })).toBeNull();
    expect(announcementPayload({ ...base, audienceType: 'selected' })).toBeNull();
    expect(announcementPayload({ ...base, schedule: true })).toBeNull();
  });
});

describe('misc helpers', () => {
  it('auditChanges lists only changed keys', () => {
    expect(auditChanges({ previousValue: { status: 'active', a: 1 }, newValue: { status: 'suspended', a: 1 } })).toEqual([{ key: 'status', before: 'active', after: 'suspended' }]);
  });
  it('grantedSet reads flat and legacy role permissions', () => {
    expect([...grantedSet({ view: true, 'schools.view': true, audit: false })]).toEqual(['view', 'schools.view']);
    expect([...grantedSet({ schools: { read: true } })]).toEqual(['schools']);
  });
  it('rangeParams falls back when custom dates are missing', () => {
    expect(rangeParams({ range: 'custom', from: '2026-01-01' })).toEqual({ range: '30d' });
    expect(rangeParams({ range: 'custom', from: '2026-01-01', to: '2026-02-01' })).toEqual({ range: 'custom', from: '2026-01-01', to: '2026-02-01' });
  });
});
