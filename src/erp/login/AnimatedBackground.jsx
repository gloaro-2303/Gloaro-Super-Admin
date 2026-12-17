/** Soft light-blue page backdrop: drifting colour fields + a faded grid. Decorative only. */
export function AnimatedBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="login-blob login-blob--a" />
      <div className="login-blob login-blob--b" />
      <div className="login-blob login-blob--c hidden md:block" />
      <div className="login-grid" />
    </div>
  );
}
