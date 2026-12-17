import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import { tokenStore } from '../lib/tokenStore';
import { Button, inputClasses } from './ui';

/*
 * Forced first-login / post-reset password change (§2). Shown instead of every page while the
 * signed-in user has mustChangePassword (from login or a 403 PASSWORD_CHANGE_REQUIRED).
 */

export function passwordProblems(next, confirm, current) {
  const problems = [];
  if (next.length < 8) problems.push('At least 8 characters');
  if (!/[a-z]/.test(next) || !/[A-Z]/.test(next)) problems.push('Upper- and lowercase letters');
  if (!/\d/.test(next)) problems.push('A number');
  if (!/[^A-Za-z0-9]/.test(next)) problems.push('A special character');
  if (current && next === current) problems.push('Different from the current password');
  if (confirm !== next) problems.push('Both new passwords must match');
  return problems;
}

export function ForcePasswordChange() {
  const { user, updateUser, logout } = useAuth();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const problems = passwordProblems(form.next, form.confirm, form.current);

  const submit = async (event) => {
    event.preventDefault();
    if (problems.length || !form.current) return;
    setBusy(true);
    setError('');
    try {
      const refreshToken = tokenStore.getRefreshToken();
      await api.post('/auth/change-password', { currentPassword: form.current, newPassword: form.next, ...(refreshToken ? { refreshToken } : {}) });
      updateUser({ ...user, mustChangePassword: false });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const input = inputClasses(false);
  return (
    <div className="mx-auto mt-6 max-w-md rounded-card border border-line bg-white p-6 shadow-card" data-testid="force-password-change">
      <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-primary-50 text-primary"><KeyRound size={20} aria-hidden="true" /></span>
      <h1 className="text-xl font-bold text-ink-strong">Set a new password</h1>
      <p className="mt-1 text-sm text-ink-muted">For your security you must choose a new password before continuing.</p>
      <form className="mt-5 space-y-3" onSubmit={submit}>
        <label className="block text-sm"><span className="mb-1 block font-medium">Current (temporary) password</span>
          <input type="password" autoComplete="current-password" className={input} value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
        </label>
        <label className="block text-sm"><span className="mb-1 block font-medium">New password</span>
          <input type="password" autoComplete="new-password" className={input} value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
        </label>
        <label className="block text-sm"><span className="mb-1 block font-medium">Confirm new password</span>
          <input type="password" autoComplete="new-password" className={input} value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
        </label>
        {form.next && problems.length > 0 && (
          <ul className="list-disc pl-5 text-xs text-warning-700">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        )}
        {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
        <div className="flex items-center justify-between gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => logout()}><LogOut size={14} /> Sign out</Button>
          <Button type="submit" loading={busy} disabled={!form.current || problems.length > 0}>Save new password</Button>
        </div>
      </form>
    </div>
  );
}
