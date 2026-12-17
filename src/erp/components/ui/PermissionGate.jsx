import { useSelector } from 'react-redux';
import { hasPermission, hasRole } from '../../store/slices/auth';

/**
 * True when the signed-in user passes the check.
 * permission / role: string or array. mode 'any' (default) or 'all'.
 */
export function useCan({ permission, role, mode = 'any' } = {}) {
  return useSelector((state) => {
    const check = (list, fn) => {
      if (!list || (Array.isArray(list) && list.length === 0)) return true;
      const items = Array.isArray(list) ? list : [list];
      return mode === 'all' ? items.every((item) => fn(state, item)) : fn(state, items);
    };
    return check(permission, hasPermission) && check(role, hasRole);
  });
}

/**
 * Renders children only when allowed; otherwise `fallback` (default nothing).
 * UI-only convenience: the API still enforces every permission server-side.
 *
 *   <PermissionGate permission="fees.collect"><Button>Collect</Button></PermissionGate>
 *   <PermissionGate role={['admin', 'super-admin']} fallback={<p>No access</p>}>…</PermissionGate>
 */
export function PermissionGate({ permission, role, mode = 'any', fallback = null, children }) {
  const allowed = useCan({ permission, role, mode });
  return allowed ? children : fallback;
}
