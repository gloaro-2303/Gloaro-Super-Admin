/** @type {import('tailwindcss').Config} */
/*
 * Design tokens.
 *
 * Legacy visual identity (sparkle-skool-erp: public/assets/css/style.css,
 * sidemenu.css, skins.css):
 *   - primary #4454c3 (indigo: btn-primary, active menu, links), secondary #f72d66
 *   - success #2dce89, warning #ecb403, info #45aaf2, danger #dc0441
 *   - body text #424e79, muted #6b6f80, headings/dark #10163a, body bg #f2f6f9
 *   - borders #eff0f6 / #e8ebf2, light surface #f4f5fb
 *   - font: Roboto 14px / 1.5
 *   - sidebar: 250px, white, right border #eff0f6, soft shadow; header white
 *   - cards: white, no border, radius 8px, shadow
 *       0 10px 10px 20px rgba(176,184,214,.09), 10px 10px 15px -5px #b0b8d6
 *   - buttons: radius 4px, padding .375rem 1em, font .9375rem
 *
 * The current React screens use the "EduSphere" palette (navy sidebar #102A43,
 * blue #2563EB, Plus Jakarta Sans) as arbitrary values; those stay untouched.
 * UI-kit components (src/components/ui) use the semantic tokens below
 * (primary, ink, surface, line, ...), so the kit can be re-skinned toward the
 * legacy look by editing this file only (e.g. primary.DEFAULT -> legacy.primary).
 */
/** Colour from an "R G B" CSS variable, keeping Tailwind opacity modifiers (bg-primary/20). */
const v = (name) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Existing token, still used by index.css and older screens.
        brand: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
        },
        // Legacy palette, verbatim.
        legacy: {
          primary: '#4454c3',
          secondary: '#f72d66',
          success: '#2dce89',
          warning: '#ecb403',
          info: '#45aaf2',
          danger: '#dc0441',
          text: '#424e79',
          muted: '#6b6f80',
          dark: '#10163a',
          body: '#f2f6f9',
          border: '#eff0f6',
          light: '#f4f5fb',
        },
        // Semantic tokens used by src/components/ui.
        // primary / secondary / sidebar read CSS variables so a school's Master Settings >
        // Appearance theme can re-skin the app at runtime (src/lib/schoolTheme.js). The
        // defaults in index.css equal the original hex values; super-admin never gets a
        // school theme.
        primary: {
          DEFAULT: v('--brand-primary'),
          50: v('--brand-primary-50'),
          100: v('--brand-primary-100'),
          200: v('--brand-primary-200'),
          500: v('--brand-primary-500'),
          600: v('--brand-primary'),
          700: v('--brand-primary-700'),
          800: v('--brand-primary-800'),
        },
        secondary: { DEFAULT: v('--brand-accent'), 50: v('--brand-accent-50') },
        success: { DEFAULT: '#16A34A', 50: '#ECFDF3', 700: '#067647' },
        warning: { DEFAULT: '#F79009', 50: '#FFFAEB', 700: '#B54708' },
        danger: { DEFAULT: '#D92D20', 50: '#FEF3F2', 700: '#B42318' },
        info: { DEFAULT: '#45aaf2', 50: '#EFF8FF', 700: '#175CD3' },
        ink: {
          DEFAULT: '#172033',
          strong: '#101828',
          body: '#344054',
          soft: '#475467',
          muted: '#667085',
          faint: '#98A2B3',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          canvas: '#F7F9FC',
          subtle: '#F9FAFB',
          sunken: '#F2F4F7',
        },
        line: {
          DEFAULT: '#E4E7EC',
          soft: '#EAECF0',
          strong: '#D0D5DD',
        },
        sidebar: {
          DEFAULT: v('--brand-sidebar'),
          soft: v('--brand-sidebar-soft'),
          active: v('--brand-primary'),
        },
      },
      fontFamily: {
        app: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        legacy: ['Roboto', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        btn: '0.5rem',
        card: '1rem',
        'legacy-btn': '4px',
        'legacy-card': '8px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 40, 0.04)',
        pop: '0 18px 40px -12px rgba(16, 42, 67, 0.35)',
        'legacy-card': '0 10px 10px 20px rgba(176, 184, 214, 0.09), 10px 10px 15px -5px #b0b8d6',
        'legacy-btn': '0 0 10px -5px rgba(68, 84, 195, 0.5)',
      },
      spacing: {
        sidebar: '18rem',
        'sidebar-collapsed': '4.5rem',
        'legacy-sidebar': '250px',
        header: '74px',
      },
      zIndex: {
        drawer: '40',
        modal: '50',
        toast: '60',
      },
    },
  },
  plugins: [],
};
