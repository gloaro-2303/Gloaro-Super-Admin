import { cx } from './cx';
import './schoolLoading.css';

/**
 * School/study themed loader — open book + continuous page fold/turn + writing pencil.
 * Respects prefers-reduced-motion via CSS.
 */
export function SchoolLoadingAnimation({
  label = 'Loading',
  compact = false,
  className,
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label || undefined}
      className={cx(
        'school-loader',
        compact ? 'school-loader--compact' : 'school-loader--page',
        className,
      )}
    >
      <div className="school-loader__stage" aria-hidden="true">
        <div className="school-loader__glow" />
        <svg
          className="school-loader__svg"
          viewBox="0 0 120 96"
          width={compact ? 72 : 112}
          height={compact ? 58 : 90}
          fill="none"
        >
          {/* Desk / shadow */}
          <ellipse className="school-loader__desk" cx="60" cy="86" rx="42" ry="6" />

          {/* Book base */}
          <g className="school-loader__book">
            <path
              className="school-loader__cover school-loader__cover--left"
              d="M58 28 C40 24 22 28 16 32 L16 72 C24 66 42 64 58 70 Z"
            />
            <path
              className="school-loader__cover school-loader__cover--right"
              d="M62 28 C80 24 98 28 104 32 L104 72 C96 66 78 64 62 70 Z"
            />
            <path className="school-loader__spine" d="M58 28 L62 28 L62 70 L58 70 Z" />

            {/* Static pages under the flip */}
            <path
              className="school-loader__page-base school-loader__page-base--left"
              d="M58 31 L58 68 C46 64 30 64 20 68 L20 35 C30 31 46 29 58 31 Z"
            />
            <path
              className="school-loader__page-base school-loader__page-base--right"
              d="M62 31 L62 68 C74 64 90 64 100 68 L100 35 C90 31 74 29 62 31 Z"
            />
            <path
              className="school-loader__lines school-loader__lines--left"
              d="M28 42 H48 M28 48 H46 M28 54 H44"
            />
            <path
              className="school-loader__lines school-loader__lines--right"
              d="M72 42 H92 M72 48 H90 M72 54 H88"
            />

            {/* Continuous page fold / turn — right page only so hinge = spine */}
            <g className="school-loader__page">
              <path
                className="school-loader__page-face school-loader__page-face--front"
                d="M62 31 L62 68 C74 64 90 64 100 68 L100 35 C90 31 74 29 62 31 Z"
              />
              <path
                className="school-loader__lines school-loader__lines--flip"
                d="M72 42 H92 M72 48 H90 M72 54 H88 M72 60 H84"
              />
              <path
                className="school-loader__fold-shade"
                d="M62 31 L66 34 L66 66 L62 68 Z"
              />
            </g>

            {/* Ink stroke drawn by the pencil */}
            <path
              className="school-loader__ink"
              d="M74 50 C78 47 82 53 86 49 C88 48 90 50 92 51"
            />
          </g>

          {/* Pencil — tip angled onto the page for writing */}
          <g className="school-loader__pencil">
            <path d="M86 38 L104 22 L108 26 L90 42 Z" className="school-loader__pencil-body" />
            <path d="M86 38 L90 42 L82 46 Z" className="school-loader__pencil-tip" />
            <path d="M104 22 L108 26 L112 20 Z" className="school-loader__pencil-eraser" />
            <path d="M96 28 L100 32" className="school-loader__pencil-band" />
          </g>

          {/* Floating dots (study motif) */}
          <circle className="school-loader__dot school-loader__dot--a" cx="22" cy="20" r="2.5" />
          <circle className="school-loader__dot school-loader__dot--b" cx="30" cy="14" r="1.8" />
          <circle className="school-loader__dot school-loader__dot--c" cx="98" cy="16" r="2.2" />
        </svg>
      </div>
      <span className="school-loader__label">{label}</span>
      <span className="sr-only">{label}</span>
    </div>
  );
}
