import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image as ImageIcon, LifeBuoy, Palette, Type } from 'lucide-react';
import { api, errorMessage } from '../../api';
import { Button, Spinner, useNotify } from '../../components/ui';
import { usePlatformQuery } from './lib';
import { ConsoleHeader, Section } from './ui';

const inputClass = 'w-full rounded-btn border border-line bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';
const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const safeColor = (value, fallback) => (HEX.test(String(value || '').trim()) ? String(value).trim() : fallback);

function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block space-y-1 text-sm ${className}`}>
      <span className="font-medium text-ink-strong">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

function ColorField({ label, value, onChange, fallback }) {
  const shown = safeColor(value, fallback);
  const invalid = Boolean(value) && !HEX.test(String(value).trim());
  return (
    <Field label={label} hint={invalid ? 'Use a hex value such as #2563EB' : undefined}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={shown.length === 4 ? `#${[...shown.slice(1)].map((c) => c + c).join('')}` : shown}
          onChange={(event) => onChange({ target: { value: event.target.value.toUpperCase() } })}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-btn border border-line bg-white p-1"
        />
        <input className={`${inputClass} ${invalid ? 'border-danger' : ''}`} value={value || ''} onChange={onChange} placeholder={fallback} />
      </div>
    </Field>
  );
}

/** Live mock of how the brand would look: sidebar, header band and a primary button. */
function BrandPreview({ form }) {
  const primary = safeColor(form.primaryColor, '#2563EB');
  const secondary = safeColor(form.secondaryColor, '#0F172A');
  const name = form.productName || 'Your product';
  return (
    <div className="overflow-hidden rounded-card border border-line bg-white shadow-card" aria-label="Live brand preview">
      <div className="border-b border-line-soft px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-strong">Live preview</h2>
        <p className="text-xs text-ink-muted">Updates as you type. Nothing is applied until the theme is wired to these records.</p>
      </div>
      <div className="flex h-72">
        <div className="w-36 shrink-0 p-3 text-white" style={{ background: secondary }}>
          <div className="flex items-center gap-2">
            {form.logoUrl
              ? <img src={form.logoUrl} alt="" className="h-7 w-7 rounded-md bg-white object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              : <span className="grid h-7 w-7 place-items-center rounded-md bg-white/20 text-xs font-bold">{name[0]?.toUpperCase()}</span>}
            <span className="truncate text-xs font-semibold">{name}</span>
          </div>
          <div className="mt-4 space-y-1.5 text-[11px]">
            <div className="rounded-md px-2 py-1.5 font-medium" style={{ background: primary }}>Dashboard</div>
            {['Schools', 'Plans', 'Payments', 'Reports'].map((item) => <div key={item} className="px-2 py-1.5 text-white/70">{item}</div>)}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col bg-[#F7F9FC]">
          <div className="px-4 py-3 text-white" style={{ background: `linear-gradient(135deg, ${secondary}, ${primary})` }}>
            <p className="text-sm font-bold">{name}</p>
            <p className="truncate text-[11px] text-white/80">{form.tagline || 'Your tagline appears here'}</p>
          </div>
          <div className="flex-1 space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2">
              {['Card title', 'Card title'].map((label, i) => (
                <div key={i} className="rounded-lg border border-line bg-white p-2.5">
                  <p className="text-[10px] uppercase text-ink-muted">{label}</p>
                  <p className="text-base font-bold" style={{ color: primary }}>0,000</p>
                </div>
              ))}
            </div>
            <button type="button" tabIndex={-1} className="rounded-md px-3 py-1.5 text-xs font-semibold text-white" style={{ background: primary }}>Primary action</button>
            <button type="button" tabIndex={-1} className="ml-2 rounded-md border px-3 py-1.5 text-xs font-semibold" style={{ borderColor: primary, color: primary }}>Secondary</button>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line-soft bg-surface-sunken px-4 py-2.5 text-xs text-ink-muted">
        <span>{form.supportEmail || 'support email not set'}</span>
        <span>{form.supportPhone || 'support phone not set'}</span>
      </div>
    </div>
  );
}

export function AppearancePage() {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const query = usePlatformQuery('appearance', '/platform/appearance');
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (query.data) setForm(query.data);
  }, [query.data]);

  const save = useMutation({
    mutationFn: () => api.put('/platform/appearance', {
      productName: form.productName,
      tagline: form.tagline,
      primaryColor: form.primaryColor,
      secondaryColor: form.secondaryColor,
      logoUrl: form.logoUrl,
      faviconUrl: form.faviconUrl,
      supportEmail: form.supportEmail,
      supportPhone: form.supportPhone,
      notes: form.notes,
    }),
    onSuccess: (body) => {
      notify.success(body.data?.message || body.message || 'Appearance saved');
      queryClient.invalidateQueries({ queryKey: ['platform', 'appearance'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  if (query.isLoading || !form) return <div className="p-6"><Spinner /></div>;

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const dirty = JSON.stringify(form) !== JSON.stringify(query.data);

  return (
    <div>
      <ConsoleHeader
        theme="pink"
        icon={Palette}
        title="Appearance"
        subtitle="Brand assets for the platform. Saved records are not auto-applied to the live theme."
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Platform Configuration', to: '/app/platform-configuration' }, { label: 'Appearance' }]}
        stats={[
          { label: 'Product', value: form.productName || '—' },
          { label: 'Primary', value: safeColor(form.primaryColor, '—') },
          { label: 'Secondary', value: safeColor(form.secondaryColor, '—') },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="space-y-5">
          <Section icon={Type} title="Identity" hint="How the platform introduces itself">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Product name"><input className={inputClass} value={form.productName || ''} onChange={set('productName')} /></Field>
              <Field label="Tagline"><input className={inputClass} value={form.tagline || ''} onChange={set('tagline')} /></Field>
            </div>
          </Section>

          <Section icon={Palette} title="Colours" hint="Pick with the swatch or type a hex value">
            <div className="grid gap-4 md:grid-cols-2">
              <ColorField label="Primary colour" value={form.primaryColor} onChange={set('primaryColor')} fallback="#2563EB" />
              <ColorField label="Secondary colour" value={form.secondaryColor} onChange={set('secondaryColor')} fallback="#0F172A" />
            </div>
          </Section>

          <Section icon={ImageIcon} title="Brand assets" hint="Public image URLs">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Logo URL"><input className={inputClass} value={form.logoUrl || ''} onChange={set('logoUrl')} placeholder="https://…" /></Field>
              <Field label="Favicon URL"><input className={inputClass} value={form.faviconUrl || ''} onChange={set('faviconUrl')} placeholder="https://…" /></Field>
            </div>
          </Section>

          <Section icon={LifeBuoy} title="Support contact" hint="Shown to school admins who need help">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Support email"><input className={inputClass} value={form.supportEmail || ''} onChange={set('supportEmail')} /></Field>
              <Field label="Support phone"><input className={inputClass} value={form.supportPhone || ''} onChange={set('supportPhone')} /></Field>
              <Field label="Notes" className="md:col-span-2"><textarea className={inputClass} rows={3} value={form.notes || ''} onChange={set('notes')} /></Field>
            </div>
          </Section>

          <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-card border border-line bg-white/95 px-4 py-3 shadow-pop backdrop-blur">
            <p className="text-sm text-ink-muted">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={!dirty} onClick={() => setForm(query.data)}>Reset</Button>
              <Button loading={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>Save appearance</Button>
            </div>
          </div>
        </div>

        <div className="xl:sticky xl:top-4 xl:self-start">
          <BrandPreview form={form} />
        </div>
      </div>
    </div>
  );
}
