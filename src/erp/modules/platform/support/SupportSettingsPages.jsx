import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, CalendarClock, CheckCheck, Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../../../api';
import { Badge, Button, Card, EmptyState, ErrorState, Spinner } from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import { formatWhen, usePlatformAccess, usePlatformQuery } from '../lib';
import { Field, inputCls, usePlatformMutation } from '../components';

/*
 * D2 Support settings:
 *   /app/support-settings  business-hours calendar (+ per support level overrides, e.g. 24×7 for
 *                          premium) and SLA targets in business hours. GET/PUT /platform/support/calendar,
 *                          GET/PUT /platform/support/sla, POST /platform/support/sla/run.
 *   /app/support-alerts    my support alerts inbox + per-event channel preferences.
 *                          GET /platform/me/notifications, POST …/read, GET/PUT /platform/me/notification-preferences.
 */

export const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']];
export const LEVELS = ['standard', 'priority', 'premium', 'dedicated'];
const PRIORITIES = ['urgent', 'high', 'normal', 'low'];
const COMMON_ZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Dhaka', 'Asia/Kathmandu', 'Europe/London', 'America/New_York', 'UTC'];

// ---- E1 BEGIN: several windows per day (overnight allowed), part-day holidays, special hours ----
const toMin = (hm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** True when the window runs past midnight (22:00-06:00). 00:00-24:00 is the whole day. */
export function isOvernight(w) {
  const s = toMin(w.start);
  const e = toMin(w.end);
  if (s === null || e === null) return false;
  if (s === 0 && (e === 0 || e === 1440)) return false;
  return e !== 0 && e <= s;
}

/** Problems with a window list (empty list, zero-length windows, overlaps in one day). */
export function windowProblems(windows, label = 'Opening hours') {
  if (!windows.length) return `${label}: add at least one window.`;
  const segs = [];
  for (const w of windows) {
    const s = toMin(w.start);
    const e = toMin(w.end);
    if (s === null || e === null) return `${label}: enter a time for every window.`;
    if (s === e && !(s === 0)) return `${label}: a window cannot start and end at the same time.`;
    if (isOvernight(w)) segs.push([s, 1440]);
    else segs.push([s, e === 0 ? 1440 : e]);
  }
  segs.sort((x, y) => x[0] - y[0]);
  for (let i = 1; i < segs.length; i += 1) if (segs[i][0] < segs[i - 1][1]) return `${label}: windows overlap.`;
  return null;
}

const cleanWindows = (list) => list.map((w) => ({ start: w.start, end: w.end }));

// ---- F3 BEGIN: holidays are date+time ranges (may cross midnight / span days, at most 31 days) ----
// Form row: { startDate, startTime, endDate, endTime, allDay, partial, name }. Mirrors the backend's
// businessHours.parseHoliday: local minutes = dayNumber * 1440 + minutes, end exclusive.
export const HOLIDAY_MAX_SPAN_DAYS = 31;
const DAY = 1440;
const dayNum = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
  const [y, m, d] = date.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  return back.getUTCDate() === d && back.getUTCMonth() === m - 1 ? Math.round(t / 86_400_000) : null;
};
const dateOf = (n) => new Date(n * 86_400_000).toISOString().slice(0, 10);
const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Holiday form row → { a, b } in local minutes, or { error }. Pure (tested). */
export function holidayRange(h) {
  const sd = dayNum(h.startDate);
  if (sd === null) return { error: 'pick a start date' };
  if (h.allDay) {
    const ed = h.endDate ? dayNum(h.endDate) : sd;
    if (ed === null) return { error: 'the end date is not valid' };
    const a = sd * DAY;
    const b = (ed + 1) * DAY;
    if (b <= a) return { error: 'must end after it starts' };
    if (b - a > HOLIDAY_MAX_SPAN_DAYS * DAY) return { error: `can span at most ${HOLIDAY_MAX_SPAN_DAYS} days` };
    return { a, b };
  }
  const s = toMin(h.startTime || '00:00');
  const e = h.endTime === '24:00' ? DAY : toMin(h.endTime || '00:00');
  if (s === null || e === null) return { error: 'enter a start and end time' };
  let ed = h.endDate ? dayNum(h.endDate) : sd;
  if (ed === null) return { error: 'the end date is not valid' };
  if (!h.endDate && e <= s) ed = sd + 1;
  const a = sd * DAY + s;
  const b = ed * DAY + e;
  if (b <= a) return { error: 'must end after it starts' };
  if (b - a > HOLIDAY_MAX_SPAN_DAYS * DAY) return { error: `can span at most ${HOLIDAY_MAX_SPAN_DAYS} days` };
  return { a, b };
}

/** True when the closure runs past midnight (or covers more than one date). */
export function crossesMidnight(h) {
  const r = holidayRange(h);
  return !r.error && Math.floor(r.a / DAY) !== Math.floor((r.b - 1) / DAY);
}

/** API holiday (any stored shape) → form row. */
export function holidayIn(h) {
  if (typeof h === 'string') return { startDate: h, startTime: '00:00', endDate: h, endTime: '24:00', allDay: true, partial: false, name: '' };
  if (h.startDate) {
    const allDay = Boolean(h.allDay) || ((h.startTime || '00:00') === '00:00' && h.endTime === '24:00');
    return { startDate: h.startDate, startTime: h.startTime || '00:00', endDate: h.endDate || h.startDate, endTime: h.endTime || '24:00', allDay, partial: !allDay, name: h.name || '' };
  }
  const partial = Boolean(h.start || h.end);
  return { startDate: h.date, startTime: h.start || '00:00', endDate: h.date, endTime: h.end || '24:00', allDay: !partial, partial, name: h.name || '' };
}

/** Form row → the most compact API shape (same rules as the backend's canonical form). */
function holidayOut(h) {
  const r = holidayRange(h);
  const name = (h.name || '').trim();
  const sd = Math.floor(r.a / DAY);
  const last = Math.floor((r.b - 1) / DAY);
  const s = r.a - sd * DAY;
  const e = r.b - last * DAY;
  if (sd === last) {
    if (s === 0 && e === DAY && !name) return dateOf(sd);
    return { date: dateOf(sd), ...(s !== 0 || e !== DAY ? { start: hm(s), end: hm(e) } : {}), ...(name ? { name } : {}) };
  }
  const allDay = s === 0 && e === DAY;
  return { startDate: dateOf(sd), startTime: hm(s), endDate: dateOf(last), endTime: hm(e), ...(allDay ? { allDay: true } : {}), ...(name ? { name } : {}) };
}

/** Quick presets for the holiday editor, relative to a start date. */
export function holidayPreset(kind, startDate) {
  const sd = dayNum(startDate);
  if (sd === null) return null;
  const next = dateOf(sd + 1);
  switch (kind) {
    case 'full-day': return { startDate, startTime: '00:00', endDate: startDate, endTime: '24:00', allDay: true, partial: false };
    case 'half-day': return { startDate, startTime: '13:00', endDate: startDate, endTime: '24:00', allDay: false, partial: true };
    case 'eve-overnight': return { startDate, startTime: '18:00', endDate: next, endTime: '10:00', allDay: false, partial: true };
    case 'long-weekend': return { startDate, startTime: '00:00', endDate: dateOf(sd + 2), endTime: '24:00', allDay: true, partial: false };
    default: return null;
  }
}
// ---- F3 END ----

/** Calendar form → API body. Returns { body } or { error }. Pure (tested). */
export function calendarBody(form) {
  const def = form.default;
  if (!def.is24x7) {
    if (!def.workingDays.length) return { error: 'Pick at least one working day, or choose 24×7.' };
    const problem = windowProblems(def.windows);
    if (problem) return { error: problem };
  }
  for (const h of def.holidays) {
    const r = holidayRange(h); // F3
    if (r.error) return { error: `Holiday ${h.startDate || ''}${h.name ? ` (${h.name})` : ''}: ${r.error}.` };
  }
  const seen = new Set();
  for (const o of def.overrides) {
    if (!o.date) return { error: 'Special hours: pick a date.' };
    // F3: a closure may cover several dates (endDate); every covered date counts
    const first = dayNum(o.date);
    let last = first;
    if (o.closed && o.endDate) {
      last = dayNum(o.endDate);
      if (last === null || last < first) return { error: `Special hours on ${o.date}: the closure must end on or after its first date.` };
      if (last - first >= HOLIDAY_MAX_SPAN_DAYS) return { error: `Special hours on ${o.date}: a closure can cover at most ${HOLIDAY_MAX_SPAN_DAYS} days.` };
    }
    for (let d = first; d !== null && d <= last; d += 1) {
      const date = dateOf(d);
      if (seen.has(date)) return { error: `Special hours: ${date} is listed twice.` };
      seen.add(date);
    }
    if (!o.closed) {
      const problem = windowProblems(o.windows, `Special hours on ${o.date}`);
      if (problem) return { error: problem };
    }
  }
  const levels = {};
  for (const level of LEVELS) {
    const o = form.levels[level];
    if (!o || o.mode === 'inherit') continue;
    if (o.mode === '24x7') levels[level] = { is24x7: true };
    else {
      const problem = windowProblems(o.windows, level);
      if (problem) return { error: problem };
      if (!o.workingDays.length) return { error: `${level}: pick at least one working day.` };
      const ws = cleanWindows(o.windows);
      levels[level] = { is24x7: false, workingDays: o.workingDays, start: ws[0].start, end: ws[0].end, windows: ws };
    }
  }
  const windows = cleanWindows(def.windows);
  const holidays = [];
  const keys = new Set();
  for (const h of def.holidays.map(holidayOut)) {
    const key = JSON.stringify(h);
    if (!keys.has(key)) { keys.add(key); holidays.push(h); }
  }
  holidays.sort((x, y) => String(x.date || x.startDate || x).localeCompare(String(y.date || y.startDate || y)));
  return {
    body: {
      default: {
        timezone: def.timezone, workingDays: [...def.workingDays].sort(), start: windows[0]?.start, end: windows[0]?.end, windows,
        holidays,
        overrides: def.overrides.map((o) => ({
          date: o.date,
          ...(o.closed ? { closed: true, ...(o.endDate && o.endDate !== o.date ? { endDate: o.endDate } : {}) } : { windows: cleanWindows(o.windows) }),
          ...(o.name ? { name: o.name } : {}),
        })),
        is24x7: Boolean(def.is24x7),
      },
      levels,
    },
  };
}

/** API calendar → form state. Pure (tested). */
export function calendarForm(data) {
  const d = data?.default || {};
  const windows = d.windows?.length ? d.windows : [{ start: d.start || '09:00', end: d.end || '18:00' }];
  const form = {
    default: {
      timezone: d.timezone || 'Asia/Kolkata', workingDays: d.workingDays || [1, 2, 3, 4, 5, 6],
      windows: windows.map((w) => ({ ...w })),
      holidays: (d.holidays || []).map(holidayIn),
      overrides: (d.overrides || []).map((o) => ({ date: o.date, endDate: o.endDate || '', closed: Boolean(o.closed), windows: (o.windows || []).map((w) => ({ ...w })), name: o.name || '' })),
      is24x7: Boolean(d.is24x7),
    },
    levels: {},
  };
  const inherit = () => ({ workingDays: form.default.workingDays, windows: form.default.windows.map((w) => ({ ...w })) });
  for (const level of LEVELS) {
    const o = data?.overrides?.[level];
    if (!o) form.levels[level] = { mode: 'inherit', ...inherit() };
    else if (o.is24x7) form.levels[level] = { mode: '24x7', ...inherit() };
    else {
      const ws = o.windows?.length ? o.windows : [{ start: o.start || windows[0].start, end: o.end || windows[0].end }];
      form.levels[level] = { mode: 'custom', workingDays: o.workingDays || form.default.workingDays, windows: ws.map((w) => ({ ...w })) };
    }
  }
  return form;
}
// ---- E1 END ----

function DayPicker({ value, onChange, label }) {
  const toggle = (d) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort());
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {WEEKDAYS.map(([d, l]) => (
        <button key={d} type="button" aria-pressed={value.includes(d)} onClick={() => toggle(d)}
          className={`rounded-md border px-2 py-1 text-xs ${value.includes(d) ? 'border-primary bg-primary-50 text-primary' : 'border-line text-ink-muted hover:bg-surface-subtle'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

// ---- E1 BEGIN: window list editor, part-day holidays, special hours ----
function WindowsEditor({ value, onChange, label, disabled }) {
  const set = (i, patch) => onChange(value.map((w, j) => (j === i ? { ...w, ...patch } : w)));
  return (
    <div className="space-y-1.5" role="group" aria-label={label}>
      {value.map((w, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <input type="time" className={`${inputCls} w-32`} value={w.start} disabled={disabled} onChange={(e) => set(i, { start: e.target.value })} aria-label={`${label} window ${i + 1} opens`} />
          <span className="text-xs text-ink-muted">to</span>
          <input type="time" className={`${inputCls} w-32`} value={w.end === '24:00' ? '00:00' : w.end} disabled={disabled} onChange={(e) => set(i, { end: e.target.value })} aria-label={`${label} window ${i + 1} closes`} />
          {isOvernight(w) && <Badge tone="blue">Overnight · ends next day</Badge>}
          {value.length > 1 && !disabled && (
            <button type="button" className="text-ink-faint hover:text-danger-700" aria-label={`Remove ${label} window ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={13} /></button>
          )}
        </div>
      ))}
      {!disabled && value.length < 6 && (
        <button type="button" className="text-xs text-primary hover:underline" onClick={() => onChange([...value, { start: '14:00', end: '18:00' }])}>
          <Plus size={12} className="inline" /> Add window
        </button>
      )}
    </div>
  );
}

// ---- F3 BEGIN: holiday ranges editor (start date+time → end date+time, all-day toggle, presets) ----
const EMPTY_HOLIDAY = { startDate: '', startTime: '00:00', endDate: '', endTime: '24:00', allDay: true, partial: false, name: '' };

/** Human label for a holiday row, e.g. "31 Dec 18:00 → 1 Jan 10:00". */
export function holidayLabel(h) {
  const r = holidayRange(h);
  if (r.error) return h.startDate || 'Holiday';
  const sd = Math.floor(r.a / DAY);
  const last = Math.floor((r.b - 1) / DAY);
  const s = r.a - sd * DAY;
  const e = r.b - last * DAY;
  if (s === 0 && e === DAY) return sd === last ? dateOf(sd) : `${dateOf(sd)} → ${dateOf(last)} (all day)`;
  if (sd === last) return `${dateOf(sd)} · closed ${hm(s)}–${hm(e)}`;
  return `${dateOf(sd)} ${hm(s)} → ${dateOf(last)} ${hm(e)}`;
}

function HolidayFields({ value, onChange, idPrefix }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const timeVal = (t) => (t === '24:00' ? '23:59' : t);
  const fromTime = (t) => (t === '23:59' ? '24:00' : t);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input type="date" className={`${inputCls} w-40`} value={value.startDate} onChange={(e) => set({ startDate: e.target.value, ...(value.endDate && value.endDate >= e.target.value ? {} : { endDate: e.target.value }) })} aria-label={`${idPrefix} starts on`} />
      {!value.allDay && <input type="time" className={`${inputCls} w-28`} value={timeVal(value.startTime)} onChange={(e) => set({ startTime: e.target.value })} aria-label={`${idPrefix} starts at`} />}
      <span className="text-xs text-ink-muted">to</span>
      <input type="date" className={`${inputCls} w-40`} value={value.endDate} min={value.startDate || undefined} onChange={(e) => set({ endDate: e.target.value })} aria-label={`${idPrefix} ends on`} />
      {!value.allDay && <input type="time" className={`${inputCls} w-28`} value={timeVal(value.endTime)} onChange={(e) => set({ endTime: fromTime(e.target.value) })} aria-label={`${idPrefix} ends at`} />}
      <label className="flex items-center gap-1 text-xs">
        <input type="checkbox" checked={value.allDay} onChange={(e) => set(e.target.checked ? { allDay: true, partial: false, startTime: '00:00', endTime: '24:00' } : { allDay: false, partial: true, startTime: '13:00', endTime: '24:00' })} /> All day
      </label>
      {crossesMidnight(value) && <Badge tone="blue">Crosses midnight</Badge>}
    </div>
  );
}

function HolidaysEditor({ value, onChange }) {
  const [draft, setDraft] = useState(EMPTY_HOLIDAY);
  const draftCheck = draft.startDate ? holidayRange(draft) : { error: null };
  const add = () => {
    if (!draft.startDate || draftCheck.error) return;
    onChange([...value, { ...draft, endDate: draft.endDate || draft.startDate }].sort((x, y) => (holidayRange(x).a || 0) - (holidayRange(y).a || 0)));
    setDraft({ ...EMPTY_HOLIDAY });
  };
  const preset = (kind) => {
    const p = holidayPreset(kind, draft.startDate);
    if (p) setDraft({ ...draft, ...p });
  };
  return (
    <div className="space-y-2">
      <div className="space-y-2 rounded-lg border border-dashed border-line p-2">
        <HolidayFields value={draft} onChange={setDraft} idPrefix="New holiday" />
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${inputCls} w-48`} placeholder="Name (optional)" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-label="Holiday name" />
          <span className="text-xs text-ink-muted">Presets:</span>
          {[['full-day', 'Full day'], ['half-day', 'Half day from 13:00'], ['eve-overnight', 'Evening → next morning'], ['long-weekend', '3 days']].map(([k, l]) => (
            <button key={k} type="button" disabled={!draft.startDate} className="rounded-md border border-line px-2 py-0.5 text-xs text-ink-muted hover:bg-surface-subtle disabled:opacity-50" onClick={() => preset(k)}>{l}</button>
          ))}
          <Button size="sm" variant="secondary" type="button" disabled={!draft.startDate || Boolean(draftCheck.error)} onClick={add}><Plus size={14} /> Add</Button>
        </div>
        {draft.startDate && draftCheck.error && <p className="text-xs text-danger-700" role="alert">Holiday {draftCheck.error}.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {value.length === 0 && <span className="text-xs text-ink-faint">No holidays</span>}
        {value.map((h, i) => (
          <span key={`${holidayLabel(h)}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs">
            <span className="truncate">{holidayLabel(h)}{h.name ? ` · ${h.name}` : ''}</span>
            {crossesMidnight(h) && <Badge tone="blue">Crosses midnight</Badge>}
            <button type="button" aria-label={`Remove holiday ${holidayLabel(h)}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={11} /></button>
          </span>
        ))}
      </div>
    </div>
  );
}
// ---- F3 END ----

function OverridesEditor({ value, onChange }) {
  const set = (i, patch) => onChange(value.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  return (
    <div className="space-y-2">
      {value.length === 0 && <p className="text-xs text-ink-faint">No special dates. Use these for exam weeks, early closing or extra Saturday hours.</p>}
      {value.map((o, i) => (
        <div key={i} className="flex flex-wrap items-start gap-3 rounded-lg border border-line p-2">
          <input type="date" className={`${inputCls} w-44`} value={o.date} onChange={(e) => set(i, { date: e.target.value })} aria-label={`Special date ${i + 1}`} />
          <input className={`${inputCls} w-40`} placeholder="Reason (optional)" value={o.name} onChange={(e) => set(i, { name: e.target.value })} aria-label={`Special date ${i + 1} reason`} />
          <label className="flex h-10 items-center gap-1 text-xs"><input type="checkbox" checked={o.closed} onChange={(e) => set(i, { closed: e.target.checked })} /> Closed</label>
          {o.closed && (
            <label className="flex h-10 items-center gap-1 text-xs text-ink-muted">until
              <input type="date" className={`${inputCls} w-40`} value={o.endDate || ''} min={o.date || undefined} onChange={(e) => set(i, { endDate: e.target.value })} aria-label={`Special date ${i + 1} closed until`} />
            </label>
          )}
          {!o.closed &&<WindowsEditor label={`Special date ${i + 1}`} value={o.windows.length ? o.windows : [{ start: '10:00', end: '14:00' }]} onChange={(windows) => set(i, { windows })} />}
          <button type="button" className="ml-auto text-ink-faint hover:text-danger-700" aria-label={`Remove special date ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
        </div>
      ))}
      <Button size="sm" variant="secondary" type="button" onClick={() => onChange([...value, { date: '', closed: false, windows: [{ start: '10:00', end: '14:00' }], name: '' }])}><Plus size={14} /> Add special date</Button>
    </div>
  );
}

function CalendarCard({ canManage }) {
  const query = usePlatformQuery('support-calendar', '/platform/support/calendar');
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { if (query.data) setForm(calendarForm(query.data)); }, [query.data]);
  const save = usePlatformMutation((body) => api.put('/platform/support/calendar', body), {
    success: (d) => d?.message || 'Business hours saved',
  });
  if (query.isLoading || !form) return <Card title="Business hours">{query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : <Spinner />}</Card>;
  const def = form.default;
  const setDef = (patch) => setForm({ ...form, default: { ...def, ...patch } });
  const setLevel = (level, patch) => setForm({ ...form, levels: { ...form.levels, [level]: { ...form.levels[level], ...patch } } });
  const submit = () => {
    const r = calendarBody(form);
    setError(r.error || null);
    if (r.body) save.mutate(r.body);
  };
  return (
    <Card title="Business hours" subtitle="SLA clocks only run inside these hours. Holidays and closed days do not count. A window that ends before it starts runs past midnight and counts for the day it started. Open tickets are recalculated when you save.">
      <fieldset disabled={!canManage} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Time zone">
            <input className={inputCls} list="d2-zones" value={def.timezone} onChange={(e) => setDef({ timezone: e.target.value })} />
            <datalist id="d2-zones">{COMMON_ZONES.map((z) => <option key={z} value={z} />)}</datalist>
          </Field>
          <Field label="Round the clock">
            <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" checked={def.is24x7} onChange={(e) => setDef({ is24x7: e.target.checked })} /> 24×7 for everyone</label>
          </Field>
        </div>
        {!def.is24x7 && (
          <>
            <Field label="Opening hours" hint="Up to 6 windows a day, e.g. 09:00–13:00 and 14:00–18:00, or a night shift 22:00–06:00.">
              <WindowsEditor label="Opening hours" value={def.windows} onChange={(windows) => setDef({ windows })} />
            </Field>
            <Field label="Working days"><DayPicker label="Working days" value={def.workingDays} onChange={(workingDays) => setDef({ workingDays })} /></Field>
          </>
        )}
        <Field label="Holidays" hint="Closed all day, part of a day, or from one date and time to another, for example 31 Dec 18:00 to 1 Jan 10:00 (up to 31 days). SLA time does not count while closed. Overlapping holidays are merged when you save.">
          <HolidaysEditor value={def.holidays} onChange={(holidays) => setDef({ holidays })} />
        </Field>
        <Field label="Special hours" hint="Different hours on one date. Replaces the normal hours for that day.">
          <OverridesEditor value={def.overrides} onChange={(overrides) => setDef({ overrides })} />
        </Field>
        <div>
          <div className="mb-2 text-sm font-semibold text-ink-strong">By support level</div>
          <div className="space-y-2">
            {LEVELS.map((level) => {
              const o = form.levels[level];
              return (
                <div key={level} className="flex flex-wrap items-start gap-3 rounded-lg border border-line p-2">
                  <span className="w-24 pt-2 text-sm font-medium capitalize">{level}</span>
                  <select className={`${inputCls} w-auto py-1.5`} value={o.mode} onChange={(e) => setLevel(level, { mode: e.target.value })} aria-label={`${level} hours`}>
                    <option value="inherit">Same as above</option>
                    <option value="24x7">24×7</option>
                    <option value="custom">Custom hours</option>
                  </select>
                  {o.mode === 'custom' && (
                    <div className="space-y-2">
                      <WindowsEditor label={`${level}`} value={o.windows} onChange={(windows) => setLevel(level, { windows })} />
                      <DayPicker label={`${level} working days`} value={o.workingDays} onChange={(workingDays) => setLevel(level, { workingDays })} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </fieldset>
      {error && <p className="mt-3 text-sm text-danger-700" role="alert">{error}</p>}
      {canManage && <div className="mt-4 flex justify-end"><Button onClick={submit} loading={save.isPending}>Save business hours</Button></div>}
    </Card>
  );
}
// ---- E1 END ----

function TargetsCard({ canManage }) {
  const query = usePlatformQuery('support-sla', '/platform/support/sla');
  const [targets, setTargets] = useState(null);
  useEffect(() => { if (query.data?.targets) setTargets(JSON.parse(JSON.stringify(query.data.targets))); }, [query.data]);
  const save = usePlatformMutation((body) => api.put('/platform/support/sla', body), { success: 'SLA targets saved' });
  const run = usePlatformMutation(() => api.post('/platform/support/sla/run'), {
    success: (d) => `Checked ${d?.data?.checked ?? 0} ticket(s): ${d?.data?.warnings ?? 0} warning(s), ${d?.data?.breaches ?? 0} breach(es)`,
  });
  if (!targets) return <Card title="SLA targets">{query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : <Spinner />}</Card>;
  const set = (level, p, i, v) => {
    const next = JSON.parse(JSON.stringify(targets));
    next[level][p][i] = Number(v);
    setTargets(next);
  };
  return (
    <Card
      title="SLA targets (business hours)"
      subtitle="First reply / resolution per support level and priority. New tickets use these; existing tickets keep the targets they were raised with."
      actions={canManage && <Button size="sm" variant="secondary" onClick={() => run.mutate()} loading={run.isPending}><Play size={14} /> Run SLA check now</Button>}
    >
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted"><th className="py-1.5 pr-3">Level</th>{PRIORITIES.map((p) => <th key={p} className="px-2 py-1.5 capitalize">{p}</th>)}</tr></thead>
          <tbody>
            {LEVELS.map((level) => (
              <tr key={level} className="border-t border-line">
                <td className="py-2 pr-3 font-medium capitalize">{level}</td>
                {PRIORITIES.map((p) => (
                  <td key={p} className="px-2 py-2">
                    <div className="flex items-center gap-1">
                      <input type="number" min="0.25" step="0.25" className={`${inputCls} w-16 py-1`} value={targets[level]?.[p]?.[0] ?? ''} onChange={(e) => set(level, p, 0, e.target.value)} disabled={!canManage} aria-label={`${level} ${p} first reply hours`} />
                      <span className="text-ink-faint">/</span>
                      <input type="number" min="0.25" step="0.25" className={`${inputCls} w-16 py-1`} value={targets[level]?.[p]?.[1] ?? ''} onChange={(e) => set(level, p, 1, e.target.value)} disabled={!canManage} aria-label={`${level} ${p} resolution hours`} />
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canManage && <div className="mt-4 flex justify-end"><Button onClick={() => save.mutate(targets)} loading={save.isPending}>Save targets</Button></div>}
    </Card>
  );
}

export function SupportSettingsPage() {
  const { can } = usePlatformAccess();
  const canManage = can('support.manage');
  return (
    <div className="space-y-4">
      <ConsoleHeader
        theme="sky"
        icon={CalendarClock}
        title="Business hours & SLA"
        subtitle="When the support clock runs, and how long each kind of ticket may take"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Support Desk', to: '/app/support-desk' }, { label: 'Business hours & SLA' }]}
        actions={<Link className={consoleBtn.ghost} to="/app/support-alerts"><BellRing size={16} /> My alerts</Link>}
      />
      <CalendarCard canManage={canManage} />
      <TargetsCard canManage={canManage} />
    </div>
  );
}

// ------------------------------------------------------------------ alerts + preferences

const LEVEL_TONE = { info: 'blue', warning: 'amber', critical: 'red', success: 'green' };

function PreferencesCard() {
  const query = usePlatformQuery('support-alert-prefs', '/platform/me/notification-preferences');
  const [prefs, setPrefs] = useState(null);
  useEffect(() => { if (query.data?.prefs) setPrefs(query.data.prefs); }, [query.data]);
  const save = usePlatformMutation((body) => api.put('/platform/me/notification-preferences', body), { success: 'Preferences saved' });
  if (!prefs) return <Card title="How I get alerts">{query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : <Spinner />}</Card>;
  const toggle = (event, channel) => setPrefs({ ...prefs, [event]: { ...prefs[event], [channel]: !prefs[event][channel] } });
  return (
    <Card title="How I get alerts" subtitle="Alerts go to the ticket's assignee, or to everyone who manages support when nobody is assigned. Email needs platform email to be configured.">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted"><th className="py-1.5 pr-3">Event</th><th className="px-3">In app</th><th className="px-3">Live pop-up</th><th className="px-3">Email</th></tr></thead>
          <tbody>
            {(query.data.events || []).map((e) => (
              <tr key={e.key} className="border-t border-line">
                <td className="py-2 pr-3">{e.label}</td>
                {['inApp', 'live', 'email'].map((ch) => (
                  <td key={ch} className="px-3 py-2">
                    <input type="checkbox" checked={Boolean(prefs[e.key]?.[ch])} onChange={() => toggle(e.key, ch)} aria-label={`${e.label} ${ch}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-end"><Button onClick={() => save.mutate({ prefs })} loading={save.isPending}>Save preferences</Button></div>
    </Card>
  );
}

function InboxCard() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const params = useMemo(() => ({ limit: 50, ...(unreadOnly ? { unread: 'true' } : {}) }), [unreadOnly]);
  const query = usePlatformQuery(['support-alerts', unreadOnly], '/platform/me/notifications', params);
  const markAll = usePlatformMutation(() => api.post('/platform/me/notifications/read', { all: true }), { success: 'All alerts marked read' });
  const markOne = usePlatformMutation((id) => api.post('/platform/me/notifications/read', { ids: [id] }));
  const rows = query.data || [];
  return (
    <Card
      title="My support alerts"
      actions={(
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-ink-soft"><input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} /> Unread only</label>
          <Button size="sm" variant="secondary" onClick={() => markAll.mutate()} loading={markAll.isPending}><CheckCheck size={14} /> Mark all read</Button>
        </div>
      )}
    >
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {!query.isLoading && !rows.length && <EmptyState icon={BellRing} title="No alerts" description="New tickets, school replies and SLA warnings will show up here." />}
      <ul className="divide-y divide-line">
        {rows.map((n) => (
          <li key={n.id} className={`flex items-start gap-3 py-2.5 ${n.readAt ? 'opacity-70' : ''}`}>
            <Badge tone={LEVEL_TONE[n.level] || 'gray'}>{n.level}</Badge>
            <div className="min-w-0 flex-1">
              <Link to={n.href || '/app/support-desk'} className="font-medium text-ink-strong hover:underline" onClick={() => !n.readAt && markOne.mutate(n.id)}>{n.title}</Link>
              {n.body && <p className="truncate text-xs text-ink-muted">{n.body}</p>}
            </div>
            <span className="shrink-0 text-xs text-ink-faint">{formatWhen(n.createdAt)}</span>
            {!n.readAt && <button type="button" className="shrink-0 text-xs text-primary hover:underline" onClick={() => markOne.mutate(n.id)}>Mark read</button>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function SupportAlertsPage() {
  return (
    <div className="space-y-4">
      <ConsoleHeader
        theme="sky"
        icon={BellRing}
        title="Support alerts"
        subtitle="New tickets, school replies, reopened tickets and SLA warnings for you"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Support Desk', to: '/app/support-desk' }, { label: 'Alerts' }]}
        actions={<Link className={consoleBtn.ghost} to="/app/support-settings"><CalendarClock size={16} /> Business hours &amp; SLA</Link>}
      />
      <InboxCard />
      <PreferencesCard />
    </div>
  );
}
