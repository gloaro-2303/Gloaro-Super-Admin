import {
  BookOpen,
  Building2,
  ChartColumnIncreasing,
  GraduationCap,
  Laptop,
  ShieldCheck,
  Users,
  UsersRound,
} from 'lucide-react';

/*
 * Left half of the sign-in screen (tablet and up). Lazy-loaded by LoginPage so phones never
 * download it and the form paints first. Widescreen hero + crisp HTML overlays.
 */

const HERO_SRC = '/login/login-hero.jpg';

const NAV = [
  { label: 'Students', icon: GraduationCap, active: true },
  { label: 'Teachers', icon: Users },
  { label: 'Parents', icon: UsersRound },
  { label: 'Administration', icon: Building2 },
  { label: 'Academics', icon: BookOpen },
];

const FEATURES = [
  { icon: Laptop, title: 'Smart Learning', tone: 'violet' },
  { icon: Users, title: 'Better Collaboration', tone: 'emerald' },
  { icon: ChartColumnIncreasing, title: 'Real-time Progress', tone: 'amber' },
  { icon: ShieldCheck, title: 'Secure & Reliable', tone: 'royal' },
];

const rise = (ms) => ({ '--d': `${ms}ms` });

export default function LoginShowcase() {
  return (
    <div className="relative flex h-full flex-col overflow-hidden text-white">
      <div className="login-hero absolute inset-0" aria-hidden="true">
        <img
          className="login-hero-img"
          src={HERO_SRC}
          alt=""
          decoding="async"
          fetchPriority="high"
        />
        <div className="login-hero-veil" />
      </div>

      <div className="relative z-[1] flex h-full flex-col px-7 py-6 lg:px-11 lg:py-7">
        <nav className="login-rise flex flex-wrap items-center gap-2" style={rise(120)} aria-label="Audience">
          {NAV.map(({ label, icon: Icon, active }) => (
            <span
              key={label}
              className={`login-nav-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold tracking-wide ${active ? 'login-nav-pill--active' : ''}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </span>
          ))}
        </nav>

        <div className="flex-1" />

        <div className="login-rise max-w-2xl" style={rise(240)}>
          <h2 className="text-[clamp(1.85rem,2.8vw,2.75rem)] font-bold leading-[1.1] tracking-tight drop-shadow-[0_2px_14px_rgba(0,0,0,0.35)]">
            Empowering Education Through <span className="login-gradient-text">Technology</span>
          </h2>
          <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-white/92 sm:text-[15px]">
            One intelligent platform to connect students, teachers, parents, and school administrators.
          </p>
        </div>

        <ul className="mt-6 grid max-w-3xl grid-cols-2 gap-3 xl:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, tone }, index) => (
            <li key={title} className="login-rise" style={rise(320 + index * 60)}>
              <div className="login-feature-card flex items-center gap-2.5 rounded-2xl px-3.5 py-3">
                <span className={`login-tile login-tile--${tone} h-9 w-9 shrink-0 rounded-xl`}>
                  <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
                </span>
                <span className="text-[12px] font-semibold leading-tight text-[#0B1B3F]">{title}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
