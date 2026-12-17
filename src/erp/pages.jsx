import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calendar, CheckCircle2, Clock, FileText, GraduationCap, IndianRupee, Users, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errorMessage } from './api';
import { useAuth } from './auth';
import { NotificationInbox } from './notifications/NotificationInbox';
import { Cards, Page, Table, buttonClass, fieldClass } from './shell';
import { Badge, Button, DataTable, PageHeader, StatCard, StatusPill, StudentIdLink } from './components/ui';
import { CountUp } from './components/ui/CountUp';

function useResource(key, url, enabled = true) {
  return useQuery({
    queryKey: [key],
    queryFn: async () => (await api.get(url)).data.data,
    enabled,
  });
}

function hello() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function longDate(value = new Date()) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

const STAT_STYLE = {
  blue: { icon: Users, className: 'bg-[#3B6EF5]' },
  purple: { icon: GraduationCap, className: 'bg-[#7C5CFC]' },
  orange: { icon: IndianRupee, className: 'bg-[#F59E0B]' },
  green: { icon: Wallet, className: 'bg-[#16A34A]' },
};

function formatMetric(card) {
  const amount = Number(card.value || 0);
  if (card.kind === 'money') return `₹${amount.toLocaleString('en-IN')}`;
  return amount.toLocaleString('en-IN');
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const query = useResource('dashboard', '/dashboard');
  const data = query.data;
  if (query.isLoading) return <p className="text-sm text-[#667085]">Loading dashboard…</p>;
  if (query.isError) return <p className="text-sm text-red-600">{errorMessage(query.error)}</p>;

  if (data.role === 'admin') {
    const cards = (data.cards || []).slice(0, 4);
    return (
      <section className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight">{hello()}, {user.firstName} <span aria-hidden="true">👋</span></h1>
            <p className="mt-1 text-sm text-[#667085]">Here's your school overview for today, {longDate()}.</p>
          </div>
          <button className={`${buttonClass} shrink-0 whitespace-nowrap`} onClick={() => navigate('/app/admissions/new')}>+ Add Student</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => {
            const style = STAT_STYLE[card.tone] || STAT_STYLE.blue;
            const Icon = style.icon;
            return (
              <div key={card.label} className={`flex items-center justify-between rounded-2xl px-5 py-4 text-white shadow-sm ${style.className}`}>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-white/80">{card.label}</div>
                  <div className="mt-2 text-3xl font-bold tracking-tight"><CountUp value={formatMetric(card)} /></div>
                </div>
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/20">
                  <Icon size={20} />
                </span>
              </div>
            );
          })}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <h2 className="font-semibold">Weekly Attendance</h2>
            <div className="mt-4 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.weekly || []}>
                  <XAxis dataKey="day" tick={{ fill: '#667085', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#667085', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar animationDuration={1000} dataKey="present" fill="#22C55E" radius={[6, 6, 0, 0]} />
                  <Bar animationDuration={1000} dataKey="absent" fill="#FCA5A5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <h2 className="font-semibold">Academic Trend</h2>
            <div className="mt-4 h-56">
              {(data.trend || []).length === 0 ? (
                <p className="text-sm text-[#667085]">Subject averages appear after marks are entered.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trend}>
                    <XAxis dataKey="subject" tick={{ fill: '#667085', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#667085', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Area animationDuration={1000} type="monotone" dataKey="score" stroke="#2563EB" fill="#DBEAFE" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <Page title={`${hello()}, ${user.firstName}`} subtitle={user.school?.name || 'Platform overview'}>
      <Cards items={(data.cards || []).map((card) => ({ ...card, value: typeof card.value === 'number' && String(card.label).includes('Revenue') ? `₹${card.value.toLocaleString('en-IN')}` : card.value }))} />
      {data.role === 'parent' && (
        <div className="grid md:grid-cols-2 gap-4">
          {data.children.map((child) => (
            <Link key={child.id} to={`/app/student-admission/students/${child.id}`} className="bg-white rounded-xl border border-[#E4E7EC] p-4">
              <div className="font-semibold">{child.fullName}</div>
              <div className="text-sm text-[#667085]">{child.admissionNo} · {child.placement?.label}</div>
              <div className="mt-3 text-sm">Attendance {child.attendanceRate ?? '—'}% · Fee balance ₹{child.fee?.balance?.toLocaleString('en-IN') ?? '—'}</div>
            </Link>
          ))}
        </div>
      )}
      {data.role === 'super-admin' && (
        <Table
          columns={[
            { key: 'name', label: 'School' },
            { key: 'code', label: 'Code' },
            { key: 'plan', label: 'Plan' },
            { key: 'subscription', label: 'Subscription' },
            { key: 'students', label: 'Students' },
          ]}
          rows={data.schools}
        />
      )}
      {data.exams && (
        <div className="mt-6 space-y-2">
          <h2 className="font-semibold">Upcoming exams</h2>
          {data.exams.map((exam) => (
            <div key={exam.id} className="bg-white border border-[#E4E7EC] rounded-xl px-4 py-3 text-sm">
              {exam.name} · {exam.classLabel} · {String(exam.examDate).slice(0, 10)} · {exam.startTime} · {exam.room}
            </div>
          ))}
        </div>
      )}
      {data.classes && (
        <div className="space-y-2">
          {data.classes.map((item) => (
            <div key={item.id} className="bg-white border border-[#E4E7EC] rounded-xl px-4 py-3 text-sm">
              {item.startTime}–{item.endTime} · {item.classLabel} · {item.subject} · {item.room}
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}

export function ExamsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const exams = useResource('exams', '/examinations');
  const publish = useMutation({
    mutationFn: (id) => api.post(`/examinations/${id}/publish`),
    onSuccess: () => {
      toast.success('Results published');
      queryClient.invalidateQueries({ queryKey: ['exams'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const rows = (exams.data || []).flatMap((exam) => exam.papers.map((paper) => ({
    id: paper.id,
    examId: exam.id,
    name: exam.name,
    status: exam.status,
    subject: paper.subject.name,
    classLabel: `${paper.section.class.name}-${paper.section.name}`,
    examDate: String(paper.examDate).slice(0, 10),
    time: `${paper.startTime}–${paper.endTime}`,
    room: paper.room,
  })));
  const examCount = new Set(rows.map((row) => row.examId)).size;
  const publishedCount = new Set(rows.filter((row) => row.status === 'published').map((row) => row.examId)).size;
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcoming = rows.filter((row) => row.examDate >= todayIso).length;
  const nextDate = rows.map((row) => row.examDate).filter((d) => d >= todayIso).sort()[0];
  const canPublish = user.role === 'admin';
  const columns = [
    {
      key: 'name',
      header: 'Exam',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary"><FileText size={16} aria-hidden="true" /></span>
          <span className="font-medium text-ink-strong">{row.name}</span>
        </div>
      ),
    },
    { key: 'subject', header: 'Subject' },
    { key: 'classLabel', header: 'Class', render: (row) => <Badge tone="blue">{row.classLabel}</Badge> },
    { key: 'examDate', header: 'Date', sortable: true, render: (row) => longDate(row.examDate) },
    { key: 'time', header: 'Time', render: (row) => <span className="whitespace-nowrap text-ink-body">{row.time}</span> },
    { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
    ...(canPublish ? [{
      key: 'action',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      export: false,
      render: (row) => (row.status !== 'published'
        ? <Button size="sm" variant="secondary" loading={publish.isPending && publish.variables === row.examId} onClick={() => publish.mutate(row.examId)}>Publish results</Button>
        : <span className="text-xs text-ink-muted">Published</span>),
    }] : []),
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Exams" subtitle="Schedules and published results" breadcrumbs={[{ label: 'Home', to: '/app' }, { label: 'Exams' }]} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={exams.isLoading} label="Exams" value={examCount} icon={FileText} iconTint="bg-primary-50 text-primary" hint={`${publishedCount} published`} />
        <StatCard loading={exams.isLoading} label="Papers scheduled" value={rows.length} icon={Calendar} iconTint="bg-info-50 text-info-700" />
        <StatCard loading={exams.isLoading} label="Upcoming papers" value={upcoming} icon={Clock} iconTint="bg-warning-50 text-warning-700" hint={nextDate ? `Next: ${longDate(nextDate)}` : 'None scheduled'} />
        <StatCard loading={exams.isLoading} label="Results published" value={publishedCount} icon={CheckCircle2} iconTint="bg-success-50 text-success-700" />
      </div>
      <DataTable
        mode="client"
        columns={columns}
        rows={rows}
        loading={exams.isLoading}
        searchable
        searchPlaceholder="Search exam, subject or class…"
        exportable
        exportFilename="exam-schedule.csv"
        label="papers"
        emptyTitle="No exams scheduled"
        emptyDescription="Exam schedules will appear here once they are created."
      />
    </div>
  );
}

export function FeesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fees = useResource('fees', '/fees');
  const [amount, setAmount] = useState('');
  const [feeId, setFeeId] = useState('');
  const pay = useMutation({
    mutationFn: () => api.post('/fees/payments', { studentFeeId: feeId, amount: Number(amount), method: user.role === 'parent' ? 'upi' : 'cash' }),
    onSuccess: () => {
      toast.success('Payment recorded');
      setAmount('');
      queryClient.invalidateQueries({ queryKey: ['fees'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Page title="Fees" subtitle="Balances and receipts share one ledger">
      <Table
        columns={[
          { key: 'studentName', label: 'Student' },
          { key: 'admissionNo', label: 'ID', render: (row) => <StudentIdLink studentId={row.studentId}>{row.admissionNo}</StudentIdLink> },
          { key: 'totalAmount', label: 'Total', render: (row) => `₹${row.totalAmount.toLocaleString('en-IN')}` },
          { key: 'paidAmount', label: 'Paid', render: (row) => `₹${row.paidAmount.toLocaleString('en-IN')}` },
          { key: 'balance', label: 'Balance', render: (row) => `₹${row.balance.toLocaleString('en-IN')}` },
          { key: 'status', label: 'Status' },
        ]}
        rows={fees.data || []}
      />
      <form className="mt-4 bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-wrap gap-3" onSubmit={(event) => { event.preventDefault(); pay.mutate(); }}>
        <select className={fieldClass} required value={feeId} onChange={(event) => setFeeId(event.target.value)}>
          <option value="">Select student fee</option>
          {(fees.data || []).filter((fee) => fee.balance > 0).map((fee) => (
            <option key={fee.id} value={fee.id}>{fee.studentName} · ₹{fee.balance.toLocaleString('en-IN')} due</option>
          ))}
        </select>
        <input className={fieldClass} type="number" min="1" placeholder="Amount" required value={amount} onChange={(event) => setAmount(event.target.value)} />
        <button className={buttonClass} disabled={pay.isPending}>Record payment</button>
      </form>
    </Page>
  );
}

export function TransportPage() {
  const routes = useResource('transport', '/transport');
  return (
    <Page title="Transport" subtitle="Routes assigned to students. Live GPS is not connected.">
      <Table
        columns={[
          { key: 'name', label: 'Route' },
          { key: 'vehicle', label: 'Vehicle', render: (row) => row.vehicle?.allocatedNumber || row.vehicle?.code || row.vehicle?.registrationNo || '—' },
          { key: 'driverName', label: 'Driver' },
          { key: 'status', label: 'Status' },
          { key: 'students', label: 'Students', render: (row) => row.allocations.map((item) => `${item.student.firstName} ${item.student.lastName}`).join(', ') || '—' },
        ]}
        rows={routes.data || []}
      />
    </Page>
  );
}

export function ReportsPage() {
  const report = useResource('reports', '/reports/summary');
  const data = report.data;
  return (
    <Page title="Reports" subtitle="Figures come from attendance and fee records">
      {data && (
        <Cards items={[
          { label: 'Students', value: data.students },
          { label: 'Attendance rate', value: `${data.attendanceRate}%` },
          { label: 'Collected', value: `₹${data.collected.toLocaleString('en-IN')}` },
          { label: 'Pending', value: `₹${data.pendingAmount.toLocaleString('en-IN')}` },
        ]} />
      )}
    </Page>
  );
}

export function SchoolsPage() {
  const queryClient = useQueryClient();
  const schools = useResource('schools', '/schools');
  const [form, setForm] = useState({ name: '', board: 'CBSE', city: '', planName: 'Premium' });
  const create = useMutation({
    mutationFn: () => api.post('/schools', form),
    onSuccess: () => {
      toast.success('School workspace created');
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Page title="Schools" subtitle="Platform workspaces">
      <form className="bg-white border border-[#E4E7EC] rounded-xl p-4 grid md:grid-cols-4 gap-3 mb-4" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
        <input className={fieldClass} placeholder="School name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        <input className={fieldClass} placeholder="City" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
        <select className={fieldClass} value={form.planName} onChange={(event) => setForm({ ...form, planName: event.target.value })}>
          <option>Premium</option>
          <option>Basic</option>
        </select>
        <button className={buttonClass}>Create school</button>
      </form>
      <Table
        columns={[
          { key: 'name', label: 'School' },
          { key: 'code', label: 'Code' },
          { key: 'board', label: 'Board' },
          { key: 'status', label: 'Status' },
          { key: 'students', label: 'Students', render: (row) => row._count?.students ?? 0 },
        ]}
        rows={schools.data || []}
      />
    </Page>
  );
}

export function NotificationsPage() {
  const { user } = useAuth();
  const schools = useResource('schools', '/schools', user?.role === 'super-admin');
  const [reminder, setReminder] = useState({
    schoolId: '',
    title: '',
    body: '',
    audience: 'admins',
  });
  const sendReminder = useMutation({
    mutationFn: () => api.post(`/platform/schools/${reminder.schoolId}/reminders`, {
      title: reminder.title,
      body: reminder.body,
      audience: reminder.audience,
    }),
    onSuccess: (res) => {
      const count = res.data?.data?.recipientCount ?? 0;
      toast.success(`Reminder sent to ${count} recipient(s)`);
      setReminder((prev) => ({ ...prev, title: '', body: '' }));
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Page title="Notifications" subtitle={user?.role === 'super-admin' ? 'Inbox and school reminders' : undefined}>
      {user?.role === 'super-admin' && (
        <form
          className="mb-4 grid gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!reminder.schoolId) {
              toast.error('Select a school');
              return;
            }
            sendReminder.mutate();
          }}
        >
          <div className="md:col-span-2">
            <h2 className="text-sm font-semibold text-[#101828]">Send reminder to a school</h2>
            <p className="mt-1 text-sm text-[#667085]">Push an in-app reminder to one school workspace.</p>
          </div>
          <select
            className={fieldClass}
            required
            value={reminder.schoolId}
            onChange={(event) => setReminder({ ...reminder, schoolId: event.target.value })}
          >
            <option value="">Select school</option>
            {(schools.data || []).map((school) => (
              <option key={school.id} value={school.id}>
                {school.name} ({school.code})
              </option>
            ))}
          </select>
          <select
            className={fieldClass}
            value={reminder.audience}
            onChange={(event) => setReminder({ ...reminder, audience: event.target.value })}
          >
            <option value="admins">School admins</option>
            <option value="staff">Admins &amp; teachers</option>
            <option value="all">Admins, teachers &amp; parents</option>
          </select>
          <input
            className={`${fieldClass} md:col-span-2`}
            placeholder="Reminder title"
            required
            value={reminder.title}
            onChange={(event) => setReminder({ ...reminder, title: event.target.value })}
          />
          <textarea
            className={`${fieldClass} md:col-span-2`}
            placeholder="Reminder message"
            required
            rows={3}
            value={reminder.body}
            onChange={(event) => setReminder({ ...reminder, body: event.target.value })}
          />
          <div className="md:col-span-2">
            <button className={buttonClass} disabled={sendReminder.isPending}>
              {sendReminder.isPending ? 'Sending…' : 'Send reminder'}
            </button>
          </div>
        </form>
      )}
      <NotificationInbox />
    </Page>
  );
}

export function HelpPage() {
  return (
    <Page title="Help & Support" subtitle="How to use Gloaro School for this school">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <div className="font-semibold">Daily school work</div>
          <p className="mt-2 text-sm text-[#667085]">Admissions, students, attendance, exams, homework and fees are live. Saving a record writes it to this school's database.</p>
        </div>
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <div className="font-semibold">Not connected yet</div>
          <p className="mt-2 text-sm text-[#667085]">SMS, WhatsApp, email delivery, the payment gateway and live GPS stay unwired. Library and hostel are later releases.</p>
        </div>
      </div>
    </Page>
  );
}

// Login lives in its own module so the sign-in screen does not download the dashboards and charts.
export { LoginPage, PasswordEye } from './LoginPage';
