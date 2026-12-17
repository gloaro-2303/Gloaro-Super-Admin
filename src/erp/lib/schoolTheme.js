import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';

// Applies the school's Master Settings > Appearance colours (GET /school-appearance) to the
// CSS variables behind the Tailwind primary / secondary / sidebar tokens (see index.css).
// Only admin, staff (teacher) and parent sessions get the school theme; super-admin always
// keeps the platform default, as does anyone signed out.

export const THEMED_ROLES = ['admin', 'teacher', 'parent'];
export const APPEARANCE_QUERY_KEY = ['school-appearance'];
const HEX6 = /^#[0-9a-fA-F]{6}$/;

const VARS = [
  '--brand-primary', '--brand-primary-50', '--brand-primary-100', '--brand-primary-200',
  '--brand-primary-500', '--brand-primary-700', '--brand-primary-800',
  '--brand-sidebar', '--brand-sidebar-soft', '--brand-accent', '--brand-accent-50',
];

export function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Mix a colour toward white (amount > 0) or black (amount < 0); amount in [-1, 1]. */
export function mix([r, g, b], amount) {
  const target = amount >= 0 ? 255 : 0;
  const t = Math.abs(amount);
  return [r, g, b].map((c) => Math.round(c + (target - c) * t));
}

const triplet = (rgb) => rgb.join(' ');

/** CSS variable values for a web palette { primaryColor, sidebarColor, accentColor }. */
export function themeVariables(web) {
  if (!web || !HEX6.test(web.primaryColor || '') || !HEX6.test(web.sidebarColor || '') || !HEX6.test(web.accentColor || '')) return null;
  const primary = hexToRgb(web.primaryColor);
  const sidebar = hexToRgb(web.sidebarColor);
  const accent = hexToRgb(web.accentColor);
  return {
    '--brand-primary': triplet(primary),
    '--brand-primary-50': triplet(mix(primary, 0.92)),
    '--brand-primary-100': triplet(mix(primary, 0.84)),
    '--brand-primary-200': triplet(mix(primary, 0.7)),
    '--brand-primary-500': triplet(mix(primary, 0.12)),
    '--brand-primary-700': triplet(mix(primary, -0.15)),
    '--brand-primary-800': triplet(mix(primary, -0.3)),
    '--brand-sidebar': triplet(sidebar),
    '--brand-sidebar-soft': triplet(mix(sidebar, 0.15)),
    '--brand-accent': triplet(accent),
    '--brand-accent-50': triplet(mix(accent, 0.9)),
  };
}

export function applyThemeVariables(vars, root = document.documentElement) {
  for (const name of VARS) {
    if (vars?.[name]) root.style.setProperty(name, vars[name]);
    else root.style.removeProperty(name);
  }
}

export function clearSchoolTheme(root = document.documentElement) {
  applyThemeVariables(null, root);
}

/** Mount once inside the signed-in shell. */
export function useSchoolTheme(user) {
  const themed = Boolean(user && THEMED_ROLES.includes(user.role));
  const query = useQuery({
    queryKey: [...APPEARANCE_QUERY_KEY, user?.schoolId || null],
    queryFn: async () => (await api.get('/school-appearance')).data.data,
    enabled: themed,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const web = themed ? query.data?.web : null;
  useEffect(() => {
    applyThemeVariables(web ? themeVariables(web) : null);
  }, [web?.primaryColor, web?.sidebarColor, web?.accentColor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearSchoolTheme(), []);
  return query;
}
