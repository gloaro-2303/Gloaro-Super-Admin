/* Animated show/hide password eye (styles: .password-eye in index.css). */
export function PasswordEye({ open, blinking, onBlinkEnd }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`password-eye ${open ? 'is-open' : 'is-shut'} ${blinking ? 'is-blinking' : ''}`}
      aria-hidden="true"
      onAnimationEnd={(event) => event.animationName === 'eye-glance' && onBlinkEnd?.()}
    >
      <g className="eye-open">
        <path d="M2.2 12S5.8 5.6 12 5.6 21.8 12 21.8 12 18.2 18.4 12 18.4 2.2 12 2.2 12z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <g className="eye-iris">
          <circle cx="12" cy="12" r="3.3" fill="currentColor" />
          <circle cx="13.3" cy="10.7" r="1" fill="#fff" />
        </g>
      </g>
      <g className="eye-closed" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M2.6 11c2.6 3.4 5.8 5.1 9.4 5.1s6.8-1.7 9.4-5.1" />
        <path className="lash" d="M5.4 14.1 3.9 16.2M9.1 15.8l-.6 2.4M14.9 15.8l.6 2.4M18.6 14.1l1.5 2.1" />
      </g>
    </svg>
  );
}
