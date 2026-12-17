import { createSlice } from '@reduxjs/toolkit';

/**
 * Who is signed in. Holds the user profile, roles and permissions only.
 * Tokens never enter the store (see src/lib/tokenStore.js).
 */
export function rolesOf(user) {
  if (!user) return [];
  const list = Array.isArray(user.roles) ? user.roles : [];
  return [...new Set([user.role, ...list.map((role) => (typeof role === 'string' ? role : role?.slug || role?.name))].filter(Boolean))];
}

export function permissionsOf(user) {
  if (!user) return [];
  const list = Array.isArray(user.permissions) ? user.permissions : [];
  return [...new Set(list.map((perm) => (typeof perm === 'string' ? perm : perm?.key || perm?.slug || perm?.name)).filter(Boolean))];
}

const initialState = { user: null, roles: [], permissions: [], childId: '', status: 'anonymous' };

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionStarted(state, { payload }) {
      state.user = payload || null;
      state.roles = rolesOf(payload);
      state.permissions = permissionsOf(payload);
      state.status = payload ? 'authenticated' : 'anonymous';
    },
    userUpdated(state, { payload }) {
      state.user = payload;
      state.roles = rolesOf(payload);
      state.permissions = permissionsOf(payload);
    },
    permissionsLoaded(state, { payload }) {
      state.permissions = [...new Set(payload || [])];
    },
    childSelected(state, { payload }) {
      state.childId = payload || '';
    },
    sessionEnded() {
      return initialState;
    },
  },
});

export const { sessionStarted, userUpdated, permissionsLoaded, childSelected, sessionEnded } = authSlice.actions;
export default authSlice.reducer;

export const selectUser = (state) => state.auth.user;
export const selectRoles = (state) => state.auth.roles;
export const selectPermissions = (state) => state.auth.permissions;
export const selectChildId = (state) => state.auth.childId;

/**
 * Permission check. super-admin passes everything; a grant ending in ".*"
 * covers the whole prefix ("homework.*" covers "homework.publish").
 * `perm` may be a string or an array (any-of).
 */
export function hasPermission(state, perm) {
  if (!perm || (Array.isArray(perm) && perm.length === 0)) return true;
  const { roles, permissions } = state.auth;
  if (roles.includes('super-admin')) return true;
  const wanted = Array.isArray(perm) ? perm : [perm];
  return wanted.some((key) => permissions.includes(key)
    || permissions.some((granted) => granted.endsWith('.*') && key.startsWith(granted.slice(0, -1))));
}

export function hasRole(state, role) {
  if (!role || (Array.isArray(role) && role.length === 0)) return true;
  const wanted = Array.isArray(role) ? role : [role];
  return wanted.some((name) => state.auth.roles.includes(name));
}
