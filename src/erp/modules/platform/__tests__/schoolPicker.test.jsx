import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import {
  cleanup, fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../../api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  API_ORIGIN: 'http://api.test',
  fileUrl: (p) => p,
  errorMessage: (e) => e?.response?.data?.message || 'error',
}));
// eslint-disable-next-line import/first
import { api } from '../../../api';
// eslint-disable-next-line import/first
import { SchoolPicker } from '../SchoolPicker';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const school = (n) => ({ id: `id-${n}`, code: `SC${n}`, name: `School ${n}`, status: 'active', city: 'Chennai' });

function renderPicker(props) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><SchoolPicker {...props} /></QueryClientProvider>);
}

describe('SchoolPicker (F1: server-side search at any number of schools)', () => {
  it('searches /platform/schools/options instead of downloading every school', async () => {
    api.get.mockImplementation(async (url, { params }) => {
      expect(url).toBe('/platform/schools/options');
      const items = params.q ? [school(742)] : [school(1), school(2)];
      return { data: { data: { items, total: params.q ? 1 : 742 } } };
    });
    const onChange = vi.fn();
    renderPicker({ value: '', onChange });
    fireEvent.focus(screen.getByRole('combobox'));
    expect(await screen.findByText('School 1')).toBeTruthy();
    expect(screen.getByText(/Showing 2 of 742/)).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '742' } });
    const option = await screen.findByText('School 742');
    expect(api.get).toHaveBeenCalledWith('/platform/schools/options', { params: expect.objectContaining({ q: '742', limit: 20 }) });
    fireEvent.mouseDown(option);
    expect(onChange).toHaveBeenCalledWith('id-742');
  });

  it('multiple mode toggles ids and shows labels for the current selection', async () => {
    api.get.mockImplementation(async (_url, { params }) => {
      if (params.ids) return { data: { data: { items: params.ids.split(',').map((id) => school(id.slice(3))), total: 1 } } };
      return { data: { data: { items: [school(1), school(2)], total: 2 } } };
    });
    const onChange = vi.fn();
    renderPicker({ multiple: true, value: ['id-1'], onChange });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove School 1' })).toBeTruthy());
    fireEvent.focus(screen.getByRole('combobox'));
    fireEvent.mouseDown(await screen.findByText('School 2'));
    expect(onChange).toHaveBeenCalledWith(['id-1', 'id-2']);
  });
});
