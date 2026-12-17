import { lazy, Suspense, useEffect, useState } from 'react';
import './login/login.css';
import { AnimatedBackground } from './login/AnimatedBackground';
import { LoginForm } from './login/LoginForm';
import { readLastSchoolCode, useSchoolBranding } from './lib/schoolBranding';

/*
 * Sign-in screen (kept in the entry chunk). Single username-or-email login for every role;
 * auth itself lives in auth.jsx (useAuth().login -> POST /auth/login) and LoginForm.
 * The hero image panel is lazy-loaded and only mounted from tablet width up.
 */

export { PasswordEye } from './login/PasswordEye';

const LoginShowcase = lazy(() => import('./login/LoginShowcase'));

function useMediaQuery(query) {
  const read = () => {
    try { return Boolean(window.matchMedia?.(query).matches); } catch { return false; }
  };
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    const list = typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
    if (!list?.addEventListener) return undefined;
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Few cores, little memory or Save-Data: keep the visuals static. */
function isLowPowerDevice() {
  try {
    const nav = window.navigator;
    return (nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 2)
      || (nav.deviceMemory > 0 && nav.deviceMemory <= 2)
      || Boolean(nav.connection?.saveData);
  } catch {
    return false;
  }
}

export function LoginPage() {
  // ?school=<code> picks the school; else the last school signed in on this device; else the only school.
  const brand = useSchoolBranding(new URLSearchParams(window.location.search).get('school') || readLastSchoolCode());
  const showVisual = useMediaQuery('(min-width: 768px)');
  const [lite] = useState(isLowPowerDevice);

  return (
    <div className="login-root relative h-screen overflow-hidden font-app" data-lite={lite ? '' : undefined}>
      {!showVisual && <AnimatedBackground />}
      <div className="relative grid h-full grid-cols-1 md:grid-cols-[minmax(0,1.7fr)_minmax(0,0.95fr)] lg:grid-cols-[minmax(0,1.85fr)_420px]">
        <aside className="login-panel login-fade relative hidden h-full overflow-hidden md:block">
          {showVisual && (
            <Suspense fallback={null}>
              <LoginShowcase />
            </Suspense>
          )}
        </aside>
        <main className="login-stage flex h-full items-stretch justify-center overflow-hidden px-5 py-6 sm:px-6 md:p-0">
          <LoginForm brand={brand} />
        </main>
      </div>
    </div>
  );
}
