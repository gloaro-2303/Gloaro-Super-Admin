import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../../api', () => ({ api: { get: vi.fn() } }));
// eslint-disable-next-line import/first
import { api } from '../../../api';
// eslint-disable-next-line import/first
import { usePlatformAccess } from '../lib';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function wrapper({ children }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('usePlatformAccess (GET /platform/me)', () => {
  it('allows everything until the permissions load', () => {
    api.get.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => usePlatformAccess(), { wrapper });
    expect(result.current.can('schools.suspend')).toBe(true);
  });

  it('restricts to the returned permission list once loaded', async () => {
    api.get.mockResolvedValue({ data: { data: { roleKey: 'finance_admin', permissions: ['view', 'billing.view', 'billing.manage', 'plans.pricing'], mfaEnabled: false } } });
    const { result } = renderHook(() => usePlatformAccess(), { wrapper });
    await waitFor(() => expect(result.current.me?.roleKey).toBe('finance_admin'));
    expect(api.get).toHaveBeenCalledWith('/platform/me');
    expect(result.current.can('billing.manage')).toBe(true);
    expect(result.current.can('schools.suspend')).toBe(false);
    expect(result.current.can('billing.view', 'schools.manage')).toBe(false);
  });

  it('fails open when the endpoint errors (server still enforces)', async () => {
    api.get.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => usePlatformAccess(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.can('plans.manage')).toBe(true);
  });
});
