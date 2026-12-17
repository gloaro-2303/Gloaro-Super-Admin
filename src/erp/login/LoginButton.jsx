import { ArrowRight } from 'lucide-react';

/** Gradient submit button with hover shine and an in-flight spinner. Accessible name stays "Sign in". */
export function LoginButton({ pending }) {
  return (
    <button type="submit" className="login-button group" disabled={pending} aria-busy={pending}>
      <span className="login-button-shine" aria-hidden="true" />
      <span className="flex items-center justify-center gap-2.5">
        {pending ? (
          <>
            <span className="login-spinner" aria-hidden="true" />
            Signing in…
          </>
        ) : (
          <>
            Sign in
            <ArrowRight className="h-[18px] w-[18px] transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
          </>
        )}
      </span>
    </button>
  );
}
