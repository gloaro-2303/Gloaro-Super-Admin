import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import {
  cleanup, fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { createAppStore } from '../../../store';

vi.mock('../../../api', () => ({
  API_ORIGIN: 'http://api.test',
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  errorMessage: (e) => e?.response?.data?.message || e?.message || 'error',
}));
// eslint-disable-next-line import/first
import { api } from '../../../api';
// eslint-disable-next-line import/first
import {
  DynamicFields, configPayload, initialValues, missingRequired,
} from '../marketplace/shared';
// eslint-disable-next-line import/first
import { entryPayload } from '../marketplace/MarketplaceAdminPage';
// eslint-disable-next-line import/first
import { SchoolIntegrationsPage } from '../marketplace/SchoolIntegrationsPage';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderPage(node) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<Provider store={createAppStore()}><QueryClientProvider client={client}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider></Provider>);
}

const FIELDS = [
  { key: 'host', label: 'SMTP host', type: 'text', required: true },
  { key: 'port', label: 'Port', type: 'number', default: 587 },
  { key: 'secure', label: 'Secure', type: 'boolean' },
  { key: 'mode', label: 'Mode', type: 'select', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], required: true, default: 'a' },
  { key: 'password', label: 'Password', type: 'password', secret: true },
];

describe('dynamic config form helpers', () => {
  it('initial values: stored settings, then defaults; secrets always blank', () => {
    expect(initialValues(FIELDS, { host: 'smtp.x', password: 'leak?' })).toEqual({ host: 'smtp.x', port: 587, secure: false, mode: 'a', password: '' });
  });

  it('payload: numbers coerced, blank optional → null, blank secret omitted (keeps), cleared secret → null', () => {
    const v = { host: ' smtp.y ', port: '2525', secure: true, mode: 'b', password: '' };
    expect(configPayload(FIELDS, v)).toEqual({ host: 'smtp.y', port: 2525, secure: true, mode: 'b' });
    expect(configPayload(FIELDS, { ...v, password: 'new-pass ' })).toMatchObject({ password: 'new-pass' });
    expect(configPayload(FIELDS, v, { password: true })).toMatchObject({ password: null });
    expect(configPayload(FIELDS, { ...v, port: '' }).port).toBeNull();
  });

  it('required: a stored secret counts as present', () => {
    const fields = [{ key: 'token', label: 'Token', type: 'password', secret: true, required: true }];
    expect(missingRequired(fields, { token: '' }, {})).toEqual(['Token']);
    expect(missingRequired(fields, { token: '' }, { token: { set: true, hint: '…abcd' } })).toEqual([]);
  });

  it('renders every field type; a saved secret shows only its masked hint', () => {
    const onChange = vi.fn();
    render(<DynamicFields fields={FIELDS} values={initialValues(FIELDS, { host: 'h' })} onChange={onChange} secrets={{ password: { set: true, hint: '••••word' } }} onClear={() => {}} />);
    const pw = screen.getByLabelText('Password');
    expect(pw.getAttribute('type')).toBe('password');
    expect(pw.value).toBe('');
    expect(pw.getAttribute('placeholder')).toContain('••••word');
    expect(screen.getByLabelText('Mode').tagName).toBe('SELECT');
    fireEvent.change(screen.getByLabelText('SMTP host'), { target: { value: 'smtp.z' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ host: 'smtp.z' }));
    expect(screen.getByText('Remove the saved value')).toBeTruthy();
  });
});

describe('catalogue entry payload', () => {
  it('parses the JSON schema and the plan list; create sends key/scope/connector', () => {
    const body = entryPayload({
      key: 'my-crm', name: ' CRM ', vendor: '', category: 'Developer', description: 'x', logoUrl: '', scope: 'school', connector: 'none', status: 'coming_soon',
      minPlanCode: 'gold', allowedPlanCodes: 'gold, diamond', docsUrl: '', sortOrder: '5', configSchema: '[{"key":"a","type":"text"}]',
    }, { creating: true });
    expect(body).toMatchObject({ key: 'my-crm', name: 'CRM', vendor: null, minPlanCode: 'GOLD', allowedPlanCodes: ['GOLD', 'DIAMOND'], sortOrder: 5, connector: 'none', configSchema: [{ key: 'a', type: 'text' }] });
    expect(() => entryPayload({ ...body, allowedPlanCodes: '', minPlanCode: '', vendor: '', description: '', logoUrl: '', docsUrl: '', configSchema: '{bad' })).toThrow(/valid JSON/);
  });
});

describe('school Integrations page', () => {
  it('shows plan-locked entries with an upgrade prompt, coming-soon without install, and installs an eligible one', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/school/marketplace') {
        return {
          data: {
            data: {
              plan: { code: 'SILVER', name: 'Silver' },
              items: [
                { key: 'outgoing-webhooks', name: 'Outgoing Webhooks', vendor: 'EduSphere', category: 'Developer', description: 'd', status: 'available', configSchema: [], eligibility: { eligible: false, code: 'PLAN_NOT_ELIGIBLE', reason: 'Requires the Gold plan or higher', upgradeTo: 'GOLD' }, install: null },
                { key: 'zoom', name: 'Zoom', vendor: 'Zoom', category: 'Video', description: 'd', status: 'coming_soon', configSchema: [], eligibility: { eligible: false, code: 'COMING_SOON' }, install: null },
                { key: 'tally-export', name: 'Tally Export', vendor: 'Tally', category: 'Accounting', description: 'd', status: 'available', configSchema: [], eligibility: { eligible: true }, install: null },
              ],
            },
          },
        };
      }
      return { data: { data: {} } };
    });
    api.post.mockResolvedValue({ data: { data: {} } });
    renderPage(<SchoolIntegrationsPage />);
    expect(await screen.findByText('Outgoing Webhooks')).toBeTruthy();
    expect(screen.getByText(/upgrade to GOLD/)).toBeTruthy();
    expect(screen.getByText('Plan: Silver')).toBeTruthy();
    const installButtons = screen.getAllByRole('button', { name: 'Install' });
    expect(installButtons).toHaveLength(1); // only Tally: locked + coming-soon have none
    fireEvent.click(installButtons[0]);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/school/marketplace/tally-export/install'));
  });
});
