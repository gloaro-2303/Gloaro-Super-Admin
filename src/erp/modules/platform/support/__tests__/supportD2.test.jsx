import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Markdown, markdownToc, parseMarkdown, safeUrl, slugify } from '../Markdown';
import { calendarBody, calendarForm, crossesMidnight, holidayLabel, holidayPreset, holidayRange, isOvernight, windowProblems } from '../SupportSettingsPages';
import { formatBusinessMinutes, slaBadge } from '../supportLib';
import { insertAt } from '../KnowledgeBasePage';
import { cleanFilters, readLegacyViews } from '../../views/SavedViews';
import { personalToItem } from '../../console/NotificationCenter';

describe('D2 markdown', () => {
  it('parses headings with unique ids, lists, code, tables', () => {
    const blocks = parseMarkdown('# Intro\n\n## Setup\ntext\n## Setup\n- a\n- b\n\n```\n<b>x</b>\n```\n| A | B |\n|---|---|\n| 1 | 2 |');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'heading', 'p', 'heading', 'list', 'code', 'table']);
    expect(blocks[1].id).toBe('setup');
    expect(blocks[3].id).toBe('setup-1');
    expect(blocks[6].rows).toEqual([['1', '2']]);
  });

  it('builds a toc from h2/h3', () => {
    expect(markdownToc('# T\n## One\n### Two\n#### Deep').map((h) => h.text)).toEqual(['One', 'Two']);
    expect(slugify('Hello, World!')).toBe('hello-world');
  });

  it('only allows safe urls', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
    expect(safeUrl('//evil.com/x')).toBeNull();
    expect(safeUrl('http://x.com', { image: true })).toBeNull();
    expect(safeUrl('/api/v1/public/kb/images/a.png', { image: true })).toBe('/api/v1/public/kb/images/a.png');
    expect(safeUrl('https://x.com')).toBe('https://x.com');
    expect(safeUrl('mailto:a@b.c')).toBe('mailto:a@b.c');
  });

  it('never renders raw html', () => {
    const { container } = render(<Markdown source={'<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1)) **bold**'} />);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(container.querySelector('strong').textContent).toBe('bold');
    expect(container.textContent).toContain('<script>');
  });
});

describe('D2 support calendar form', () => {
  it('round-trips API data and builds a valid body', () => {
    const form = calendarForm({ default: { timezone: 'Asia/Kolkata', workingDays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', holidays: ['2026-12-25', '2026-12-25'] }, overrides: { premium: { is24x7: true } } });
    expect(form.levels.premium.mode).toBe('24x7');
    expect(form.levels.standard.mode).toBe('inherit');
    const { body } = calendarBody(form);
    expect(body.default.holidays).toEqual(['2026-12-25']);
    expect(body.levels).toEqual({ premium: { is24x7: true } });
  });

  it('rejects bad windows', () => {
    // E1: end before start is now an overnight window, so overlap is what gets rejected
    const form = calendarForm({});
    form.default.windows = [{ start: '09:00', end: '13:00' }, { start: '12:00', end: '18:00' }];
    expect(calendarBody(form).error).toMatch(/overlap/);
    form.default.windows = [{ start: '09:00', end: '18:00' }];
    form.default.workingDays = [];
    expect(calendarBody(form).error).toMatch(/working day/);
  });

  it('E1: overnight windows, part-day holidays and special hours round-trip', () => {
    const form = calendarForm({
      default: {
        timezone: 'Asia/Kolkata', workingDays: [1, 2, 3, 4, 5],
        windows: [{ start: '09:00', end: '13:00' }, { start: '22:00', end: '06:00' }],
        holidays: ['2026-12-25', { date: '2026-12-31', start: '13:00', end: '24:00', name: 'Half day' }],
        overrides: [{ date: '2026-12-19', windows: [{ start: '10:00', end: '14:00' }] }, { date: '2026-12-24', closed: true }],
      },
    });
    expect(isOvernight(form.default.windows[1])).toBe(true);
    expect(isOvernight({ start: '00:00', end: '24:00' })).toBe(false);
    expect(form.default.holidays[1].partial).toBe(true);
    const { body, error } = calendarBody(form);
    expect(error).toBeUndefined();
    expect(body.default.windows).toEqual([{ start: '09:00', end: '13:00' }, { start: '22:00', end: '06:00' }]);
    expect(body.default.holidays).toEqual(['2026-12-25', { date: '2026-12-31', start: '13:00', end: '24:00', name: 'Half day' }]);
    expect(body.default.overrides).toEqual([{ date: '2026-12-19', windows: [{ start: '10:00', end: '14:00' }] }, { date: '2026-12-24', closed: true }]);
    form.default.overrides.push({ date: '2026-12-19', closed: true, windows: [], name: '' });
    expect(calendarBody(form).error).toMatch(/listed twice/);
    expect(windowProblems([{ start: '22:00', end: '06:00' }, { start: '23:00', end: '23:30' }])).toMatch(/overlap/);
  });
});

describe('F3 holiday ranges in the calendar form', () => {
  it('a closure crossing midnight round-trips as a range and is flagged', () => {
    const form = calendarForm({ default: { timezone: 'Asia/Kolkata', workingDays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00',
      holidays: [{ startDate: '2026-12-31', startTime: '18:00', endDate: '2027-01-01', endTime: '10:00', name: 'New Year' }] } });
    const h = form.default.holidays[0];
    expect(crossesMidnight(h)).toBe(true);
    expect(holidayLabel(h)).toBe('2026-12-31 18:00 → 2027-01-01 10:00');
    const { body, error } = calendarBody(form);
    expect(error).toBeUndefined();
    expect(body.default.holidays).toEqual([{ startDate: '2026-12-31', startTime: '18:00', endDate: '2027-01-01', endTime: '10:00', name: 'New Year' }]);
  });

  it('legacy shapes load as rows and go back in their compact shape', () => {
    const form = calendarForm({ default: { holidays: ['2026-12-25', { date: '2026-12-31', start: '13:00', end: '24:00' }] } });
    expect(form.default.holidays[0]).toMatchObject({ startDate: '2026-12-25', allDay: true });
    expect(crossesMidnight(form.default.holidays[1])).toBe(false);
    expect(calendarBody(form).body.default.holidays).toEqual(['2026-12-25', { date: '2026-12-31', start: '13:00', end: '24:00' }]);
  });

  it('a single date with an earlier end time ends the next morning; bad ranges are refused', () => {
    expect(holidayRange({ startDate: '2026-12-31', startTime: '18:00', endTime: '10:00' }).b - holidayRange({ startDate: '2026-12-31', startTime: '18:00', endTime: '10:00' }).a).toBe(16 * 60);
    expect(holidayRange({ startDate: '2027-01-02', startTime: '10:00', endDate: '2027-01-01', endTime: '09:00' }).error).toMatch(/end after/);
    expect(holidayRange({ startDate: '2026-12-01', endDate: '2027-01-15', allDay: true }).error).toMatch(/31 days/);
    const form = calendarForm({});
    form.default.holidays = [{ startDate: '2027-01-02', startTime: '10:00', endDate: '2027-01-01', endTime: '09:00', allDay: false, name: 'Oops' }];
    expect(calendarBody(form).error).toMatch(/Oops.*end after/);
  });

  it('presets and multi-date closures', () => {
    expect(holidayPreset('eve-overnight', '2026-12-31')).toMatchObject({ startTime: '18:00', endDate: '2027-01-01', endTime: '10:00' });
    expect(holidayPreset('long-weekend', '2026-12-24')).toMatchObject({ endDate: '2026-12-26', allDay: true });
    const form = calendarForm({ default: { overrides: [{ date: '2026-12-21', endDate: '2026-12-23', closed: true, name: 'Audit' }] } });
    expect(calendarBody(form).body.default.overrides).toEqual([{ date: '2026-12-21', closed: true, endDate: '2026-12-23', name: 'Audit' }]);
    form.default.overrides.push({ date: '2026-12-22', endDate: '', closed: true, windows: [], name: '' });
    expect(calendarBody(form).error).toMatch(/2026-12-22 is listed twice/);
  });
});

describe('D2 SLA badge and helpers', () => {
  it('formats business minutes', () => {
    expect(formatBusinessMinutes(45)).toBe('45m');
    expect(formatBusinessMinutes(180)).toBe('3h');
    expect(formatBusinessMinutes(200)).toBe('3h 20m');
  });

  it('shows paused and business-time states', () => {
    expect(slaBadge({ status: 'waiting_on_school', sla: { paused: true } }).text).toMatch(/paused/);
    expect(slaBadge({ status: 'open', sla: { firstResponseRemainingMin: 90 } })).toEqual({ tone: 'amber', text: 'First reply in 1h 30m business time' });
    expect(slaBadge({ status: 'open', firstRespondedAt: 'x', sla: { resolutionRemainingMin: -5 } }).text).toBe('Resolve overdue');
  });

  it('insertAt wraps the selection', () => {
    expect(insertAt('hello world', 6, 11, '**', '**')).toEqual({ value: 'hello **world**', cursor: 15 });
    expect(insertAt('', 0, 0, '[', '](https://)', 'link').value).toBe('[link](https://)');
  });

  it('maps a personal notification to a bell item', () => {
    const it2 = personalToItem({ id: 'n1', title: 'Reply', level: 'warning', href: '/app/support-desk?ticket=t', createdAt: '2026-12-11T00:00:00Z', readAt: null });
    expect(it2).toMatchObject({ id: 'me:n1', personalId: 'n1', unread: true, personal: true, level: 'warning' });
  });
});

describe('D2 saved views helpers', () => {
  afterEach(() => window.localStorage.clear());
  it('cleans empty filters', () => {
    expect(cleanFilters({ a: '', b: null, c: 'x', d: 0 })).toEqual({ c: 'x', d: 0 });
  });
  it('reads legacy views safely', () => {
    expect(readLegacyViews('k')).toEqual([]);
    window.localStorage.setItem('k', JSON.stringify([{ name: 'Mine', filters: { q: 'a' } }, { bad: 1 }]));
    expect(readLegacyViews('k')).toEqual([{ name: 'Mine', filters: { q: 'a' } }]);
    window.localStorage.setItem('k', '{not json');
    expect(readLegacyViews('k')).toEqual([]);
  });
});
