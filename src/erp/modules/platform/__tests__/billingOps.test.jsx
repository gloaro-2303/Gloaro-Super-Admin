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
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  errorMessage: (e) => e?.response?.data?.message || e?.message || 'error',
}));
// eslint-disable-next-line import/first
import { api } from '../../../api';
// eslint-disable-next-line import/first
import { couponPayload, opsSettingsPayload } from '../billing-ops/BillingOpsPage';
// eslint-disable-next-line import/first
import { expensePayload, PnlPage } from '../finance/FinancePages';
// eslint-disable-next-line import/first
import { SchoolBillingPage } from '../billing-ops/SchoolBillingPage';
// eslint-disable-next-line import/first
import { payWithRazorpay } from '../billing-ops/lib';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderPage(node) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<Provider store={createAppStore()}><QueryClientProvider client={client}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider></Provider>);
}

describe('payload builders', () => {
  it('coupon form → API body (numbers, empty optional fields dropped)', () => {
    const body = couponPayload({ code: ' launch ', description: '', type: 'percent', value: '20', maxDiscount: '', minAmount: '500', validFrom: '', validUntil: '2027-01-31', maxRedemptions: '', perSchoolLimit: '1', planIds: ['p1'], cycles: [], isPublic: true });
    expect(body).toEqual({
      code: 'launch', description: undefined, type: 'percent', value: 20, maxDiscount: undefined, minAmount: 500, validFrom: undefined, validUntil: '2027-01-31', maxRedemptions: undefined, perSchoolLimit: 1, planIds: ['p1'], cycles: [], isPublic: true,
    });
  });

  it('dunning schedule text → number list', () => {
    const body = opsSettingsPayload({ dunningOffsets: '-7, -3, 0, x, 7', messagingRates: { sms: '0.25' }, autoApproveUpgrades: 1 });
    expect(body.dunningOffsets).toEqual([-7, -3, 0, 7]);
    expect(body.messagingRates).toEqual({ sms: 0.25 });
    expect(body.autoApproveUpgrades).toBe(true);
  });

  it('expense form: capitalised + recurring + plan allocation', () => {
    const body = expensePayload({
      date: '2026-12-01', categoryId: 'c', vendor: '', description: ' Build ', amount: '24000', taxAmount: '', paymentMethod: '', reference: '', isPaid: true,
      costType: 'recurring', recurrence: 'quarterly', recurrenceEnd: '', allocationType: 'plan', schoolId: 's', planId: 'p', isCapitalized: true, amortizationMonths: '12', notes: '',
    });
    expect(body).toMatchObject({ description: 'Build', amount: 24000, taxAmount: 0, recurrence: 'quarterly', recurrenceEnd: null, allocationType: 'plan', planId: 'p', schoolId: null, isCapitalized: true, amortizationMonths: 12 });
    const shared = expensePayload({ date: '2026-12-01', categoryId: 'c', description: 'x', amount: '1', costType: 'one_time', allocationType: '', isCapitalized: false });
    expect(shared).toMatchObject({ allocationType: null, schoolId: null, planId: null, amortizationMonths: null });
    expect(shared.recurrence).toBeUndefined();
  });
});

describe('Razorpay checkout helper', () => {
  it('refuses to fake a checkout in mock mode', async () => {
    const createOrder = vi.fn().mockResolvedValue({ data: { data: { keyId: 'rzp_test_mock', orderId: 'order_1', amount: 100, currency: 'INR' } } });
    await expect(payWithRazorpay({ createOrder, verify: vi.fn() })).rejects.toThrow(/test-mock/);
  });

  it('opens checkout and verifies the signature on the server', async () => {
    const verify = vi.fn().mockResolvedValue({ data: { data: { status: 'paid' } } });
    window.Razorpay = vi.fn().mockImplementation((opts) => ({
      on: vi.fn(),
      open: () => opts.handler({ razorpay_order_id: opts.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: 'sig' }),
    }));
    const createOrder = vi.fn().mockResolvedValue({ data: { data: { keyId: 'rzp_test_abc', orderId: 'order_9', amount: 11800, currency: 'INR' } } });
    const res = await payWithRazorpay({ createOrder, verify });
    expect(res).toEqual({ status: 'paid' });
    expect(verify).toHaveBeenCalledWith({ orderId: 'order_9', paymentId: 'pay_1', signature: 'sig' });
    delete window.Razorpay;
  });
});

const PNL = {
  period: { months: ['2026-12'] },
  revenue: { recognized: 12800, billed: 14000, collectedGross: 15104, outputGst: 2304, refunds: 236, collectionRate: 91.43 },
  expenses: { direct: 3043.6, operating: 8600, taxes: 500, total: 12143.6, amortisation: 2000 },
  grossProfit: 9756.4, operatingProfit: 1156.4, netProfit: 656.4,
  margins: { gross: 76.22, operating: 9.03, net: 5.13 },
  breakdown: [{ categoryId: 'c1', key: 'salaries', name: 'Salaries', kind: 'operating', amount: 5000, inputTax: 0, share: 41.17, budget: 4000, variance: -1000, overBudget: true }],
  trend: [{ month: '2026-12', revenue: 12800, expenses: 12143.6, profit: 656.4, collected: 15104, paidOut: 30000, netCash: -14896 }],
  cashFlow: { collected: 15104, paidOut: 30000, net: -14896 },
  kpis: {
    basisMonths: ['2026-09', '2026-10', '2026-11'], monthlyRevenue: 666.67, monthlyFixedCosts: 333.33, monthlyVariableCosts: 100, monthlyProfit: 233.33, grossBurnRate: 433.33, netBurnRate: 0,
    payingSchools: 1, arpu: 666.67, variableCostPerSchool: 100, contributionPerSchool: 566.67, schoolsToBreakEven: 1, additionalSchoolsNeeded: 0, cumulativeResult: -20000, monthsToBreakEven: 86,
  },
};

describe('P&L page', () => {
  it('renders the statement, budget overspend and break-even from the API', async () => {
    api.get.mockImplementation((url) => Promise.resolve({ data: { data: url === '/platform/me' ? { permissions: ['billing.expenses.view'] } : PNL } }));
    renderPage(<PnlPage />);
    expect((await screen.findAllByText('Net profit')).length).toBeGreaterThan(0);
    expect(api.get).toHaveBeenCalledWith('/platform/finance/pnl', { params: { range: 'month' } });
    expect(screen.getAllByText('₹656.4').length).toBeGreaterThan(0);
    expect(screen.getByText('Schools to break even')).toBeTruthy();
    expect(screen.getByText(/₹-1,000|-₹1,000/)).toBeTruthy();
    expect(screen.getByText(/incl\. ₹2,000 amortised project cost/)).toBeTruthy();
  });
});

const OVERVIEW = {
  school: { id: 's1', name: 'Sunrise', code: 'SUN', status: 'payment_pending' },
  subscription: { planId: 'p1', planName: 'Gold', planCode: 'GOLD', status: 'active', billingCycle: 'annual', endDate: '2027-04-01', daysLeft: 112, autoRenew: true },
  entitlement: { perStudentMonthly: 20 },
  usage: { student: { used: 850, limit: 1000 }, staff: { used: 75, limit: 100 } },
  nextCycleEstimate: { subtotal: 204000, discount: 0, taxable: 204000, tax: 36720, total: 240720, gst: { type: 'inter' }, perMonth: 20060 },
  outstanding: { count: 1, balance: 11800, invoices: [] },
  gateway: { configured: true, mode: 'test' },
};

describe('School billing page', () => {
  it('shows plan, outstanding banner and a Pay button per open invoice', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/school/billing/overview') return Promise.resolve({ data: { data: OVERVIEW } });
      if (url === '/school/billing/invoices') return Promise.resolve({ data: { data: [{ id: 'i1', code: 'INV-1', status: 'issued', totalAmount: 11800, amountPaid: 0, balance: 11800, issuedAt: '2026-12-01' }, { id: 'i2', code: 'INV-0', status: 'paid', totalAmount: 5000, amountPaid: 5000, balance: 0 }] } });
      return Promise.resolve({ data: { data: [] } });
    });
    renderPage(<SchoolBillingPage />);
    expect(await screen.findByText('Gold')).toBeTruthy();
    expect(screen.getByText(/due on 1 invoice/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Invoices/ }));
    await waitFor(() => expect(screen.getByText('INV-1')).toBeTruthy());
    expect(screen.getAllByRole('button', { name: /Pay ₹11,800/ })).toHaveLength(1);
  });

  it('shows the server error instead of fake data when the API refuses', async () => {
    api.get.mockRejectedValue({ response: { status: 403, data: { message: 'Only the School Admin can open billing' } } });
    renderPage(<SchoolBillingPage />);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
