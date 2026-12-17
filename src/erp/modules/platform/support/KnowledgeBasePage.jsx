import { useEffect, useRef, useState } from 'react';
import { BookOpenText, Bold, Heading2, ImagePlus, Link2, List, Plus } from 'lucide-react';
import { api, errorMessage } from '../../../api';
import {
  Badge, Button, DataTable, Drawer, Spinner, StatusPill, useNotify, useServerTable,
} from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import { PLATFORM, formatWhen, usePlatformAccess, usePlatformQuery } from '../lib';
import { Field, PrivilegedActionDialog, inputCls, usePlatformMutation } from '../components';
import { KB_AUDIENCES } from './supportLib';
import { Markdown, TableOfContents } from './Markdown'; // D2

/*
 * Knowledge base (C1): articles for the school help center. Drafts stay private; published
 * articles are searchable by the audience they target. /platform/kb/articles.
 */

const EMPTY = { title: '', summary: '', body: '', category: 'General', audience: 'all', tags: '', status: 'draft' };

export function articlePayload(form) {
  if (!form.title.trim() || !form.body.trim()) return null;
  return {
    title: form.title.trim(),
    summary: form.summary.trim() || null,
    body: form.body,
    category: form.category.trim() || 'General',
    audience: form.audience,
    tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 20),
    status: form.status,
  };
}

function Editor({ id, open, onClose }) {
  const existing = usePlatformQuery(['kb-article', id], `/platform/kb/articles/${id}`, undefined, Boolean(open && id));
  const [form, setForm] = useState(EMPTY);
  useEffect(() => {
    if (!open) return;
    const a = existing.data;
    setForm(id && a ? { title: a.title, summary: a.summary || '', body: a.body, category: a.category, audience: a.audience, tags: (a.tags || []).join(', '), status: a.status } : EMPTY);
  }, [open, id, existing.data]);
  const payload = articlePayload(form);
  const save = usePlatformMutation(
    () => (id ? api.patch(`/platform/kb/articles/${id}`, payload) : api.post('/platform/kb/articles', payload)),
    { success: 'Article saved', onSuccess: onClose },
  );
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <Drawer
      open={open}
      size="xl"
      title={id ? 'Edit article' : 'New article'}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!payload}>Save</Button></>}
    >
      {id && existing.isLoading ? <Spinner /> : (
        <div className="space-y-3">
          <Field label="Title" required><input className={inputCls} value={form.title} onChange={set('title')} maxLength={200} /></Field>
          <Field label="Summary" hint="One line shown in search results."><input className={inputCls} value={form.summary} onChange={set('summary')} maxLength={500} /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Category"><input className={inputCls} value={form.category} onChange={set('category')} maxLength={80} /></Field>
            <Field label="Audience">
              <select className={inputCls} value={form.audience} onChange={set('audience')}>{KB_AUDIENCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </Field>
            <Field label="Status">
              <select className={inputCls} value={form.status} onChange={set('status')}>
                <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
              </select>
            </Field>
          </div>
          <Field label="Tags" hint="Comma separated"><input className={inputCls} value={form.tags} onChange={set('tags')} /></Field>
          <ArticleBodyEditor value={form.body} onChange={(body) => setForm((f) => ({ ...f, body }))} />
        </div>
      )}
    </Drawer>
  );
}

// ---- D2 BEGIN: Markdown editor with preview, quick formatting and image upload ----
/** Insert text at the textarea selection (or wrap the selection). Pure helper (tested). */
export function insertAt(value, start, end, before, after = '', placeholder = '') {
  const selected = value.slice(start, end) || placeholder;
  const next = value.slice(0, start) + before + selected + after + value.slice(end);
  return { value: next, cursor: start + before.length + selected.length + after.length };
}

function ArticleBodyEditor({ value, onChange }) {
  const notify = useNotify();
  const ref = useRef(null);
  const fileRef = useRef(null);
  const [tab, setTab] = useState('write');
  const [uploading, setUploading] = useState(false);
  const apply = (before, after = '', placeholder = '') => {
    const el = ref.current;
    const start = el ? el.selectionStart : value.length;
    const end = el ? el.selectionEnd : value.length;
    const r = insertAt(value, start, end, before, after, placeholder);
    onChange(r.value);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(r.cursor, r.cursor); } });
  };
  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const { data } = await api.post('/platform/kb/images', form);
      apply(`\n${data.data.markdown}\n`);
      notify.success('Image added');
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const tool = 'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ink-body hover:bg-surface-subtle disabled:opacity-50';
  return (
    <Field label="Article" required hint="Markdown: ## heading, **bold**, *italic*, - list, [link](https://…), images via the button. HTML is shown as text.">
      <div className="rounded-lg border border-line">
        <div className="flex flex-wrap items-center gap-1 border-b border-line px-2 py-1">
          <div role="tablist" className="mr-2 flex gap-1">
            {['write', 'preview'].map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={`rounded-md px-2 py-1 text-xs font-medium ${tab === t ? 'bg-primary-50 text-primary' : 'text-ink-muted hover:bg-surface-subtle'}`} onClick={() => setTab(t)}>
                {t === 'write' ? 'Write' : 'Preview'}
              </button>
            ))}
          </div>
          {tab === 'write' && (
            <>
              <button type="button" className={tool} onClick={() => apply('\n## ', '\n', 'Heading')} aria-label="Heading"><Heading2 size={14} /></button>
              <button type="button" className={tool} onClick={() => apply('**', '**', 'bold text')} aria-label="Bold"><Bold size={14} /></button>
              <button type="button" className={tool} onClick={() => apply('\n- ', '', 'List item')} aria-label="List"><List size={14} /></button>
              <button type="button" className={tool} onClick={() => apply('[', '](https://)', 'link text')} aria-label="Link"><Link2 size={14} /></button>
              <button type="button" className={tool} onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Insert image">
                <ImagePlus size={14} /> {uploading ? 'Uploading…' : 'Image'}
              </button>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            </>
          )}
        </div>
        {tab === 'write' ? (
          <textarea ref={ref} className="block w-full resize-y rounded-b-lg border-0 bg-white p-3 font-mono text-sm focus:outline-none" rows={18} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Article body" />
        ) : (
          <div className="space-y-3 p-4">
            <TableOfContents source={value} />
            {value.trim() ? <Markdown source={value} /> : <p className="text-sm text-ink-muted">Nothing to preview yet.</p>}
          </div>
        )}
      </div>
    </Field>
  );
}
// ---- D2 END ----

export function KnowledgeBasePage() {
  const { can } = usePlatformAccess();
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | id
  const [deleting, setDeleting] = useState(null);
  const table = useServerTable({ key: [PLATFORM, 'kb-articles'], url: '/platform/kb/articles', params: status ? { status } : {} });
  const remove = usePlatformMutation(() => api.delete(`/platform/kb/articles/${deleting.id}`), { success: 'Article deleted' });
  const manage = can('kb.manage');
  return (
    <div>
      <ConsoleHeader
        theme="emerald"
        icon={BookOpenText}
        title="Knowledge Base"
        subtitle="Help articles shown in every school's Help Center"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Knowledge Base' }]}
        actions={manage && <button type="button" className={consoleBtn.solid} onClick={() => setEditing('new')}><Plus size={16} /> New article</button>}
      />
      <DataTable
        {...table.tableProps}
        searchPlaceholder="Search articles…"
        toolbar={(
          <select className={`${inputCls} w-auto py-1.5`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
          </select>
        )}
        columns={[
          { key: 'title', header: 'Title', render: (r) => <span className="font-medium text-ink-strong">{r.title}</span> },
          { key: 'category', header: 'Category', render: (r) => r.category },
          { key: 'audience', header: 'Audience', render: (r) => <Badge>{KB_AUDIENCES.find(([v]) => v === r.audience)?.[1] || r.audience}</Badge> },
          { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} /> },
          { key: 'views', header: 'Views', render: (r) => r.views },
          { key: 'helpful', header: 'Helpful', render: (r) => `👍 ${r.helpful?.yes || 0} · 👎 ${r.helpful?.no || 0}` },
          { key: 'updated', header: 'Updated', render: (r) => formatWhen(r.updatedAt) },
        ]}
        onRowClick={manage ? (r) => setEditing(r.id) : undefined}
        rowActions={manage ? (r) => [{ label: 'Edit', onClick: () => setEditing(r.id) }, { label: 'Delete', onClick: () => setDeleting(r) }] : undefined}
        label="articles"
        emptyTitle="No articles yet"
      />
      <Editor id={editing && editing !== 'new' ? editing : null} open={Boolean(editing)} onClose={() => setEditing(null)} />
      <PrivilegedActionDialog
        open={Boolean(deleting)}
        title={`Delete "${deleting?.title || ''}"?`}
        message="Schools will no longer see this article."
        confirmLabel="Delete"
        requireReason={false}
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutateAsync()}
      />
    </div>
  );
}
