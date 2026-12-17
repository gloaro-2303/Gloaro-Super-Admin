import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleAlert, Info, Lock, ShieldCheck, UserRound } from 'lucide-react';
import { errorMessage } from '../api';
import { useAuth } from '../auth';
import { LoginButton } from './LoginButton';
import { PasswordEye } from './PasswordEye';
import { SchoolBranding } from './SchoolBranding';
import { takeSessionNotice } from '../lib/tenantSignals';

/*
 * Single sign-in for every role: one "Username or Email" field. The backend
 * (POST /auth/login via useAuth().login) matches login.user_name OR email and the
 * role-based landing happens at /app, so nothing role-specific lives here.
 *
 * "Remember me" only remembers the username on this device. Token storage is unchanged
 * (lib/tokenStore decides how the refresh token is kept).
 */
const REMEMBER_KEY = 'edusphere.rememberedLogin';

function readRemembered() {
  try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch { return ''; }
}
function writeRemembered(value) {
  try {
    if (value) localStorage.setItem(REMEMBER_KEY, value);
    else localStorage.removeItem(REMEMBER_KEY);
  } catch { /* storage unavailable */ }
}

const rise = (ms) => ({ '--d': `${ms}ms` });

export function LoginForm({ brand }) {
  const { login, verifyMfa } = useAuth();
  // Why the previous session ended (suspended school, revoked session…), shown once.
  const [notice] = useState(takeSessionNotice);
  const [mfa, setMfa] = useState(null); // { token }
  const [mfaCode, setMfaCode] = useState('');
  const navigate = useNavigate();
  const [remembered] = useState(readRemembered);
  const [email, setEmail] = useState(remembered);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(Boolean(remembered));
  const [showPassword, setShowPassword] = useState(false);
  const [eyeBlink, setEyeBlink] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [errorKey, setErrorKey] = useState(0);
  const [pending, setPending] = useState(false);
  const passwordRef = useRef(null);

  function togglePassword() {
    setEyeBlink(!showPassword);
    setShowPassword(!showPassword);
  }

  function trackCapsLock(event) {
    if (typeof event.getModifierState === 'function') setCapsLock(event.getModifierState('CapsLock'));
  }

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const nextEmail = String(data.get('email') || '').trim();
    const nextPassword = String(data.get('password') || '').trim();
    setEmail(nextEmail);
    setPassword(nextPassword);
    setPending(true);
    setError('');
    try {
      const result = await login(nextEmail, nextPassword);
      if (result?.mfaRequired) {
        setMfa({ token: result.mfaToken });
        return;
      }
      writeRemembered(remember ? nextEmail : '');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setErrorKey((key) => key + 1);
      passwordRef.current?.focus();
    } finally {
      setPending(false);
    }
  }

  async function submitMfa(event) {
    event.preventDefault();
    if (pending || mfaCode.length < 6) return;
    setPending(true);
    setError('');
    try {
      await verifyMfa(mfa.token, mfaCode);
      writeRemembered(remember ? email : '');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setErrorKey((key) => key + 1);
      if (err?.response?.status === 401 && err?.response?.data?.code !== 'MFA_INVALID') { setMfa(null); setMfaCode(''); }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="login-form login-rise w-full" style={rise(100)}>
      <div className="login-form-top">
        <div className="login-rise" style={rise(180)}>
          <SchoolBranding brand={brand} />
        </div>
      </div>

      <div className="login-form-body">
        <div className="login-rise" style={rise(260)}>
          <h1 className="login-welcome text-[1.65rem] font-bold leading-tight tracking-tight text-[#0B1B3F]">
            <span className="login-welcome-mark">Welcome</span> back
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#667085]">
            Sign in with your username or email to continue.
          </p>
        </div>

        {notice?.message && (
          <div role="status" className="mt-5 flex items-start gap-2 rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-3.5 py-2.5 text-sm text-[#B54708]" data-testid="session-notice">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notice.message}</span>
          </div>
        )}

        {mfa ? (
          <form className="login-form-fields mt-7 space-y-4" onSubmit={submitMfa}>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#344054]"><ShieldCheck className="h-5 w-5 text-[#2563EB]" aria-hidden="true" /> Two-factor verification</div>
            <label htmlFor="login-mfa" className="block text-sm text-[#475467]">Enter the 6-digit code from your authenticator app (or a recovery code).</label>
            <input id="login-mfa" className="login-field w-full px-3.5 py-3 text-center text-lg tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={12} value={mfaCode} onChange={(e) => setMfaCode(e.target.value.trim())} />
            {error && (
              <div key={errorKey} role="alert" className="login-shake flex items-start gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-sm text-[#B42318]">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            <LoginButton pending={pending} />
            <button type="button" className="login-link w-full text-center text-sm text-[#475467]" onClick={() => { setMfa(null); setMfaCode(''); setError(''); }}>Back to sign in</button>
          </form>
        ) : (
        <form className="login-form-fields mt-7 space-y-4" onSubmit={submit}>
          <div className="login-rise" style={rise(340)}>
            <label htmlFor="login-identifier" className="mb-1.5 block text-[13px] font-semibold text-[#344054]">
              Username or Email
            </label>
            <div className="login-field" data-invalid={Boolean(error)}>
              <UserRound className="login-field-icon ml-3.5 h-[17px] w-[17px] shrink-0" aria-hidden="true" />
              <input
                id="login-identifier"
                className="h-11 w-full px-3 text-[14px] text-[#0B1B3F]"
                type="text"
                name="email"
                aria-label="Username or Email"
                placeholder="admin@edusphere.in"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus={!remembered}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </div>

          <div className="login-rise" style={rise(420)}>
            <label htmlFor="login-password" className="mb-1.5 block text-[13px] font-semibold text-[#344054]">
              Password
            </label>
            <div className="login-field" data-invalid={Boolean(error)}>
              <Lock className="login-field-icon ml-3.5 h-[17px] w-[17px] shrink-0" aria-hidden="true" />
              <input
                id="login-password"
                ref={passwordRef}
                className="h-11 w-full px-3 text-[14px] text-[#0B1B3F]"
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                autoFocus={Boolean(remembered)}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyUp={trackCapsLock}
                onKeyDown={trackCapsLock}
                onBlur={() => setCapsLock(false)}
                aria-describedby={capsLock ? 'login-capslock' : undefined}
                required
              />
              <button
                type="button"
                className="password-eye-button mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#667085] transition-colors hover:bg-[#EFF4FF] hover:text-[#2563EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={togglePassword}
              >
                <PasswordEye open={showPassword} blinking={eyeBlink} onBlinkEnd={() => setEyeBlink(false)} />
              </button>
            </div>
            {capsLock && (
              <p id="login-capslock" className="login-fade mt-1.5 text-xs font-medium text-[#B54708]">Caps Lock is on</p>
            )}
          </div>

          <div className="login-rise flex items-center justify-between gap-3 pt-0.5" style={rise(500)}>
            <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-[#475467]">
              <input
                type="checkbox"
                className="login-checkbox"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              Remember me
            </label>
            <a href="/forgot-password" className="login-link text-[13px] font-semibold text-[#2563EB]">
              Forgot password?
            </a>
          </div>

          {error && (
            <div
              key={errorKey}
              role="alert"
              className="login-shake flex items-start gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-sm text-[#B42318]"
            >
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="login-rise pt-1" style={rise(580)}>
            <LoginButton pending={pending} />
          </div>
        </form>
        )}
      </div>

      <p className="login-form-foot login-rise text-center text-[11px] text-[#98A2B3]" style={rise(680)}>
        Powered by <span className="font-semibold text-[#475467]">Smart School Management System</span>
      </p>
    </div>
  );
}
