import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { API_ORIGIN, api } from '../api';

// School name + logo from Master Settings > School Profile (public GET /branding), shown in
// the sidebar, top header and login page. Falls back to the platform default when no school
// matches or nothing is uploaded.

export const BRANDING_QUERY_KEY = ['school-branding'];
export const DEFAULT_BRANDING = { name: 'Gloaro School', logoSrc: '/gloaro-logo.png', isDefault: true };
const LAST_SCHOOL_KEY = 'edusphere.lastSchool';

export function readLastSchoolCode() {
  try { return localStorage.getItem(LAST_SCHOOL_KEY) || ''; } catch { return ''; }
}
function writeLastSchoolCode(code) {
  try { if (code) localStorage.setItem(LAST_SCHOOL_KEY, code); } catch { /* storage unavailable */ }
}

/** `code` = school code; '' lets the API pick the only school on single-school installs. */
export function useSchoolBranding(code = '', { enabled = true } = {}) {
  const query = useQuery({
    queryKey: [...BRANDING_QUERY_KEY, code || null],
    queryFn: async () => (await api.get('/branding', { params: code ? { school: code } : {} })).data.data,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const data = enabled ? query.data : null;
  useEffect(() => { if (data?.code) writeLastSchoolCode(data.code); }, [data?.code]);
  if (!data) return DEFAULT_BRANDING;
  return {
    name: data.name || DEFAULT_BRANDING.name,
    logoSrc: data.logoUrl ? `${API_ORIGIN}${data.logoUrl}` : DEFAULT_BRANDING.logoSrc,
    code: data.code,
    isDefault: false,
  };
}
