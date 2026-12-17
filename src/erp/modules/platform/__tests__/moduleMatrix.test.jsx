import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createAppStore } from '../../../store';
import { ModuleMatrix, moduleState, toggleMode, UtilizationBar } from '../components';
import { utilizationLevel } from '../lib';

afterEach(cleanup);

const mod = (over) => ({
  key: 'library', name: 'Library', category: 'Academics', isCore: false, isActive: true, inPlan: true, override: null, enabled: true, source: 'plan', web: true, mobile: true, dependencies: [], ...over,
});

describe('moduleState (inherited vs customised)', () => {
  it('marks plan modules as inherited', () => {
    expect(moduleState(mod())).toMatchObject({ kind: 'inherited-on', customised: false });
    expect(moduleState(mod({ inPlan: false, enabled: false, source: 'not-in-plan' }))).toMatchObject({ kind: 'inherited-off', customised: false });
  });
  it('marks overrides as customised', () => {
    expect(moduleState(mod({ override: { enabled: true }, source: 'override-on' }))).toMatchObject({ kind: 'override-on', customised: true });
    expect(moduleState(mod({ override: { enabled: false }, enabled: false, source: 'override-off' }))).toMatchObject({ kind: 'override-off', customised: true });
  });
  it('core, inactive and dependency states', () => {
    expect(moduleState(mod({ isCore: true, source: 'core' })).kind).toBe('core');
    expect(moduleState(mod({ isActive: false, source: 'inactive' })).kind).toBe('inactive');
    expect(moduleState(mod({ enabled: false, source: 'dependency-off' })).kind).toBe('dependency-off');
  });
});

describe('toggleMode', () => {
  it('returns inherit when the flip lands on the plan default', () => {
    expect(toggleMode(mod({ inPlan: true, enabled: false, override: { enabled: false } }))).toBe('inherit');
    expect(toggleMode(mod({ inPlan: false, enabled: true, override: { enabled: true } }))).toBe('inherit');
  });
  it('returns an explicit override otherwise', () => {
    expect(toggleMode(mod({ inPlan: true, enabled: true }))).toBe('off');
    expect(toggleMode(mod({ inPlan: false, enabled: false }))).toBe('on');
  });
});

describe('<ModuleMatrix>', () => {
  const modules = [
    mod({ key: 'core', name: 'Core', isCore: true, source: 'core', category: 'Core' }),
    mod({ key: 'library', name: 'Library' }),
    mod({ key: 'transport', name: 'Transport', inPlan: false, override: { enabled: true, webEnabled: null, mobileEnabled: false }, source: 'override-on', mobile: false }),
  ];

  it('shows inherited and customised rows and emits PATCH changes', () => {
    const onChange = vi.fn();
    render(<Provider store={createAppStore()}><ModuleMatrix modules={modules} onChange={onChange} /></Provider>);
    expect(screen.getByTestId('module-row-library').dataset.state).toBe('inherited-on');
    expect(screen.getByTestId('module-row-transport').dataset.state).toBe('override-on');
    // Core cannot be changed.
    expect(within(screen.getByTestId('module-row-core')).getByLabelText('Core setting').disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Library setting'), { target: { value: 'off' } });
    expect(onChange).toHaveBeenLastCalledWith([{ key: 'library', mode: 'off' }]);

    fireEvent.change(screen.getByLabelText('Transport mobile access'), { target: { value: 'inherit' } });
    expect(onChange).toHaveBeenLastCalledWith([{ key: 'transport', mode: 'on', mobileEnabled: null }]);
  });

  it('filters to customised modules only', () => {
    render(<Provider store={createAppStore()}><ModuleMatrix modules={modules} onChange={() => {}} /></Provider>);
    fireEvent.click(screen.getByRole('button', { name: /customised \(1\)/i }));
    expect(screen.queryByTestId('module-row-library')).toBeNull();
    expect(screen.getByTestId('module-row-transport')).toBeTruthy();
  });
});

describe('utilization bands (§7)', () => {
  it.each([[69, 'normal'], [70, 'approaching'], [89, 'approaching'], [90, 'critical'], [99, 'critical'], [100, 'reached'], [120, 'reached']])('%i of 100 → %s', (used, level) => {
    expect(utilizationLevel(used, 100)).toBe(level);
  });
  it('unlimited is always normal', () => {
    expect(utilizationLevel(5000, null)).toBe('normal');
    expect(utilizationLevel(0, 0)).toBe('reached');
  });
  it('renders the band on the bar', () => {
    const { container } = render(<Provider store={createAppStore()}><UtilizationBar label="Students" used={850} limit={1000} /></Provider>);
    expect(container.querySelector('[data-level]').dataset.level).toBe('approaching');
    expect(screen.getByText(/850 \/ 1,000/)).toBeTruthy();
  });
});
