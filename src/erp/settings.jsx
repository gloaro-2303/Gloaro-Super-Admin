import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Download, FileSpreadsheet, KeyRound, Upload, UserRound, Users, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errorMessage } from './api';
import { tokenStore } from './lib/tokenStore';
import { useAuth } from './auth';
import { PasswordEye } from './pages';
import { Breadcrumb, buttonClass, fieldClass } from './shell';

/** Password stays on /app/settings; admin bulk uploads live under Master Settings. */
export const SETTINGS_TABS = [
  { id: 'password', label: 'Change Password', hint: 'Keep your account secure', icon: KeyRound, tint: 'bg-[#EEF4FF] text-[#3538CD]' },
];

export function tabsFor(role) {
  return SETTINGS_TABS.filter((tab) => !tab.roles || tab.roles.includes(role));
}

const outlineButton = 'inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-4 text-sm font-medium text-[#344054] hover:bg-[#F7F9FC] disabled:opacity-50';

function Panel({ title, subtitle, icon: Icon, tint, children }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center gap-3 border-b border-[#EAECF0] px-6 py-4">
        {Icon && <span className={`grid h-10 w-10 place-items-center rounded-xl ${tint}`}><Icon size={19} /></span>}
        <div>
          <h2 className="text-base font-semibold text-[#101828]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-[#667085]">{subtitle}</p>}
        </div>
      </div>
      <div className="p-6">{children}</div>
    </section>
  );
}

function PasswordField({ label, autoComplete, value, onChange }) {
  const [visible, setVisible] = useState(false);
  const [blinking, setBlinking] = useState(false);
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium">{label}</span>
      <span className="relative block">
        <input
          className={`${fieldClass} pr-11`}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          required
        />
        <button
          type="button"
          className="password-eye-button absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-[#667085] hover:bg-[#F7F9FC] hover:text-[#172033]"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => {
            setBlinking(!visible);
            setVisible(!visible);
          }}
        >
          <PasswordEye open={visible} blinking={blinking} onBlinkEnd={() => setBlinking(false)} />
        </button>
      </span>
    </label>
  );
}

export function PasswordSettings() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const rules = [
    ['At least 8 characters', form.newPassword.length >= 8],
    ['Includes an uppercase letter', /[A-Z]/.test(form.newPassword)],
    ['Includes a lowercase letter', /[a-z]/.test(form.newPassword)],
    ['Includes a number', /\d/.test(form.newPassword)],
    ['Includes a special character', /[^A-Za-z0-9]/.test(form.newPassword)],
    ['Matches confirmation', Boolean(form.newPassword) && form.newPassword === form.confirmPassword],
  ];
  const ready = rules.every(([, passed]) => passed) && form.currentPassword;
  const score = [form.newPassword.length >= 8, /[A-Za-z]/.test(form.newPassword), /\d/.test(form.newPassword), /[^A-Za-z0-9]/.test(form.newPassword), form.newPassword.length >= 12].filter(Boolean).length;
  const strength = !form.newPassword ? null : score <= 2 ? ['Weak', 'bg-[#F04438]', 'text-[#B42318]'] : score <= 3 ? ['Fair', 'bg-[#F79009]', 'text-[#B54708]'] : score === 4 ? ['Good', 'bg-primary', 'text-primary-700'] : ['Strong', 'bg-[#16A34A]', 'text-[#067647]'];
  const save = useMutation({
    mutationFn: () => api.post('/auth/change-password', {
      currentPassword: form.currentPassword,
      newPassword: form.newPassword,
      refreshToken: tokenStore.getRefreshToken() || undefined,
    }),
    onSuccess: (response) => {
      toast.success(response.data.message);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <Panel title="Change Password" subtitle="Other devices are signed out after a change" icon={KeyRound} tint="bg-[#EEF4FF] text-[#3538CD]">
      <form className="grid gap-6 lg:grid-cols-[1fr_260px]" onSubmit={(event) => { event.preventDefault(); if (ready) save.mutate(); }}>
        <div className="space-y-4">
          <PasswordField label="Current password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />
          <div className="h-px bg-[#EAECF0]" />
          <PasswordField label="New password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} />
          <div>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3, 4].map((index) => (
                <span key={index} className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EAECF0]">
                  <span className={`block h-full rounded-full transition-all duration-500 ${strength?.[1] || ''}`} style={{ width: index < score ? '100%' : '0%' }} />
                </span>
              ))}
            </div>
            <p className={`mt-1.5 h-4 text-xs font-semibold ${strength?.[2] || 'text-[#98A2B3]'}`}>{strength ? `${strength[0]} password` : 'Use letters, numbers and a symbol for a strong password'}</p>
          </div>
          <PasswordField label="Confirm new password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} />
          <button className={`${buttonClass} inline-flex h-10 items-center gap-2 py-0`} disabled={!ready || save.isPending}>
            {save.isPending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <KeyRound size={15} />}
            {save.isPending ? 'Updating…' : 'Update password'}
          </button>
        </div>
        <div className="h-fit rounded-2xl bg-[#F9FAFB] p-5">
          <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-[#667085]">Password must have</div>
          <ul className="space-y-2.5 text-sm">
            {rules.map(([label, passed]) => (
              <li key={label} className={`flex items-center gap-2.5 transition-colors duration-300 ${passed ? 'text-[#067647]' : 'text-[#667085]'}`}>
                <span className={`grid h-5 w-5 place-items-center rounded-full transition-all duration-300 ${passed ? 'scale-110 bg-[#DCFAE6]' : 'bg-[#EAECF0]'}`}>
                  {passed ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
      </form>
    </Panel>
  );
}

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, phone: user.phone || '' });
  const changed = form.firstName !== user.firstName || form.lastName !== user.lastName || form.phone !== (user.phone || '');
  const save = useMutation({
    mutationFn: () => api.patch('/auth/me', form),
    onSuccess: (response) => {
      updateUser({ ...user, ...response.data.data, phone: form.phone });
      toast.success('Profile saved');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const initials = `${form.firstName?.[0] || ''}${form.lastName?.[0] || ''}`.toUpperCase();

  return (
    <section className="space-y-5">
      <Breadcrumb items={[['Dashboard', '/app'], ['My Profile']]} />
      <div className="panel-in space-y-5">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-sidebar to-sidebar-soft p-6 text-white">
          <span className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/5" />
          <span className="absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-primary/20" />
          <div className="relative flex flex-wrap items-center gap-5">
            <span className="grid h-20 w-20 place-items-center rounded-2xl bg-primary text-2xl font-bold shadow-[0_10px_24px_-10px_rgba(37,99,235,1)] ring-4 ring-white/10">{initials}</span>
            <div className="flex-1">
              <h1 className="text-2xl font-bold">{form.firstName} {form.lastName}</h1>
              <p className="mt-1 text-sm text-white/70">{user.email}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold capitalize">{user.role?.replace('-', ' ')}</span>
                {user.school?.name && <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">{user.school.name}</span>}
              </div>
            </div>
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/20"
              onClick={() => navigate(user.role === 'admin' ? '/app/master-settings/change-password' : '/app/settings')}
            >
              <KeyRound size={15} /> Change password
            </button>
          </div>
        </div>
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Panel title="Personal details" subtitle="Shown to staff and on school records" icon={UserRound} tint="bg-[#ECFDF3] text-[#067647]">
            <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
              <label className="block text-sm"><span className="mb-1.5 block font-medium">First name</span><input className={fieldClass} required value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium">Last name</span><input className={fieldClass} required value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium">Phone</span><input className={fieldClass} inputMode="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="10-digit mobile" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium">Email</span><input className={`${fieldClass} bg-[#F9FAFB] text-[#667085]`} value={user.email} disabled /></label>
              <div className="flex items-center gap-3 md:col-span-2">
                <button className={`${buttonClass} inline-flex h-10 items-center gap-2 py-0`} disabled={!changed || save.isPending}>
                  {save.isPending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <CheckCircle2 size={15} />} Save changes
                </button>
                {changed && <span className="text-xs font-medium text-[#B54708]">Unsaved changes</span>}
              </div>
            </form>
          </Panel>
          <Panel title="Account" icon={UserRound} tint="bg-[#EAF2FF] text-primary">
            <dl className="space-y-3 text-sm">
              {[
                ['Role', user.role?.replace('-', ' ')],
                ['School', user.school?.name || 'Platform'],
                ['School code', user.school?.code],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-[#667085]">{label}</dt>
                  <dd className="text-right font-medium capitalize text-[#101828]">{value || '—'}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>
    </section>
  );
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const NOTIFICATION_POLL_MS = 1500;

const STUDENT_REQUIRED = [
  'admission_no', 'firstName', 'lastName', 'gender', 'dob', 'nationality', 'phone', 'address',
  'blood_group', 'admission_category', 'admission_type', 'aadhaar_no',
];
const STAFF_REQUIRED = [
  'employee_no', 'firstName', 'designation', 'gender', 'dob', 'phone', 'qualification',
  'experience_years', 'joined_on', 'address', 'status', 'monthly_salary', 'aadhaar',
];

function errorText(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') return errorText(value.message || value.error || value.detail);
  return '';
}

function rowMessages(row) {
  if (Array.isArray(row?.errors) && row.errors.length) return row.errors.map(errorText).filter(Boolean);
  const single = errorText(row?.error);
  if (single) return [single];
  if (row?.valid === false) return ['This row was rejected'];
  return [];
}

function problemLines(summary, limit = 6) {
  const lines = [];
  for (const row of summary?.rows || []) {
    for (const message of rowMessages(row)) lines.push(`Row ${row.row}: ${message}`);
  }
  if (lines.length <= limit) return lines;
  return [...lines.slice(0, limit), `${lines.length - limit} more error(s) are listed in the table.`];
}

function readImportError(error) {
  const payload = error?.response?.data;
  const data = payload && typeof payload === 'object' ? payload : {};
  const details = data.details;
  const message = typeof data.message === 'string' && data.message.trim()
    ? data.message.trim()
    : (typeof payload === 'string' && payload.trim() ? payload.trim() : errorMessage(error));
  const rowSummary = (value) => (value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.rows) ? value : null);
  const summary = rowSummary(details) || rowSummary(data);
  const extra = [];
  if (Array.isArray(details)) extra.push(...details.map(errorText).filter(Boolean));
  else if (typeof details === 'string' && details.trim()) extra.push(details.trim());
  else if (details && typeof details === 'object' && !summary) {
    if (Array.isArray(details.errors)) extra.push(...details.errors.map(errorText).filter(Boolean));
    else if (typeof details.message === 'string' && details.message.trim()) extra.push(details.message.trim());
  }
  const counted = summary ? summary.rows.filter((row) => rowMessages(row).length).length : 0;
  const invalidCount = summary ? Math.max(Number(summary.invalid) || 0, counted) : 0;
  const blocked = invalidCount > 0 || /nothing was saved/i.test(message);
  return { message, summary, extra, blocked };
}

function failureNotice(failure, blockedTitle, plainTitle) {
  const fromRows = failure.summary ? problemLines(failure.summary) : [];
  return {
    tone: 'error',
    title: failure.blocked ? blockedTitle : plainTitle,
    message: failure.message,
    extra: [...fromRows, ...failure.extra.filter((line) => !fromRows.includes(line))],
  };
}

function UploadNotice({ notice }) {
  if (!notice) return null;
  const error = notice.tone === 'error';
  return (
    <div role={error ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm ${error ? 'bg-[#FDECEC] text-[#B42318]' : 'bg-[#E7F8EF] text-[#067647]'}`}>
      <div className="flex items-start gap-2 font-semibold">
        {error ? <XCircle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0" />}
        <span>{notice.title}</span>
      </div>
      {notice.message && <p className="mt-1 whitespace-pre-wrap pl-6">{notice.message}</p>}
      {notice.extra?.length > 0 && (
        <ul className="mt-2 max-h-40 space-y-1 overflow-auto pl-6">
          {notice.extra.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
        </ul>
      )}
    </div>
  );
}

const UPLOADS = {
  student: {
    base: '/students/import',
    file: 'student-upload',
    title: 'Student Bulk Upload',
    subtitle: 'Add many students at once from a CSV file',
    icon: FileSpreadsheet,
    tint: 'bg-[#ECFDF3] text-[#067647]',
    required: `${STUDENT_REQUIRED.join(', ')}, class_name, section_name`,
    noun: 'student',
    table: 'students',
    idLabel: 'Admission No',
    id: (row, saved) => saved?.admissionNo || row.admissionNo,
    placeLabel: 'Class',
    place: (row) => row.classLabel || <span className="text-[#98A2B3]">Not assigned</span>,
    linkedLabel: 'link the class and parent',
    storedIn: { Student: 'students table', Enrollment: 'enrollments table', Parent: 'parents table' },
    refresh: ['students', 'dashboard'],
    guide: [
      ['Start from the template', 'Download the empty template, or the sample filled template. Keep the header row. The template uses snake_case. camelCase headers such as firstName and lastName are also accepted.'],
      ['Required on every row', `${STUDENT_REQUIRED.join(', ')}, plus class_name and section_name. firstName and lastName also accept first_name and last_name. aadhaar_no also accepts aadhaar or adhar.`],
      ['Use the allowed values', 'gender: Male / Female / Other. Dates as YYYY-MM-DD or DD-MM-YYYY. Phone is a 10-digit mobile. Category, religion, community, admission type and status must match the lists below.'],
      ['Class and section', 'class_name and section_name are required on every row. class and section are also accepted. Both must already exist, for example Class 8 and A. If either name is missing or wrong, the whole file is rejected and nothing is saved.'],
      ['Parent login', 'guardian_name and guardian_email link a parent. The same email can be used for siblings. An email that already belongs to a teacher, or to another school, blocks the file.'],
      ['All or nothing', 'Check the file first. If any row has an error, import saves nothing. The errors stay on this page, and an in-app notification is raised. Fix the file and upload it again.'],
    ],
  },
  staff: {
    base: '/staff/import',
    file: 'staff-upload',
    title: 'Staff Bulk Upload',
    subtitle: 'Add teaching and non-teaching staff at once from a CSV file',
    icon: Users,
    tint: 'bg-[#F4F3FF] text-[#5925DC]',
    required: STAFF_REQUIRED.join(', '),
    noun: 'staff member',
    table: 'staff',
    idLabel: 'Employee No',
    id: (row, saved) => saved?.employeeNo || row.employeeNo,
    placeLabel: 'Department',
    place: (row) => (row.department
      ? <span>{row.department}{row.newDepartment && <span className="ml-1.5 rounded-full bg-[#F4F3FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#5925DC]">new</span>}</span>
      : <span className="text-[#98A2B3]">Not assigned</span>),
    linkedLabel: 'link the department',
    storedIn: { Staff: 'staff table', Department: 'departments table' },
    refresh: ['staff', 'departments', 'dashboard'],
    guide: [
      ['Start from the template', 'Download the empty template, or the sample filled template. Keep the header row. The template uses snake_case. camelCase headers such as firstName are also accepted.'],
      ['Required on every row', `${STAFF_REQUIRED.join(', ')}. firstName also accepts first_name. aadhaar also accepts aadhaar_no or adhar.`],
      ['Use the allowed values', 'status: active / inactive. employment_type: Full-time / Part-time / Contract / Visiting. staff_category: Teaching / Non-teaching. Dates as YYYY-MM-DD or DD-MM-YYYY. Phone is a 10-digit mobile.'],
      ['Department by name', 'Type the department name in department_name. A name that does not exist yet is created during import, so check spelling first.'],
      ['Login is optional', 'Fill email to create a teacher login. The one-time password is shown once after a successful import and is not saved in the notification. Leave email blank when the person should not sign in.'],
      ['All or nothing', 'Check the file first. If any row has an error, including a duplicate employee number, Aadhaar or email, import saves nothing. The errors stay on this page, and an in-app notification is raised.'],
    ],
  },
};

function columnRequired(kind, field) {
  if (field?.required) return true;
  return kind === 'student' && ['className', 'sectionName', 'class', 'section', 'class_name', 'section_name'].includes(field?.key);
}

export function BulkUploadSettings({ kind }) {
  const config = UPLOADS[kind];
  const queryClient = useQueryClient();
  const input = useRef(null);
  const notificationPoll = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState(null);
  const fields = useQuery({
    queryKey: ['import-fields', kind],
    queryFn: async () => (await api.get(`${config.base}/fields`)).data.data,
  });
  const requiredHeaders = (fields.data || []).filter((field) => columnRequired(kind, field)).map((field) => field.header || field.key);
  const classListed = requiredHeaders.some((header) => /class|section/i.test(String(header)));
  const requiredLine = requiredHeaders.length
    ? `${requiredHeaders.join(', ')}${kind === 'student' && !classListed ? ', class_name, section_name' : ''}`
    : config.required;

  useEffect(() => () => {
    if (notificationPoll.current) window.clearTimeout(notificationPoll.current);
  }, []);

  function refreshNotifications() {
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
    };
    refresh();
    if (notificationPoll.current) window.clearTimeout(notificationPoll.current);
    notificationPoll.current = window.setTimeout(refresh, NOTIFICATION_POLL_MS);
  }

  const upload = (path) => {
    const body = new FormData();
    body.append('file', file);
    return api.post(path, body);
  };

  const template = useMutation({
    mutationFn: async () => (await api.get(`${config.base}/template`, { responseType: 'blob' })).data,
    onSuccess: (blob) => saveBlob(blob, `${config.file}-template.csv`),
    onError: () => {
      const message = 'Could not download the template';
      setNotice({ tone: 'error', title: message, message: 'Try again in a moment. The column guide below still lists every required field.' });
      toast.error(message);
    },
  });
  const sample = useMutation({
    mutationFn: async () => (await api.get(`${config.base}/sample`, { responseType: 'blob' })).data,
    onSuccess: (blob) => saveBlob(blob, `${config.file}-sample.csv`),
    onError: () => {
      const message = 'Could not download the sample';
      setNotice({ tone: 'error', title: message, message: 'Try again in a moment. The column guide below still lists every required field.' });
      toast.error(message);
    },
  });
  const check = useMutation({
    mutationFn: () => upload(`${config.base}/preview`),
    onSuccess: (response) => {
      const data = response.data?.data || {};
      setResult(null);
      if (!Number(data.total)) {
        setPreview(null);
        setNotice({
          tone: 'error',
          title: 'Could not check the file',
          message: response.data?.message && response.data.message !== 'File checked'
            ? response.data.message
            : 'The file has no rows to import.',
        });
        return;
      }
      setPreview(data);
      if (Number(data.invalid) > 0) {
        setNotice(failureNotice({
          message: `${data.invalid} of ${data.total} rows need fixing. Nothing will be saved until every row is valid.`,
          summary: data,
          extra: [],
          blocked: true,
        }, 'File blocked — nothing will be saved', 'File needs fixing'));
        return;
      }
      setNotice({
        tone: 'success',
        title: 'File checked',
        message: response.data?.message && response.data.message !== 'File checked'
          ? response.data.message
          : `All ${data.valid || 0} rows are ready to import.`,
      });
    },
    onError: (error) => {
      const failure = readImportError(error);
      setPreview(failure.summary);
      setResult(null);
      setNotice(failureNotice(failure, 'Check blocked — nothing will be saved', 'Could not check the file'));
      toast.error(failure.message);
    },
  });
  const run = useMutation({
    mutationFn: () => upload(config.base),
    onSuccess: (response) => {
      const data = response.data?.data || {};
      const message = response.data?.message || 'Import saved.';
      setResult(data);
      setPreview(null);
      setNotice({ tone: 'success', title: 'Import saved', message });
      toast.success(message);
      config.refresh.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      refreshNotifications();
    },
    onError: (error) => {
      const failure = readImportError(error);
      if (failure.summary) setPreview(failure.summary);
      setResult(null);
      setNotice(failureNotice(failure, 'Import blocked — nothing was saved', 'Import failed'));
      toast.error(failure.message);
      refreshNotifications();
    },
  });

  function choose(next) {
    setFile(next || null);
    setPreview(null);
    setResult(null);
    setNotice(null);
  }

  function reset() {
    choose(null);
    if (input.current) input.current.value = '';
  }

  const rows = result?.rows || preview?.rows || [];

  return (
    <div className="space-y-5">
      <Panel title={config.title} subtitle={config.subtitle} icon={config.icon} tint={config.tint}>
        <ol className="mb-5 grid gap-2 sm:grid-cols-3">
          {[['1', 'Download template', true], ['2', 'Fill and upload', Boolean(file)], ['3', 'Check and import', Boolean(preview || result)]].map(([number, label, done]) => (
            <li key={number} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors duration-300 ${done ? 'border-[#ABEFC6] bg-[#F6FEF9] text-[#067647]' : 'border-[#EAECF0] text-[#667085]'}`}>
              <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold transition-colors duration-300 ${done ? 'bg-[#16A34A] text-white' : 'bg-[#F2F4F7]'}`}>{done && number !== '1' ? <CheckCircle2 size={14} /> : number}</span>
              <span className="font-medium">{label}</span>
            </li>
          ))}
        </ol>
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#EFF8FF] to-[#F5FAFF] p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-primary shadow-sm"><Download size={20} /></span>
              <div>
                <div className="font-semibold text-[#101828]">CSV template for school staff</div>
                <p className="mt-0.5 text-sm text-[#667085]">Required on every row: {config.required}. The file is saved only when every row is valid.</p>
                {requiredHeaders.length > 0 && requiredHeaders.join(', ') !== config.required && (
                  <p className="mt-1 text-xs text-[#475467]">Headers in the downloaded template: {requiredLine}.</p>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={`${outlineButton} transition hover:-translate-y-0.5 hover:shadow-sm`} disabled={template.isPending} onClick={() => template.mutate()}>
                <Download size={15} /> {template.isPending ? 'Preparing…' : 'Empty template'}
              </button>
              <button type="button" className={`${outlineButton} transition hover:-translate-y-0.5 hover:shadow-sm`} disabled={sample.isPending} onClick={() => sample.mutate()}>
                <FileSpreadsheet size={15} /> {sample.isPending ? 'Preparing…' : 'Sample filled template'}
              </button>
            </div>
          </div>
          <div>
            <label
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files?.[0]); }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-5 py-7 text-center transition-all duration-200 ${dragging ? 'drop-zone-active scale-[1.01] border-primary bg-[#EFF8FF]' : file ? 'border-[#86EFAC] bg-[#F6FEF9]' : 'border-[#D0D5DD] bg-white hover:border-[#93C5FD] hover:bg-[#F9FBFF]'}`}
            >
              <span className={`grid h-12 w-12 place-items-center rounded-full transition-all duration-300 ${file ? 'bg-[#DCFAE6] text-[#16A34A]' : 'bg-[#F2F4F7] text-[#475467]'} ${dragging ? '-translate-y-1' : ''}`}>
                {file ? <CheckCircle2 size={22} /> : <Upload size={22} />}
              </span>
              {file ? (
                <>
                  <span className="max-w-full truncate text-sm font-semibold text-[#101828]">{file.name}</span>
                  <span className="text-xs text-[#667085]">{(file.size / 1024).toFixed(1)} KB · click to choose another file</span>
                </>
              ) : (
                <>
                  <span className="text-sm font-semibold text-[#101828]">{dragging ? 'Drop the CSV here' : 'Drag & drop your CSV here'}</span>
                  <span className="text-xs text-[#667085]">or <span className="font-semibold text-primary">browse</span> · .csv up to 2 MB</span>
                </>
              )}
              <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => choose(event.target.files?.[0])} />
            </label>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className={outlineButton} disabled={!file || check.isPending} onClick={() => check.mutate()}>
                {check.isPending ? 'Checking…' : 'Check file'}
              </button>
              <button
                type="button"
                className={`${buttonClass} inline-flex h-10 items-center gap-2 py-0`}
                disabled={!preview || preview.invalid > 0 || !preview.valid || run.isPending}
                onClick={() => run.mutate()}
              >
                <Upload size={15} /> {run.isPending ? 'Importing…' : `Import ${preview?.valid || 0} rows`}
              </button>
              {(file || result) && <button type="button" className="text-sm font-medium text-[#667085] hover:text-[#172033]" onClick={reset}>Clear</button>}
            </div>
          </div>
        </div>

        {(notice || preview || result) && (
          <div className="mt-5 space-y-3">
            <UploadNotice notice={notice} />
            {(preview || result) && (
            <div className="flex flex-wrap gap-3 text-sm">
              <span className="rounded-full bg-[#F2F4F7] px-3 py-1 font-medium">{(result || preview).total} rows</span>
              <span className="rounded-full bg-[#E7F8EF] px-3 py-1 font-medium text-[#16A34A]">{result ? `${result.created?.length || 0} imported` : `${preview.valid ?? 0} ${Number(preview.invalid) > 0 ? 'would pass' : 'ready'}`}</span>
              {(result || preview).invalid > 0 && <span className="rounded-full bg-[#FDECEC] px-3 py-1 font-medium text-[#B42318]">{(result || preview).invalid} need fixing — nothing is saved until all rows pass</span>}
              {(result || preview).unknownColumns?.length > 0 && (
                <span className="rounded-full bg-[#FFF4E5] px-3 py-1 font-medium text-[#B54708]">Ignored columns: {(result || preview).unknownColumns.join(', ')}</span>
              )}
            </div>
            )}
            {result?.created?.some((row) => row.temporaryPassword) && (
              <p className="rounded-xl bg-[#FFFAEB] px-4 py-3 text-sm text-[#B54708]">Copy the one-time passwords now. They are not stored and will not be shown again. Ask each teacher to change theirs after signing in.</p>
            )}
            {(preview || result) && <div className="max-h-96 overflow-auto rounded-xl border border-[#E4E7EC]">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="sticky top-0">
                  <tr className="bg-primary text-left text-xs font-semibold uppercase tracking-wide text-white">
                    <th className="px-4 py-3">Row</th>
                    <th className="px-4 py-3 capitalize">{config.noun}</th>
                    <th className="px-4 py-3">{config.idLabel}</th>
                    <th className="px-4 py-3">{config.placeLabel}</th>
                    <th className="px-4 py-3">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => {
                    const saved = result?.created?.find((item) => item.row === row.row);
                    const messages = rowMessages(row);
                    return (
                      <tr key={row.row ?? index} className="border-t border-[#E4E7EC] align-top">
                        <td className="px-4 py-3 text-[#667085]">{row.row}</td>
                        <td className="px-4 py-3 font-medium">{row.name}</td>
                        <td className="px-4 py-3">{config.id(row, saved)}</td>
                        <td className="px-4 py-3">{config.place(row)}</td>
                        <td className="px-4 py-3">
                          {messages.length === 0
                            ? (
                              <span className="inline-flex flex-col gap-1 text-[#16A34A]">
                                <span className="inline-flex items-center gap-1"><CheckCircle2 size={14} /> {saved ? 'Imported' : 'Ready'}</span>
                                {saved?.temporaryPassword && <span className="font-mono text-xs text-[#101828]">One-time password: {saved.temporaryPassword}</span>}
                              </span>
                            )
                            : (
                              <ul className="space-y-0.5 text-[#B42318]">
                                {messages.map((message, messageIndex) => <li key={`${messageIndex}-${message}`} className="flex gap-1"><XCircle size={14} className="mt-0.5 shrink-0" /> {message}</li>)}
                              </ul>
                            )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>}
          </div>
        )}
      </Panel>

      <Panel title="How school staff fill the template" subtitle="Follow these steps to avoid errors when uploading" icon={CheckCircle2} tint="bg-[#EAF2FF] text-primary">
        <ol className="grid gap-3 md:grid-cols-2">
          {config.guide.map(([title, text], index) => (
            <li key={title} className="flex gap-3 rounded-xl border border-[#EAECF0] p-4">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-white">{index + 1}</span>
              <div>
                <div className="text-sm font-semibold text-[#101828]">{title}</div>
                <p className="mt-0.5 text-sm text-[#667085]">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-xl bg-[#FFFAEB] px-4 py-3 text-sm text-[#B54708]">The sample rows are examples only. Replace them with your real {config.table === 'staff' ? 'staff' : 'students'} before uploading, otherwise they will be imported as new records.</p>
      </Panel>

      <Panel
        title="Template columns"
        subtitle={`${(fields.data || []).filter((field) => field.group !== 'linked').length} columns match the ${config.table} table exactly · ${(fields.data || []).filter((field) => field.group === 'linked').length} ${config.linkedLabel}`}
        icon={FileSpreadsheet}
        tint="bg-[#F2F4F7] text-[#475467]"
      >
        {fields.isError && (
          <p role="alert" className="mb-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm text-[#B42318]">
            Could not load the column list. {errorMessage(fields.error)} Required columns are still listed in the guide above.
          </p>
        )}
        <div className="overflow-auto rounded-xl border border-[#E4E7EC]">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="bg-[#F7F9FC] text-left text-xs font-semibold uppercase tracking-wide text-[#667085]">
                <th className="px-4 py-3">Column</th>
                <th className="px-4 py-3">Saved to</th>
                <th className="px-4 py-3">Required</th>
                <th className="px-4 py-3">Format</th>
                <th className="px-4 py-3">Example</th>
              </tr>
            </thead>
            <tbody>
              {(fields.data || []).map((field, index, list) => (
                <tr key={field.key} className={`border-t ${field.group === 'linked' && list[index - 1]?.group !== 'linked' ? 'border-t-2 border-[#D0D5DD]' : 'border-[#E4E7EC]'}`}>
                  <td className="px-4 py-2.5">
                    <div className="font-mono text-xs">{field.header || field.key}</div>
                    {field.header && field.header !== field.key && <div className="text-[11px] text-[#98A2B3]">also {field.key}</div>}
                    {field.aliases?.length > 0 && <div className="text-[11px] text-[#98A2B3]">or {field.aliases.join(', ')}</div>}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${field.group !== 'linked' ? 'bg-[#EAF2FF] text-primary' : 'bg-[#F4F3FF] text-[#5925DC]'}`}>{config.storedIn[field.storedIn] || field.storedIn}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    {columnRequired(kind, field)
                      ? <span className="rounded-full bg-[#FDECEC] px-2 py-0.5 text-xs font-semibold text-[#B42318]">Required</span>
                      : <span className="text-xs text-[#98A2B3]">Optional</span>}
                  </td>
                  <td className="px-4 py-2.5 text-[#475467]">{field.format}</td>
                  <td className="px-4 py-2.5 text-[#667085]">{field.example}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export function SettingsPage() {
  return (
    <section className="space-y-5">
      <Breadcrumb items={[['Dashboard', '/app'], ['Change Password']]} />
      <div>
        <h1 className="text-[28px] font-bold tracking-tight">Change Password</h1>
        <p className="mt-1 text-sm text-[#667085]">Keep your account secure. Other devices are signed out after a change.</p>
      </div>
      <div className="panel-in min-w-0">
        <PasswordSettings />
      </div>
    </section>
  );
}
