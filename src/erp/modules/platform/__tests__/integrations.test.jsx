import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import {
  cleanup, fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../../api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  API_ORIGIN: 'http://api.test',
  fileUrl: (p) => p,
  errorMessage: (e) => e?.response?.data?.message || 'error',
}));
vi.mock('../../../components/ui/StoreToasts', () => ({ useNotify: () => ({ success: vi.fn(), error: vi.fn() }), StoreToasts: () => null }));
// eslint-disable-next-line import/first
import { api } from '../../../api';
// eslint-disable-next-line import/first
import { IntegrationsPage, changedSecrets } from '../ops/IntegrationsPage';
// eslint-disable-next-line import/first
import { payoutMessage } from '../billing-ops/Refunds';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderPage(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><IntegrationsPage /></MemoryRouter></QueryClientProvider>);
}

const provider = (over) => ({
  enabled: false, configured: false, missing: [], settings: {}, settingFields: [], secrets: {}, secretFields: [], source: null, ...over,
});

const REGISTRY = {
  groups: [
    { key: 'payments' }, { key: 'email' }, { key: 'sms' }, { key: 'whatsapp' }, { key: 'push' },
    { key: 'billing', fields: [{ key: 'gstin', label: 'GSTIN', type: 'text' }] },
    { key: 'costs', fields: [{ key: 'gatewayFeePercent', label: 'Gateway fee %', type: 'number' }] },
    { key: 'infrastructure', fields: [{ key: 'publicAppUrl', label: 'Public app URL', type: 'url' }, { key: 'corsOrigins', label: 'Extra allowed web origins', type: 'origins' }] },
    { key: 'security' },
  ],
  payments: {
    razorpay: {
      ...provider({
        provider: 'razorpay', label: 'Razorpay', enabled: true, configured: true, source: 'console',
        settings: { keyId: 'rzp_test_AAAA', mode: 'test' }, settingFields: ['keyId', 'mode'],
        secrets: { keySecret: '••••0001', webhookSecret: null }, secretFields: ['keySecret', 'webhookSecret'],
      }),
      gateway: { configured: true, enabled: true, mode: 'test', webhookConfigured: false },
      webhookUrl: 'https://api.example.com/api/v1/webhooks/razorpay-platform',
      webhook: { lastAt: '2026-12-11T05:00:00Z', lastStatus: 'ok', lastEvent: 'payment.captured' },
      events: ['payment.captured', 'refund.processed'],
    },
  },
  email: { smtp: provider({ provider: 'smtp', label: 'Platform SMTP', source: 'env' }) },
  sms: {}, whatsapp: {}, push: {},
  billing: { values: { gstin: '33ABCDE1234F1Z5' } },
  costs: { values: { gatewayFeePercent: 2 } },
  infrastructure: {
    values: { publicAppUrl: 'https://erp.example.com', corsOrigins: [] }, sources: { publicAppUrl: 'console' }, secrets: {},
    redisUrlSource: 'env', redis: { status: 'unavailable', url: 'redis://127.0.0.1:6379', fallback: 'in-memory' }, envCorsOrigins: ['http://localhost:5173'],
  },
  security: { ready: true, source: 'file', kid: 'ab12cd34', fingerprint: 'AB12:CD34:EF56:7890', keyFile: '/srv/storage/private/platform-secrets.key', previousKeys: 1 },
};

function mockGet(permissions = ['settings.manage']) {
  api.get.mockImplementation((url) => {
    if (url === '/platform/me') return Promise.resolve({ data: { data: { roleKey: 'x', permissions } } });
    if (url === '/platform/settings/registry') return Promise.resolve({ data: { data: REGISTRY } });
    if (url === '/platform/settings/security-key') return Promise.resolve({ data: { data: { ...REGISTRY.security, staleRecords: 0 } } });
    return Promise.reject(new Error(`unexpected ${url}`));
  });
}

describe('IntegrationsPage (D1)', () => {
  it('shows the webhook URL, last delivery and masked secret only', async () => {
    mockGet();
    renderPage('/app/integrations');
    expect(await screen.findByDisplayValue('https://api.example.com/api/v1/webhooks/razorpay-platform')).toBeTruthy();
    expect(screen.getByText(/Stored: ••••0001/)).toBeTruthy();
    expect(screen.getByText(/^payment.captured · /)).toBeTruthy();
    expect(screen.queryByDisplayValue('secret_alpha_0001')).toBeNull();
  });

  it('saving settings without secrets goes straight through; replacing a secret asks for a reason first', async () => {
    mockGet();
    api.put.mockResolvedValue({ data: { data: REGISTRY } });
    renderPage('/app/integrations');
    await screen.findByDisplayValue('rzp_test_AAAA');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][0]).toBe('/platform/settings/registry/payments');
    expect(api.put.mock.calls[0][1].secrets).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Key secret'), { target: { value: 'new-secret-value' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Change stored credentials')).toBeTruthy();
    expect(api.put).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'new keys from Razorpay' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save credentials' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    expect(api.put.mock.calls[1][1]).toMatchObject({ provider: 'razorpay', secrets: { keySecret: 'new-secret-value' }, confirm: true, reason: 'new keys from Razorpay' });
  });

  it('infrastructure tab shows Redis fallback and sends origins as a list', async () => {
    mockGet();
    api.put.mockResolvedValue({ data: { data: REGISTRY } });
    renderPage('/app/integrations?tab=infrastructure');
    expect(await screen.findByText(/in-memory fallback/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Extra allowed web origins'), { target: { value: 'https://a.example.com\nhttps://b.example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put.mock.calls[0][1].values.corsOrigins).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it('security tab shows the key fingerprint, never the key; read-only roles get no edit buttons', async () => {
    mockGet(['providers.manage']);
    renderPage('/app/integrations?tab=security');
    expect(await screen.findByText('AB12:CD34:EF56:7890')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Rotate master key/ })).toBeNull();
  });
});

describe('refund helpers (D1)', () => {
  it('drops blank secret inputs and explains payouts', () => {
    expect(changedSecrets({ a: '', b: 'x', c: undefined })).toEqual({ b: 'x' });
    expect(payoutMessage({ refunds: [{ method: 'razorpay', amount: 118, status: 'pending' }] })).toMatch(/via Razorpay — pending/);
    expect(payoutMessage({ refunds: [{ method: 'manual', amount: 50, status: 'manual', error: 'Razorpay is not configured' }] })).toMatch(/to pay manually \(Razorpay is not configured\)/);
    expect(payoutMessage({ error: 'boom' })).toBe('Refund not sent: boom');
    expect(payoutMessage(null)).toBeNull();
  });
});
