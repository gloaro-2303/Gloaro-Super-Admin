import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2, Upload } from 'lucide-react';
import { api, errorMessage, fileUrl } from '../../../api';
import { Button, Card } from '../../../components/ui';
import { BOARDS, errorCode, usePlatformAccess } from '../lib';
import {
  Field, PrivilegedActionDialog, inputCls, usePlatformMutation,
} from '../components';

const EDITABLE = ['name', 'registrationNo', 'email', 'phone', 'board', 'academicYearLabel', 'website', 'logoUrl', 'address', 'country', 'state', 'city', 'contactPerson', 'contactPhone', 'contactEmail'];

/** PATCH body: only fields that changed (empty string clears an optional field). */
export function schoolDiff(form, school) {
  const body = {};
  for (const k of EDITABLE) {
    const next = (form[k] ?? '').toString().trim();
    const prev = (school[k] ?? '').toString();
    if (next !== prev) body[k] = next === '' ? null : next;
  }
  return body;
}

const LABELS = {
  name: 'School name', registrationNo: 'Registration number', email: 'School email', phone: 'Mobile number', board: 'Board', academicYearLabel: 'Academic year',
  website: 'Website', logoUrl: 'Logo URL', address: 'Address', country: 'Country', state: 'State', city: 'City', contactPerson: 'Contact person', contactPhone: 'Contact phone', contactEmail: 'Contact email',
};

/** Edit school information and the delete safeguard (soft delete, typed confirmation). */
export function SettingsTab({ school }) {
  const { can } = usePlatformAccess();
  const navigate = useNavigate();
  const [form, setForm] = useState({});
  const [deleting, setDeleting] = useState(false);
  const [force, setForce] = useState(false);
  useEffect(() => { setForm(Object.fromEntries(EDITABLE.map((k) => [k, school[k] ?? '']))); }, [school]);

  const save = usePlatformMutation(
    () => api.patch(`/platform/schools/${school.id}`, schoolDiff(form, school)),
    { success: 'School updated' },
  );
  const remove = usePlatformMutation(
    ({ reason, typed, mfaCode }) => api.delete(`/platform/schools/${school.id}`, {
      data: {
        reason, confirm: true, confirmCode: typed, ...(force ? { force: true } : {}), ...(mfaCode ? { mfaCode } : {}),
      },
    }),
    { success: 'School deleted', onSuccess: () => navigate('/app/schools'), onError: () => true },
  );
  const logo = usePlatformMutation(
    (file) => {
      const body = new FormData();
      body.append('logo', file);
      return api.post(`/platform/schools/${school.id}/logo`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    { success: 'Logo uploaded' },
  );
  const canDelete = ['suspended', 'blocked'].includes(school.status);

  const diff = schoolDiff(form, school);

  return (
    <div className="space-y-4">
      <Card title="School information">
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          {EDITABLE.map((k) => (
            <Field key={k} label={LABELS[k]} className={k === 'address' ? 'md:col-span-2' : undefined}>
              {k === 'board' ? (
                <select className={inputCls} value={form.board || ''} onChange={(e) => setForm({ ...form, board: e.target.value })}>
                  {[...new Set([...BOARDS, school.board].filter(Boolean))].map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              ) : (
                <input className={inputCls} value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              )}
            </Field>
          ))}
          <div className="md:col-span-2">
            <Button type="submit" loading={save.isPending} disabled={Object.keys(diff).length === 0 || !can('schools.manage')}>Save changes</Button>
          </div>
        </form>
        <p className="mt-2 text-xs text-ink-muted">School code cannot be changed after creation.</p>
      </Card>

      <Card title="School logo">
        <div className="flex flex-wrap items-center gap-4">
          {school.logoUrl
            ? <img src={fileUrl(school.logoUrl)} alt={`${school.name} logo`} className="h-16 w-16 rounded-lg border border-line object-contain" />
            : <span className="grid h-16 w-16 place-items-center rounded-lg border border-dashed border-line text-xs text-ink-muted">No logo</span>}
          <label className="cursor-pointer">
            <span className="inline-flex items-center gap-2 rounded-btn border border-line-strong bg-white px-3 py-2 text-sm hover:bg-surface-subtle"><Upload size={14} /> {logo.isPending ? 'Uploading…' : 'Upload logo'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="sr-only"
              disabled={logo.isPending}
              onChange={(e) => { const file = e.target.files?.[0]; if (file) logo.mutate(file); e.target.value = ''; }}
            />
          </label>
          <span className="text-xs text-ink-muted">PNG, JPG, WebP or SVG.</span>
        </div>
      </Card>

      <Card title="Danger zone" className="border-danger/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-medium text-ink-strong">Delete this school</p>
            <p className="text-ink-muted">Soft delete: the school is blocked and hidden, every session ends, and all data plus the audit trail are kept.</p>
            {!canDelete && <p className="mt-1 text-xs text-warning-700">Suspend the school first — only a suspended or blocked school can be deleted.</p>}
          </div>
          <Button variant="danger" disabled={!canDelete || !can('schools.delete')} onClick={() => { setForce(false); setDeleting(true); }}><Trash2 size={14} /> Delete school</Button>
        </div>
      </Card>

      <PrivilegedActionDialog
        open={deleting}
        title={`Delete ${school.name}?`}
        message="All users are signed out immediately and the school is blocked. Data is retained."
        confirmLabel="Delete school"
        typeToConfirm={school.code}
        onClose={() => setDeleting(false)}
        onConfirm={async (args) => {
          try {
            await remove.mutateAsync(args);
          } catch (err) {
            if (errorCode(err) === 'SCHOOL_HAS_ACTIVE_SUBSCRIPTION' && !force) {
              setForce(true);
              throw Object.assign(new Error('active'), { response: { data: { message: `${errorMessage(err)} Tick "delete anyway" to continue.` } } });
            }
            throw err;
          }
        }}
      >
        {force && (
          <label className="flex items-center gap-2 text-sm text-danger-700">
            <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> Delete anyway (the school has an active subscription)
          </label>
        )}
      </PrivilegedActionDialog>
    </div>
  );
}
