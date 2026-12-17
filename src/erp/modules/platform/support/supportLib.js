import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../../api';

/*
 * C1 helpers shared by the Super Admin support pages and the school help desk:
 * ticket constants, SLA presentation, lead → create-school prefill and the support-session launcher.
 */

export const TICKET_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'waiting_on_school', label: 'Waiting on school' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];
export const TICKET_PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];
export const TICKET_CATEGORIES = [
  ['general', 'General question'], ['technical', 'Technical problem'], ['bug', 'Something is broken'], ['billing', 'Billing & subscription'],
  ['account', 'Login & accounts'], ['data', 'Data import / correction'], ['feature_request', 'Feature request'], ['training', 'Training'],
];
export const LEAD_STAGES = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'demo', label: 'Demo' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];
export const KB_AUDIENCES = [['all', 'Everyone'], ['admin', 'School Admins'], ['teacher', 'Teachers'], ['parent', 'Parents'], ['student', 'Students']];

// Badge tones: gray | blue | green | amber | red | purple | primary
export const TICKET_STATUS_MAP = {
  open: 'blue', in_progress: 'amber', waiting_on_school: 'purple', resolved: 'green', closed: 'gray',
};
export const PRIORITY_TONE = { low: 'gray', normal: 'blue', high: 'amber', urgent: 'red' };
export const STAGE_TONE = { new: 'blue', contacted: 'gray', demo: 'purple', negotiation: 'amber', won: 'green', lost: 'red' };

export const labelOf = (list, value) => list.find((x) => x.value === value)?.label || String(value || '').replace(/_/g, ' ');

/**
 * SLA presentation for a ticket: { tone, text } — breached, due soon (< 2 h), on track, met.
 * `now` is injectable for tests.
 */
export function slaBadge(ticket, now = Date.now()) {
  if (!ticket) return null;
  if (ticket.sla?.breached || ticket.slaBreached) return { tone: 'red', text: 'SLA breached' };
  if (['resolved', 'closed'].includes(ticket.status)) return { tone: 'green', text: 'SLA met' };
  // ---- D2 BEGIN: server-computed remaining BUSINESS time (pauses while waiting on the school) ----
  if (ticket.sla?.paused) return { tone: 'purple', text: 'SLA paused (waiting on school)' };
  const businessMins = !ticket.firstRespondedAt ? ticket.sla?.firstResponseRemainingMin : ticket.sla?.resolutionRemainingMin;
  if (typeof businessMins === 'number') {
    const what = !ticket.firstRespondedAt ? 'First reply' : 'Resolve';
    if (businessMins <= 0) return { tone: 'red', text: `${what} overdue` };
    return { tone: businessMins < 120 ? 'amber' : 'blue', text: `${what} in ${formatBusinessMinutes(businessMins)} business time` };
  }
  // ---- D2 END ----
  const due = !ticket.firstRespondedAt ? ticket.firstResponseDueAt : ticket.resolutionDueAt;
  if (!due) return null;
  const mins = Math.round((new Date(due).getTime() - now) / 60_000);
  const what = !ticket.firstRespondedAt ? 'First reply' : 'Resolve';
  if (mins <= 0) return { tone: 'red', text: `${what} overdue` };
  const span = mins >= 1440 ? `${Math.round(mins / 1440)}d` : mins >= 60 ? `${Math.round(mins / 60)}h` : `${mins}m`;
  return { tone: mins < 120 ? 'amber' : 'blue', text: `${what} due in ${span}` };
}

/** D2: "3h 20m", "2d 1h" style span of business minutes (a business day is not 24 h, so we keep h/m). */
export function formatBusinessMinutes(mins) {
  const m = Math.max(0, Math.round(Number(mins) || 0));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${rest}m` : `${h}h`;
}

/** Multipart body for a ticket or reply when files are attached, JSON otherwise. */
export function ticketBody(fields, files = []) {
  if (!files.length) return fields;
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') form.set(k, String(v)); });
  files.forEach((f) => form.append('files', f));
  return form;
}

/** Download a protected attachment with the current token (the API needs the Authorization header). */
export async function downloadAttachment(url, fileName) {
  const res = await api.get(url.replace(/^\/api\/v1/, ''), { responseType: 'blob' });
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName || 'attachment';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** Merge a lead prefill payload into the Create School wizard form. */
export function mergeLeadPrefill(form, prefill) {
  if (!prefill) return form;
  const s = prefill.school || {};
  const a = prefill.admin || {};
  const keep = (current, next) => (next ? next : current);
  return {
    ...form,
    name: keep(form.name, s.name),
    email: keep(form.email, s.email),
    phone: keep(form.phone, s.phone),
    city: keep(form.city, s.city),
    state: keep(form.state, s.state),
    country: keep(form.country, s.country),
    board: keep(form.board, s.board),
    contactPerson: keep(form.contactPerson, s.contactPerson),
    trial: prefill.trial ?? form.trial,
    admin: {
      ...form.admin,
      firstName: keep(form.admin.firstName, a.firstName),
      lastName: keep(form.admin.lastName, a.lastName),
      email: keep(form.admin.email, a.email),
      phone: keep(form.admin.phone, a.phone),
    },
  };
}

/**
 * Create School wizard opened from a lead (/app/create-school?lead=<id>): prefill once, and link the
 * lead to the new school (stage → won) after creation.
 */
export function useLeadPrefill(setForm) {
  const [params] = useSearchParams();
  const leadId = params.get('lead');
  const [lead, setLead] = useState(null);
  const done = useRef(false);
  useEffect(() => {
    if (!leadId || done.current) return;
    done.current = true;
    api.get(`/platform/leads/${leadId}/prefill`)
      .then(({ data }) => { setLead(data.data); setForm((f) => mergeLeadPrefill(f, data.data)); })
      .catch(() => setLead(null));
  }, [leadId, setForm]);
  const convert = async (schoolId) => {
    if (!leadId || !schoolId) return null;
    try { return (await api.post(`/platform/leads/${leadId}/convert`, { schoolId })).data.data; } catch { return null; }
  };
  return { leadId, lead, convert };
}

/**
 * Opens the school ERP as the School Admin in a NEW TAB. The token travels in the URL fragment
 * (never sent to a server) and the support-session page moves it into that tab's sessionStorage.
 */
export function openSupportSession(result) {
  const payload = {
    accessToken: result.accessToken,
    user: result.user,
    session: {
      id: result.session?.id, mode: result.session?.mode, expiresAt: result.session?.expiresAt,
      actorName: result.session?.actor?.name, schoolId: result.session?.schoolId,
    },
  };
  const fragment = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(payload)))));
  return window.open(`/support-session#s=${fragment}`, '_blank');
}

export function parseSupportFragment(hash) {
  const match = /[#&]s=([^&]+)/.exec(hash || '');
  if (!match) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(match[1])))));
    return parsed?.accessToken && parsed?.user ? parsed : null;
  } catch {
    return null;
  }
}
