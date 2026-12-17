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
import { ProvidersPage } from '../ops/ProvidersPage';
// eslint-disable-next-line import/first
import { OperationsPage } from '../ops/OperationsPage';
// eslint-disable-next-line import/first
import { bytes, toLocalInput } from '../ops/opsShared';
// eslint-disable-next-line import/first
import { classifyApiError } from '../../../lib/tenantSignals';
// eslint-disable-next-line import/first
import { maintenanceText } from '../../../components/MaintenanceBanner';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderPage(node, path = '/app/x') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{node}</MemoryRouter></QueryClientProvider>);
}

const ME = { data: { data: { roleKey: 'technical_admin', permissions: ['ops.view', 'ops.manage', 'providers.manage', 'settings.manage', 'exports.manage'] } } };

describe('C3 helpers', () => {
  it('formats bytes and datetime-local values', () => {
    expect(bytes(512)).toBe('512 B');
    expect(bytes(1536)).toBe('1.5 KB');
    expect(bytes(5 * 1024 ** 3)).toBe('5.0 GB');
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('2026-12-10T10:05:00')).toMatch(/^2026-12-10T10:05$/);
  });

  it('classifies 503 MAINTENANCE for the banner and builds the message', () => {
    expect(classifyApiError({ response: { status: 503, data: { code: 'MAINTENANCE' } } })).toBe('maintenance');
    expect(classifyApiError({ response: { status: 503, data: { code: 'OTHER' } } })).toBeNull();
    expect(maintenanceText({ message: 'Upgrading' })).toBe('Upgrading');
    expect(maintenanceText({ message: 'Upgrading', eta: '2026-12-11T10:00:00Z' })).toMatch(/^Upgrading Expected back by /);
  });
});

describe('ProvidersPage', () => {
  const providers = [{
    provider: 'msg91', label: 'MSG91 SMS', kind: 'sms', enabled: true, configured: true, missing: [],
    settings: { senderId: 'GVSCHL', templateId: null, defaultCountryCode: '91', baseUrl: null }, settingFields: ['senderId', 'templateId', 'defaultCountryCode', 'baseUrl'],
    secrets: { authKey: '••••••••' }, secretFields: ['authKey'], lastTestAt: null,
  }];

  it('shows masked secrets only and sends a changed secret on save', async () => {
    api.get.mockImplementation((url) => Promise.resolve(url === '/platform/me' ? ME : { data: { data: providers } }));
    api.put.mockResolvedValue({ data: { data: providers[0] } });
    renderPage(<ProvidersPage />);
    expect(await screen.findByText('MSG91 SMS')).toBeTruthy();
    expect(screen.getByText(/Stored: ••••••••/)).toBeTruthy();
    const secret = document.querySelector('input[type="password"]');
    expect(secret.value).toBe('');
    fireEvent.change(secret, { target: { value: 'new-auth-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [url, body] = api.put.mock.calls[0];
    expect(url).toBe('/platform/providers/msg91');
    expect(body.secrets).toEqual({ authKey: 'new-auth-key' });
    expect(body.settings.senderId).toBe('GVSCHL');
  });

  it('does not resend secrets when left blank', async () => {
    api.get.mockImplementation((url) => Promise.resolve(url === '/platform/me' ? ME : { data: { data: providers } }));
    api.put.mockResolvedValue({ data: { data: providers[0] } });
    renderPage(<ProvidersPage />);
    await screen.findByText('MSG91 SMS');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put.mock.calls[0][1].secrets).toBeUndefined();
  });
});

describe('OperationsPage', () => {
  it('renders real jobs data and retries failed deliveries', async () => {
    const jobs = {
      workers: [{ name: 'ops', label: 'Ops metrics', enabled: true, status: 'healthy', intervalMs: 60000, lastRunAt: '2026-12-10T10:00:00Z', nextRunAt: null, durationMs: 12, error: null }],
      queue: { outbox: { processed: 3 }, deliveries: [{ channel: 'sms', status: 'failed', count: 2 }], failed24h: 2, oldestPendingAt: null },
      exports: {},
      checkedAt: '2026-12-10T10:00:00Z',
    };
    api.get.mockImplementation((url) => Promise.resolve(url === '/platform/me' ? ME : { data: { data: jobs } }));
    api.post.mockResolvedValue({ data: { data: { deliveries: 2, outbox: 0 }, message: '2 delivery(ies) queued for retry' } });
    renderPage(<OperationsPage />, '/app/operations?tab=jobs');
    expect(await screen.findByText('Ops metrics')).toBeTruthy();
    expect(screen.getByText('healthy')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Retry failed/ }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/platform/ops/queue/retry-failed', { sinceHours: 72 }));
  });
});
