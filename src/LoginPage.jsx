import { useState } from 'react';
import { useAuth } from './erp/auth';
import { errorMessage } from './erp/api';
import { Button, inputClasses } from './erp/components/ui';

const PLATFORM_ROLE = 'super-admin';

export function LoginPage() {
  const { login, verifyMfa, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function acceptPlatformUser(user) {
    if (user?.role !== PLATFORM_ROLE) {
      await logout();
      setError('This console accepts only Gloaro platform administrators.');
      return false;
    }
    return true;
  }

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await login(email.trim(), password);
      if (result?.mfaRequired) {
        setMfaToken(result.mfaToken);
        return;
      }
      await acceptPlatformUser(result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onMfa(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await verifyMfa(mfaToken, code.trim());
      await acceptPlatformUser(user);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const field = inputClasses(false);
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-canvas px-4">
      <section className="w-full max-w-md rounded-card border border-line bg-white p-6 shadow-card">
        <img src="/gloaro-logo.png" alt="Gloaro" className="mb-4 h-10 w-auto" />
        <h1 className="text-xl font-bold text-ink-strong">Gloaro Platform Console</h1>
        <p className="mt-1 text-sm text-ink-muted">Sign in with a platform administrator account.</p>
        {!mfaToken ? (
          <form className="mt-5 space-y-3" onSubmit={onSubmit}>
            <label className="block text-sm"><span className="mb-1 block font-medium">Email or username</span><input className={field} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Password</span><input className={field} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label>
            {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
            <Button type="submit" loading={busy} className="w-full">Sign in</Button>
          </form>
        ) : (
          <form className="mt-5 space-y-3" onSubmit={onMfa}>
            <label className="block text-sm"><span className="mb-1 block font-medium">Authenticator code</span><input className={field} value={code} onChange={(event) => setCode(event.target.value)} required /></label>
            {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
            <Button type="submit" loading={busy} className="w-full">Verify</Button>
          </form>
        )}
      </section>
    </main>
  );
}
