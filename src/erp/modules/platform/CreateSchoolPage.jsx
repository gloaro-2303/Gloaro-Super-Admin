import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2, Check, ChevronLeft, ChevronRight, KeyRound, LayoutGrid, MapPin, UserCog, WalletCards,
} from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Badge, Button, Card, ErrorState, Spinner, cx,
} from '../../components/ui';
import { ConsoleHeader } from './ui';
// ===== C1 BEGIN: lead prefill =====
import { useLeadPrefill } from './support/supportLib';
// ===== C1 END =====
import {
  BILLING_CYCLES, BOARDS, SCHOOL_TYPES, errorCode, modulesOf, money, usePlatformQuery,
} from './lib';
import {
  Field, InfoGrid, OneTimeSecret, inputCls, usePlatformMutation,
} from './components';

/*
 * Add school wizard (§2). One POST /platform/schools creates the tenant, its first School Admin
 * (bcrypt on the server, forced password change by default), the subscription + entitlement snapshot,
 * limits and module overrides in a single transaction (B1). A generated password is shown once.
 */

const STEPS = [
  { key: 'school', label: 'School', icon: Building2 },
  { key: 'contact', label: 'Location & contact', icon: MapPin },
  { key: 'plan', label: 'Subscription & limits', icon: WalletCards },
  { key: 'modules', label: 'Modules', icon: LayoutGrid },
  { key: 'admin', label: 'Admin account', icon: UserCog },
  { key: 'review', label: 'Review', icon: Check },
];

const today = () => new Date().toISOString().slice(0, 10);
const plusMonths = (iso, months) => {
  const date = new Date(iso || today());
  date.setMonth(date.getMonth() + Number(months || 12));
  return date.toISOString().slice(0, 10);
};
const CYCLE_MONTHS = { monthly: 1, quarterly: 3, half_yearly: 6, annual: 12 };

const EMPTY = {
  name: '', code: '', type: 'Private', registrationNo: '', email: '', phone: '', board: 'CBSE', academicYearLabel: '', website: '', logoUrl: '',
  address: '', country: 'India', state: '', city: '', contactPerson: '', contactPhone: '', contactEmail: '',
  planId: '', billingCycle: 'annual', startDate: today(), endDate: plusMonths(today(), 12), trial: false, studentLimit: '', staffLimit: '',
  modules: {},
  admin: {
    firstName: '', lastName: '', email: '', phone: '', passwordMode: 'generate', password: '', sendCredentials: true, mustChangePassword: true,
  },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field errors for one wizard step (client-side; the API validates again). */
export function validateStep(step, form) {
  const e = {};
  if (step === 'school') {
    if (!form.name.trim()) e.name = 'School name is required';
    if (form.code && !/^[A-Za-z0-9_-]{2,20}$/.test(form.code)) e.code = '2–20 letters, digits, - or _';
    if (!EMAIL.test(form.email)) e.email = 'Valid school email is required';
    if (!form.phone.trim()) e.phone = 'Mobile number is required';
    if (!form.board) e.board = 'Board is required';
  }
  if (step === 'contact' && form.contactEmail && !EMAIL.test(form.contactEmail)) e.contactEmail = 'Invalid email';
  if (step === 'plan') {
    if (form.planId && form.endDate && form.startDate && form.endDate <= form.startDate) e.endDate = 'Expiry must be after the start date';
    for (const k of ['studentLimit', 'staffLimit']) if (form[k] !== '' && !(Number(form[k]) >= 0)) e[k] = 'Must be a positive number';
  }
  if (step === 'admin') {
    if (!form.admin.firstName.trim()) e.adminFirstName = 'First name is required';
    if (!EMAIL.test(form.admin.email)) e.adminEmail = 'Valid admin email is required';
    if (form.admin.passwordMode === 'set' && form.admin.password.length < 8) e.adminPassword = 'At least 8 characters';
  }
  return e;
}

/** Request body for POST /platform/schools (empty optionals dropped). */
export function buildSchoolPayload(form) {
  const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== '' && v !== null && v !== undefined));
  const body = clean({
    name: form.name.trim(),
    code: form.code.trim().toUpperCase(),
    registrationNo: form.registrationNo.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    board: form.board,
    type: form.type,
    academicYearLabel: form.academicYearLabel.trim(),
    website: form.website.trim(),
    logoUrl: form.logoUrl.trim(),
    address: form.address.trim(),
    country: form.country.trim(),
    state: form.state.trim(),
    city: form.city.trim(),
    contactPerson: form.contactPerson.trim(),
    contactPhone: form.contactPhone.trim(),
    contactEmail: form.contactEmail.trim(),
  });
  if (form.planId) {
    Object.assign(body, clean({
      planId: form.planId, billingCycle: form.billingCycle, startDate: form.startDate, endDate: form.endDate,
    }));
    body.trial = Boolean(form.trial);
  }
  if (form.studentLimit !== '') body.studentLimit = Number(form.studentLimit);
  if (form.staffLimit !== '') body.staffLimit = Number(form.staffLimit);
  if (Object.keys(form.modules).length) body.modules = form.modules;
  body.admin = clean({
    firstName: form.admin.firstName.trim(),
    lastName: form.admin.lastName.trim(),
    email: form.admin.email.trim(),
    phone: form.admin.phone.trim(),
    password: form.admin.passwordMode === 'set' ? form.admin.password : '',
  });
  body.admin.sendCredentials = Boolean(form.admin.sendCredentials);
  body.admin.mustChangePassword = Boolean(form.admin.mustChangePassword);
  return body;
}

function Err({ msg }) {
  return msg ? <span className="mt-1 block text-xs text-danger-700">{msg}</span> : null;
}

export function CreateSchoolPage() {
  const navigate = useNavigate();
  const plans = usePlatformQuery('plans', '/platform/plans', { status: 'active' });
  const catalogue = usePlatformQuery('modules', '/platform/modules');
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const lead = useLeadPrefill(setForm); // C1: ?lead=<id> prefills the wizard
  const [errors, setErrors] = useState({});
  const [created, setCreated] = useState(null);
  const [serverError, setServerError] = useState('');

  const planList = Array.isArray(plans.data) ? plans.data : [];
  const plan = planList.find((p) => p.id === form.planId);
  const modules = modulesOf(catalogue.data).filter((m) => m.isActive !== false);
  const planKeys = useMemo(() => new Set(plan?.modules || []), [plan]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setAdmin = (key, value) => setForm((f) => ({ ...f, admin: { ...f.admin, [key]: value } }));

  const create = usePlatformMutation(
    () => api.post('/platform/schools', buildSchoolPayload(form)),
    {
      success: 'School created',
      onSuccess: (res) => { setCreated(res.data); lead.convert(res.data?.school?.id); },
      onError: (error) => {
        setServerError(errorCode(error) === 'CONFLICT' ? `${errorMessage(error)} Change the school code or admin email.` : errorMessage(error));
        return true;
      },
    },
  );

  const next = () => {
    const e = validateStep(STEPS[step].key, form);
    setErrors(e);
    if (Object.keys(e).length === 0) setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const pickPlan = (id) => {
    const p = planList.find((x) => x.id === id);
    setForm((f) => ({
      ...f,
      planId: id,
      modules: {},
      studentLimit: f.studentLimit,
      staffLimit: f.staffLimit,
      endDate: plusMonths(f.startDate, p?.durationMonths || CYCLE_MONTHS[f.billingCycle] || 12),
    }));
  };

  const moduleOn = (mod) => (mod.key in form.modules ? form.modules[mod.key] : (mod.isCore || !plan || planKeys.has(mod.key)));
  const flipModule = (mod) => {
    const nextValue = !moduleOn(mod);
    const planDefault = mod.isCore || !plan || planKeys.has(mod.key);
    setForm((f) => {
      const copy = { ...f.modules };
      if (nextValue === planDefault) delete copy[mod.key]; else copy[mod.key] = nextValue;
      return { ...f, modules: copy };
    });
  };

  if (created) {
    return (
      <div>
        <ConsoleHeader theme="emerald" icon={Check} title="School created" subtitle={created.school?.name} crumbs={[{ label: 'All Schools', to: '/app/schools' }, { label: 'Created' }]} />
        <Card className="mx-auto max-w-2xl">
          <div className="space-y-4">
            <InfoGrid items={[
              ['School', created.school?.name],
              ['Code', created.school?.code],
              ['Status', created.school?.status],
              ['Plan', plan?.name || 'No plan'],
              ['Admin login', created.admin?.email],
            ]}
            />
            {created.admin?.temporaryPassword
              ? <OneTimeSecret value={created.admin.temporaryPassword} note="Shown only once. The admin must change it at first sign-in." />
              : <p className="text-sm text-ink-muted">The admin signs in with the password you set{form.admin.sendCredentials ? '; sign-in details were sent to their email' : ''}.</p>}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => navigate(`/app/schools/${created.school.id}`)}>Open school</Button>
              <Button variant="secondary" onClick={() => { setCreated(null); setForm(EMPTY); setStep(0); }}>Add another</Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const current = STEPS[step].key;

  return (
    <div>
      <ConsoleHeader
        theme="teal"
        icon={Building2}
        title="Add school"
        subtitle="Creates the tenant, its first School Admin, subscription and module access in one step"
        crumbs={[{ label: 'All Schools', to: '/app/schools' }, { label: 'Add school' }]}
      />

      <ol className="mb-4 flex gap-2 overflow-x-auto pb-1" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              disabled={i > step}
              onClick={() => setStep(i)}
              aria-current={i === step ? 'step' : undefined}
              className={cx(
                'flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium',
                i === step ? 'border-primary bg-primary text-white' : i < step ? 'border-primary-200 bg-primary-50 text-primary' : 'border-line bg-white text-ink-muted',
              )}
            >
              <s.icon size={14} aria-hidden="true" /> {i + 1}. {s.label}
            </button>
          </li>
        ))}
      </ol>

      <Card>
        {current === 'school' && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="School name" required><input className={inputCls} value={form.name} onChange={(e) => set('name', e.target.value)} /><Err msg={errors.name} /></Field>
            <Field label="School code" hint="Leave empty to generate one"><input className={inputCls} value={form.code} onChange={(e) => set('code', e.target.value)} /><Err msg={errors.code} /></Field>
            <Field label="Registration number"><input className={inputCls} value={form.registrationNo} onChange={(e) => set('registrationNo', e.target.value)} /></Field>
            <Field label="Board affiliation" required>
              <select className={inputCls} value={form.board} onChange={(e) => set('board', e.target.value)}>
                {BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </Field>
            <Field label="School type">
              <select className={inputCls} value={form.type} onChange={(e) => set('type', e.target.value)}>
                {SCHOOL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="School email" required><input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} /><Err msg={errors.email} /></Field>
            <Field label="School mobile number" required><input className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} /><Err msg={errors.phone} /></Field>
            <Field label="Academic year" hint="e.g. 2026-27"><input className={inputCls} value={form.academicYearLabel} onChange={(e) => set('academicYearLabel', e.target.value)} /></Field>
            <Field label="Website"><input className={inputCls} value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="https://" /></Field>
            <Field label="Logo URL" hint="The school admin can also upload a logo later in School Profile" className="md:col-span-2">
              <div className="flex items-center gap-3">
                <input className={inputCls} value={form.logoUrl} onChange={(e) => set('logoUrl', e.target.value)} placeholder="https://…/logo.png" />
                {/^https?:\/\//.test(form.logoUrl) && <img src={form.logoUrl} alt="Logo preview" className="h-10 w-10 rounded border border-line object-contain" />}
              </div>
            </Field>
          </div>
        )}

        {current === 'contact' && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Address" className="md:col-span-2"><textarea className={inputCls} rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label="Country"><input className={inputCls} value={form.country} onChange={(e) => set('country', e.target.value)} /></Field>
            <Field label="State"><input className={inputCls} value={form.state} onChange={(e) => set('state', e.target.value)} /></Field>
            <Field label="City"><input className={inputCls} value={form.city} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label="Contact person"><input className={inputCls} value={form.contactPerson} onChange={(e) => set('contactPerson', e.target.value)} /></Field>
            <Field label="Contact phone"><input className={inputCls} value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} /></Field>
            <Field label="Contact email"><input type="email" className={inputCls} value={form.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} /><Err msg={errors.contactEmail} /></Field>
          </div>
        )}

        {current === 'plan' && (
          <div className="space-y-4">
            {plans.isLoading ? <Spinner /> : plans.error ? <ErrorState error={plans.error} onRetry={() => plans.refetch()} /> : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button type="button" onClick={() => pickPlan('')} className={cx('rounded-xl border p-4 text-left', !form.planId ? 'border-primary ring-2 ring-primary/20' : 'border-line hover:border-primary-200')}>
                  <p className="font-semibold text-ink-strong">No plan yet</p>
                  <p className="text-xs text-ink-muted">Unrestricted until a plan is assigned</p>
                </button>
                {planList.map((p) => (
                  <button key={p.id} type="button" onClick={() => pickPlan(p.id)} className={cx('rounded-xl border p-4 text-left', form.planId === p.id ? 'border-primary ring-2 ring-primary/20' : 'border-line hover:border-primary-200')}>
                    <p className="font-semibold text-ink-strong">{p.name} <span className="text-xs font-normal text-ink-muted">v{p.version ?? p.currentVersion ?? 1}</span></p>
                    <p className="text-xs text-ink-muted">
                      {p.billingBasis === 'per_student' ? `${money(p.perStudentMonthly)}/student/month` : `${money(p.monthlyPrice)}/month`}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">{p.studentLimit ?? '∞'} students · {p.teacherLimit ?? '∞'} staff · {(p.modules || []).length} modules</p>
                  </button>
                ))}
              </div>
            )}
            {form.planId && (
              <div className="grid gap-4 md:grid-cols-4">
                <Field label="Billing cycle">
                  <select className={inputCls} value={form.billingCycle} onChange={(e) => setForm((f) => ({ ...f, billingCycle: e.target.value, endDate: plusMonths(f.startDate, CYCLE_MONTHS[e.target.value]) }))}>
                    {BILLING_CYCLES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </Field>
                <Field label="Start date"><input type="date" className={inputCls} value={form.startDate} onChange={(e) => set('startDate', e.target.value)} /></Field>
                <Field label="Expiry date"><input type="date" className={inputCls} value={form.endDate} min={form.startDate} onChange={(e) => set('endDate', e.target.value)} /><Err msg={errors.endDate} /></Field>
                <label className="mt-6 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.trial} onChange={(e) => set('trial', e.target.checked)} /> Start as trial{plan?.trialDays ? ` (${plan.trialDays} days)` : ''}
                </label>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Maximum students" hint={plan ? `Plan default: ${plan.studentLimit ?? 'unlimited'}. Leave empty to use it.` : 'Leave empty for unlimited'}>
                <input type="number" min="0" className={inputCls} value={form.studentLimit} onChange={(e) => set('studentLimit', e.target.value)} /><Err msg={errors.studentLimit} />
              </Field>
              <Field label="Maximum staff" hint={plan ? `Plan default: ${plan.teacherLimit ?? 'unlimited'}. Leave empty to use it.` : 'Leave empty for unlimited'}>
                <input type="number" min="0" className={inputCls} value={form.staffLimit} onChange={(e) => set('staffLimit', e.target.value)} /><Err msg={errors.staffLimit} />
              </Field>
            </div>
          </div>
        )}

        {current === 'modules' && (
          <div>
            <p className="mb-3 text-sm text-ink-muted">
              {plan ? `Modules default to the ${plan.name} plan. Changes here become school-specific overrides.` : 'Without a plan every module is available. Switching one off creates an override.'}
            </p>
            {catalogue.isLoading ? <Spinner /> : catalogue.error ? <ErrorState error={catalogue.error} onRetry={() => catalogue.refetch()} /> : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {modules.map((mod) => {
                  const on = moduleOn(mod);
                  const custom = mod.key in form.modules;
                  return (
                    <label key={mod.key} className={cx('flex items-start gap-3 rounded-xl border p-3', custom ? 'border-violet-300 bg-violet-50/60' : 'border-line')}>
                      <input type="checkbox" className="mt-1" checked={on} disabled={mod.isCore} onChange={() => flipModule(mod)} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink-strong">{mod.name}</span>
                        <span className="block text-xs text-ink-muted">{mod.category}{mod.isCore ? ' · core' : ''}{custom ? ' · customised' : ''}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {current === 'admin' && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="First name" required><input className={inputCls} value={form.admin.firstName} onChange={(e) => setAdmin('firstName', e.target.value)} /><Err msg={errors.adminFirstName} /></Field>
            <Field label="Last name"><input className={inputCls} value={form.admin.lastName} onChange={(e) => setAdmin('lastName', e.target.value)} /></Field>
            <Field label="Admin email (login)" required><input type="email" className={inputCls} value={form.admin.email} onChange={(e) => setAdmin('email', e.target.value)} /><Err msg={errors.adminEmail} /></Field>
            <Field label="Admin phone"><input className={inputCls} value={form.admin.phone} onChange={(e) => setAdmin('phone', e.target.value)} /></Field>
            <fieldset className="md:col-span-2">
              <legend className="mb-2 text-sm font-medium text-ink-body"><KeyRound size={14} className="mr-1 inline" aria-hidden="true" />Initial password</legend>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="radio" name="pw" checked={form.admin.passwordMode === 'generate'} onChange={() => setAdmin('passwordMode', 'generate')} /> Generate a secure password</label>
                <label className="flex items-center gap-2"><input type="radio" name="pw" checked={form.admin.passwordMode === 'set'} onChange={() => setAdmin('passwordMode', 'set')} /> Set a password</label>
              </div>
              {form.admin.passwordMode === 'set' && (
                <div className="mt-3 max-w-sm">
                  <input type="password" autoComplete="new-password" className={inputCls} value={form.admin.password} onChange={(e) => setAdmin('password', e.target.value)} aria-label="Initial password" />
                  <Err msg={errors.adminPassword} />
                </div>
              )}
            </fieldset>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.admin.mustChangePassword} onChange={(e) => setAdmin('mustChangePassword', e.target.checked)} /> Require password change at first sign-in</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.admin.sendCredentials} onChange={(e) => setAdmin('sendCredentials', e.target.checked)} /> Send sign-in details to the admin</label>
          </div>
        )}

        {current === 'review' && (
          <div className="space-y-4">
            <InfoGrid items={[
              ['School', form.name], ['Code', form.code || 'auto'], ['Board', form.board], ['Email', form.email], ['Phone', form.phone],
              ['Location', [form.city, form.state, form.country].filter(Boolean).join(', ')],
              ['Plan', plan ? `${plan.name} (${form.billingCycle.replace('_', '-')})` : 'No plan'],
              ['Validity', plan ? `${form.startDate} → ${form.endDate}${form.trial ? ' (trial)' : ''}` : '—'],
              ['Student limit', form.studentLimit || (plan ? `${plan.studentLimit ?? '∞'} (plan)` : 'Unlimited')],
              ['Staff limit', form.staffLimit || (plan ? `${plan.teacherLimit ?? '∞'} (plan)` : 'Unlimited')],
              ['Module overrides', Object.keys(form.modules).length ? Object.entries(form.modules).map(([k, v]) => `${k}: ${v ? 'on' : 'off'}`).join(', ') : 'None'],
              ['Admin', `${form.admin.firstName} ${form.admin.lastName} <${form.admin.email}>`],
              ['Password', form.admin.passwordMode === 'generate' ? 'Generated (shown once)' : 'Set by you'],
            ]}
            />
            {Object.keys(form.modules).length > 0 && <Badge tone="purple">{Object.keys(form.modules).length} customised module(s)</Badge>}
            {serverError && <p role="alert" className="rounded-lg bg-danger-50 p-3 text-sm text-danger-700">{serverError}</p>}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4">
          {step === 0
            ? <Link to="/app/schools" className="text-sm text-ink-muted hover:text-primary">Cancel</Link>
            : <Button variant="secondary" onClick={() => setStep((s) => s - 1)}><ChevronLeft size={16} /> Back</Button>}
          {current === 'review'
            ? <Button onClick={() => { setServerError(''); create.mutate(); }} loading={create.isPending}>Create school</Button>
            : <Button onClick={next}>Next <ChevronRight size={16} /></Button>}
        </div>
      </Card>
    </div>
  );
}
