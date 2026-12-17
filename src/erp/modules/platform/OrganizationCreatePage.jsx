import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { api } from '../../api';
import { Button, Card, inputClasses } from '../../components/ui';
import { ConsoleHeader } from './ui';
import { usePlatformMutation } from './components';
import { PlatformOnly } from '../school-organization/guards';

const field = inputClasses(false);

export function OrganizationCreatePage() {
  return (
    <PlatformOnly>
      <CreateBody />
    </PlatformOnly>
  );
}

function CreateBody() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', code: '', status: 'active' });
  const create = usePlatformMutation(
    () => api.post('/platform/organizations', {
      name: form.name.trim(),
      ...(form.code.trim() ? { code: form.code.trim() } : {}),
      status: form.status,
    }),
    {
      success: 'Organization created',
      onSuccess: (data) => {
        const id = data?.data?.id;
        navigate(id ? `/app/organizations/${id}` : '/app/organizations');
      },
    },
  );

  return (
    <section className="min-w-0 space-y-4">
      <ConsoleHeader
        icon={Building2}
        title="Create organization"
        subtitle="Creates an empty organization. Schools are attached separately or created after a request is approved."
        crumbs={[{ label: 'Organizations', to: '/app/organizations' }, { label: 'Create' }]}
      />
      <Card>
        <form className="grid max-w-xl gap-3" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
          <label className="block text-sm"><span className="mb-1 block font-medium">Name *</span><input className={field} required minLength={2} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium">Code</span><input className={field} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /><span className="mt-1 block text-xs text-ink-muted">Optional. Letters, digits, hyphen or underscore.</span></label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Status</span>
            <select className={field} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </label>
          <p className="text-xs text-ink-muted">After creation, onboard a standalone school or additional schools from the organization profile. An initial School Super Admin can be created there.</p>
          <div className="flex gap-2">
            <Button type="submit" loading={create.isPending}>Create organization</Button>
            <Link to="/app/organizations" className="inline-flex h-10 items-center px-3 text-sm font-semibold text-primary">Cancel</Link>
          </div>
        </form>
      </Card>
    </section>
  );
}
