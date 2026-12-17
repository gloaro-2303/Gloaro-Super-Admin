import { describe, expect, it } from 'vitest';
import {
  bulkPayload, bulkScope, bytesText, groupTypeLabel, heatClass, pctText, scopeParams,
} from '../data-hub/lib';

describe('data hub scope helpers (F2)', () => {
  it('turns the saved filter into list query params', () => {
    expect(scopeParams(null)).toEqual({});
    expect(scopeParams({ groupIds: [] })).toEqual({});
    expect(scopeParams({ groupIds: ['a', 'b'], groupMatch: 'any', includeSubgroups: true })).toEqual({ groupIds: 'a,b' });
    expect(scopeParams({ groupIds: ['a', 'b'], groupMatch: 'all', includeSubgroups: false }))
      .toEqual({ groupIds: 'a,b', groupMatch: 'all', includeSubgroups: 'false' });
  });

  it('builds the bulk scope body', () => {
    expect(bulkScope({ groupIds: ['g1'] })).toEqual({ groupIds: ['g1'], groupMatch: 'any', includeSubgroups: true });
    expect(bulkScope({ groupIds: ['g1'], groupMatch: 'all', includeSubgroups: false })).toEqual({ groupIds: ['g1'], groupMatch: 'all', includeSubgroups: false });
  });
});

describe('bulk payloads', () => {
  it('maps each action form to the API payload', () => {
    expect(bulkPayload('assign_plan', { planId: 'p' })).toEqual({ planId: 'p', billingCycle: 'annual' });
    expect(bulkPayload('module_override', { moduleKey: 'transport', mode: 'off' })).toEqual({ changes: [{ key: 'transport', mode: 'off' }] });
    expect(bulkPayload('communication', { channel: 'smsEnabled', channelOn: 'off' })).toEqual({ smsEnabled: false });
    expect(bulkPayload('communication', { channel: 'smsEnabled', channelOn: 'on' })).toEqual({ smsEnabled: true });
    expect(bulkPayload('limits', { studentLimit: '500', staffLimit: '', studentPolicy: 'soft' })).toEqual({ studentLimit: 500, studentPolicy: 'soft' });
    expect(bulkPayload('maintenance', { clear: true })).toEqual({ clear: true });
    expect(bulkPayload('maintenance', { message: 'Upgrade' })).toEqual({ active: true, message: 'Upgrade' });
    expect(bulkPayload('announcement', { title: 'T', body: 'B' })).toEqual({ title: 'T', body: 'B', channels: ['in_app'], recipients: 'admins' });
  });
});

describe('formatting', () => {
  it('formats percentages, bytes, heat cells and group types', () => {
    expect(pctText(null)).toBe('—');
    expect(pctText(75)).toBe('75%');
    expect(pctText(66.66)).toBe('66.7%');
    expect(bytesText(512)).toBe('512 B');
    expect(bytesText(1536)).toBe('1.5 KB');
    expect(bytesText(5 * 1024 ** 3)).toBe('5.0 GB');
    expect(heatClass(null)).toContain('bg-surface-sunken');
    expect(heatClass(95)).toContain('bg-success');
    expect(heatClass(40)).toContain('danger');
    expect(groupTypeLabel('region')).toBe('Region');
    expect(groupTypeLabel(undefined)).toBe('Custom');
  });
});
