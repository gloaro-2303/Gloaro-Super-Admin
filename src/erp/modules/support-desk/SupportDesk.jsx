import { useState } from 'react';
import {
  Link, Route, Routes, useNavigate, useParams,
} from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpenText, ChevronLeft, Plus, Search, Star, ThumbsDown, ThumbsUp, Ticket, UserCheck,
} from 'lucide-react';
import { api, errorMessage } from '../../api';
import { useAuth } from '../../auth';
import {
  Badge, Button, Card, DataTable, Drawer, EmptyState, ErrorState, NavPills, PageHeader, Spinner, StatusPill, cx, useNotify, useServerTable,
} from '../../components/ui';
import { Field, inputCls } from '../platform/components';
import { ReplyBox, TicketThread } from '../platform/support/TicketThread';
import { Markdown, TableOfContents } from '../platform/support/Markdown'; // D2
import {
  PRIORITY_TONE, TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, TICKET_STATUS_MAP, labelOf, slaBadge, ticketBody,
} from '../platform/support/supportLib';

/*
 * School help desk (C1). Teachers see their own tickets, the School Admin sees every ticket of the
 * school. Internal support notes are never sent to the school. /support/* API.
 */

const KEY = 'support-desk';
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

function Nav({ isAdmin }) {
  return (
    <NavPills
      label="Support"
      items={[
        { to: '/app/support', label: 'My tickets', icon: Ticket },
        { to: '/app/support/help', label: 'Help Center', icon: BookOpenText },
        ...(isAdmin ? [{ to: '/app/support/sessions', label: 'Support sessions', icon: UserCheck }] : []),
      ]}
    />
  );
}

const EMPTY = { subject: '', description: '', category: 'general', priority: 'normal', module: '' };

export function ticketPayload(form) {
  if (!form.subject.trim() || !form.description.trim()) return null;
  return {
    subject: form.subject.trim(), description: form.description.trim(), category: form.category, priority: form.priority,
    ...(form.module.trim() ? { module: form.module.trim() } : {}),
  };
}

function NewTicket({ open, onClose, onCreated }) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const payload = ticketPayload(form);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/support/tickets', ticketBody(payload, files));
      notify.success(`Ticket ${data.data.code} raised`);
      queryClient.invalidateQueries({ queryKey: [KEY] });
      setForm(EMPTY); setFiles([]);
      onCreated(data.data);
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer open={open} size="lg" title="Raise a support ticket" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!payload}>Submit</Button></>}>
      <div className="space-y-3">
        <Field label="Subject" required><input className={inputCls} value={form.subject} onChange={set('subject')} maxLength={200} placeholder="Short summary of the problem" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category">
            <select className={inputCls} value={form.category} onChange={set('category')}>{TICKET_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </Field>
          <Field label="Priority" hint="Urgent = the school cannot work.">
            <select className={inputCls} value={form.priority} onChange={set('priority')}>{TICKET_PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
          </Field>
        </div>
        <Field label="Module / screen" hint="Optional, e.g. Attendance, Fees"><input className={inputCls} value={form.module} onChange={set('module')} maxLength={60} /></Field>
        <Field label="Describe the problem" required hint="What did you do, what did you expect, what happened?"><textarea className={inputCls} rows={6} value={form.description} onChange={set('description')} /></Field>
        <Field label="Attachments" hint="Up to 5 files, 10 MB each (screenshots, PDF, Excel)">
          <input type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,.gif" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))} />
        </Field>
      </div>
    </Drawer>
  );
}

function TicketList({ isAdmin }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const table = useServerTable({ key: [KEY, 'tickets'], url: '/support/tickets', params: status ? { status } : {} });
  return (
    <>
      <PageHeader
        title="Support Desk"
        subtitle={isAdmin ? 'Every ticket raised by your school' : 'Tickets you have raised'}
        actions={<Button onClick={() => setCreating(true)}><Plus size={16} /> Raise a ticket</Button>}
      />
      <Nav isAdmin={isAdmin} />
      <DataTable
        {...table.tableProps}
        searchPlaceholder="Search subject or ticket number…"
        toolbar={(
          <select className={`${inputCls} w-auto py-1.5`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">All tickets</option>
            <option value="open,in_progress,waiting_on_school">Open</option>
            {TICKET_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        )}
        columns={[
          { key: 'code', header: 'Ticket', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
          { key: 'subject', header: 'Subject', render: (r) => <span className="font-medium text-ink-strong">{r.subject}</span> },
          ...(isAdmin ? [{ key: 'by', header: 'Raised by', render: (r) => r.raisedBy?.name }] : []),
          { key: 'priority', header: 'Priority', render: (r) => <Badge tone={PRIORITY_TONE[r.priority]}>{labelOf(TICKET_PRIORITIES, r.priority)}</Badge> },
          { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} map={TICKET_STATUS_MAP} label={r.awaiting === 'school' ? 'Awaiting your reply' : labelOf(TICKET_STATUSES, r.status)} /> },
          { key: 'updated', header: 'Last update', render: (r) => when(r.lastActivityAt) },
        ]}
        onRowClick={(r) => navigate(`/app/support/tickets/${r.id}`)}
        label="tickets"
        emptyTitle="No tickets yet"
        emptyDescription="Raise a ticket and our support team will get back to you."
      />
      <NewTicket open={creating} onClose={() => setCreating(false)} onCreated={(t) => { setCreating(false); navigate(`/app/support/tickets/${t.id}`); }} />
    </>
  );
}

function Rating({ ticket, onRated }) {
  const notify = useNotify();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  if (ticket.csat) {
    return <p className="text-sm text-ink-soft">You rated this {ticket.csat.rating}/5. Thank you!</p>;
  }
  const send = async () => {
    setBusy(true);
    try {
      await api.post(`/support/tickets/${ticket.id}/rate`, { rating, comment: comment.trim() || undefined });
      notify.success('Thanks for your feedback');
      onRated();
    } catch (error) { notify.error(errorMessage(error)); } finally { setBusy(false); }
  };
  return (
    <Card title="How did we do?">
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)}>
            <Star size={22} className={n <= rating ? 'fill-warning text-warning' : 'text-ink-muted'} />
          </button>
        ))}
      </div>
      <textarea className={cx(inputCls, 'mt-2')} rows={2} placeholder="Anything we could do better? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Comment" />
      <Button className="mt-2" size="sm" onClick={send} disabled={!rating} loading={busy}>Send rating</Button>
    </Card>
  );
}

function TicketDetail() {
  const { id } = useParams();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: [KEY, 'ticket', id], queryFn: async () => (await api.get(`/support/tickets/${id}`)).data.data });
  const [busy, setBusy] = useState(false);
  const t = query.data;
  const refresh = () => { queryClient.invalidateQueries({ queryKey: [KEY] }); };
  const reply = async ({ body, files }) => {
    setBusy(true);
    try {
      await api.post(`/support/tickets/${id}/replies`, ticketBody({ body }, files));
      notify.success('Reply sent');
      refresh();
    } catch (error) { notify.error(errorMessage(error)); throw error; } finally { setBusy(false); }
  };
  const sla = slaBadge(t);
  return (
    <>
      <Link to="/app/support" className="mb-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"><ChevronLeft size={16} /> All tickets</Link>
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {t && (
        <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
          <div className="min-w-0 space-y-4">
            <PageHeader title={t.subject} subtitle={`${t.code} · raised ${when(t.createdAt)} by ${t.raisedBy?.name}`} />
            <TicketThread ticket={t} viewer="school" />
            {t.status === 'closed'
              ? <p className="text-center text-sm text-ink-muted">This ticket is closed. Raise a new ticket if you need more help.</p>
              : <ReplyBox busy={busy} onSend={reply} placeholder={t.status === 'resolved' ? 'Replying reopens the ticket…' : 'Write a reply…'} />}
            {['resolved', 'closed'].includes(t.status) && <Rating ticket={t} onRated={refresh} />}
          </div>
          <aside className="space-y-2 text-sm">
            <div className="flex flex-wrap gap-1.5">
              <StatusPill status={t.status} map={TICKET_STATUS_MAP} label={labelOf(TICKET_STATUSES, t.status)} />
              <Badge tone={PRIORITY_TONE[t.priority]}>{labelOf(TICKET_PRIORITIES, t.priority)}</Badge>
              {sla && <Badge tone={sla.tone}>{sla.text}</Badge>}
            </div>
            <dl className="space-y-2 rounded-card border border-line bg-white p-4">
              <div><dt className="text-xs text-ink-muted">Category</dt><dd>{TICKET_CATEGORIES.find(([v]) => v === t.category)?.[1] || t.category}</dd></div>
              <div><dt className="text-xs text-ink-muted">Module</dt><dd>{t.module || '—'}</dd></div>
              <div><dt className="text-xs text-ink-muted">Support plan</dt><dd className="capitalize">{t.supportLevel}</dd></div>
              <div><dt className="text-xs text-ink-muted">First reply expected by</dt><dd>{when(t.firstResponseDueAt)}</dd></div>
              <div><dt className="text-xs text-ink-muted">Resolution expected by</dt><dd>{when(t.resolutionDueAt)}</dd></div>
              <div><dt className="text-xs text-ink-muted">Assigned to</dt><dd>{t.assignedTo?.name || 'Support team'}</dd></div>
            </dl>
          </aside>
        </div>
      )}
    </>
  );
}

function HelpCenter({ isAdmin }) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const query = useQuery({
    queryKey: [KEY, 'help', q, category],
    queryFn: async () => (await api.get('/support/help', { params: { q: q || undefined, category: category || undefined, limit: 50 } })).data,
  });
  const rows = query.data?.data || [];
  const categories = query.data?.categories || [];
  return (
    <>
      <PageHeader title="Help Center" subtitle="Guides and answers from the support team" />
      <Nav isAdmin={isAdmin} />
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-[16rem] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input className={cx(inputCls, 'pl-9')} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help articles…" aria-label="Search help articles" />
        </label>
        <select className={`${inputCls} w-auto`} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All topics</option>
          {categories.map((c) => <option key={c.name} value={c.name}>{c.name} ({c.count})</option>)}
        </select>
      </div>
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {!query.isLoading && !rows.length && <EmptyState icon={BookOpenText} title="No articles found" description="Try other words, or raise a ticket and we will help." />}
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((a) => (
          <Link key={a.id} to={`/app/support/help/${a.slug}`} className="rounded-card border border-line bg-white p-4 shadow-card transition hover:border-primary-200">
            <div className="text-xs text-ink-muted">{a.category}</div>
            <div className="mt-0.5 font-semibold text-ink-strong">{a.title}</div>
            {a.summary && <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{a.summary}</p>}
          </Link>
        ))}
      </div>
    </>
  );
}

function HelpArticle() {
  const { slug } = useParams();
  const [voted, setVoted] = useState(false);
  const query = useQuery({ queryKey: [KEY, 'article', slug], queryFn: async () => (await api.get(`/support/help/${encodeURIComponent(slug)}`)).data.data });
  const a = query.data;
  const vote = async (helpful) => { await api.post(`/support/help/${a.id}/feedback`, { helpful }).catch(() => {}); setVoted(true); };
  return (
    <>
      <Link to="/app/support/help" className="mb-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"><ChevronLeft size={16} /> Help Center</Link>
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {a && (
        <article className="rounded-card border border-line bg-white p-6 shadow-card">
          <div className="text-xs text-ink-muted">{a.category}</div>
          <h1 className="mt-1 text-2xl font-bold text-ink">{a.title}</h1>
          {a.summary && <p className="mt-1 text-ink-muted">{a.summary}</p>}
          {/* D2: safe Markdown with a table of contents */}
          <div className="mt-4"><TableOfContents source={a.body} /></div>
          <Markdown source={a.body} className="mt-4" />
          <div className="mt-6 flex items-center gap-2 border-t border-line pt-4 text-sm">
            {voted ? <span className="text-ink-muted">Thanks for the feedback.</span> : (
              <>
                <span className="text-ink-muted">Was this helpful?</span>
                <Button size="sm" variant="secondary" onClick={() => vote(true)}><ThumbsUp size={14} /> Yes</Button>
                <Button size="sm" variant="secondary" onClick={() => vote(false)}><ThumbsDown size={14} /> No</Button>
              </>
            )}
          </div>
        </article>
      )}
    </>
  );
}

function SessionHistory() {
  const table = useServerTable({ key: [KEY, 'sessions'], url: '/support/impersonations' });
  return (
    <>
      <PageHeader title="Support sessions" subtitle="When platform support signed in to your school as the School Admin, and why" />
      <Nav isAdmin />
      <DataTable
        {...table.tableProps}
        searchable={false}
        columns={[
          { key: 'started', header: 'Started', render: (r) => when(r.startedAt) },
          { key: 'actor', header: 'Support admin', render: (r) => r.actor?.name },
          { key: 'target', header: 'Signed in as', render: (r) => r.target?.email },
          { key: 'mode', header: 'Access', render: (r) => <Badge tone={r.mode === 'write' ? 'red' : 'blue'}>{r.mode === 'write' ? 'Read & write' : 'Read-only'}</Badge> },
          { key: 'reason', header: 'Reason', render: (r) => r.reason },
          { key: 'requests', header: 'Actions', render: (r) => r.requestCount },
          { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} map={{ active: 'green', ended: 'gray', expired: 'amber' }} /> },
        ]}
        label="support sessions"
        emptyTitle="Support has never signed in to your school"
      />
    </>
  );
}

export function SupportDesk() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  if (!user?.schoolId || ['student', 'parent', 'super-admin'].includes(user?.role)) {
    return <EmptyState title="The help desk is for school staff" />;
  }
  return (
    <Routes>
      <Route index element={<TicketList isAdmin={isAdmin} />} />
      <Route path="tickets/:id" element={<TicketDetail />} />
      <Route path="help" element={<HelpCenter isAdmin={isAdmin} />} />
      <Route path="help/:slug" element={<HelpArticle />} />
      {isAdmin && <Route path="sessions" element={<SessionHistory />} />}
      <Route path="*" element={<EmptyState title="Page not found" />} />
    </Routes>
  );
}
