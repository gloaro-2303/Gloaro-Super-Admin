/*
 * Module registry.
 *
 * Every folder src/modules/<name>/ with an index.jsx whose default export is a
 * module definition is picked up automatically (import.meta.glob), so adding a
 * module never touches App.jsx, shell.jsx or this file. See
 * MODULE_CONVENTIONS.md.
 *
 *   export default defineModule({
 *     key: 'fees',
 *     routes: [{ path: 'fees/*', element: <FeesModule /> }],           // under /app
 *     publicRoutes: [{ path: '/pay/:token', element: <PayLink /> }],     // optional, outside the shell
 *     menu: [{ to: '/app/fees', label: 'Fees', icon: IndianRupee, roles: ['admin', 'parent'],
 *              permission: 'fees.view', after: '/app/homework' }],
 *   });
 */

import { defineModule } from './defineModule';

export { defineModule };

/** Normalises a glob() result into a sorted list of enabled modules. */
export function collectModules(globbed) {
  const seen = new Map();
  Object.entries(globbed).forEach(([path, mod]) => {
    const definition = mod?.default;
    if (!definition) return;
    const normalised = defineModule(definition);
    if (seen.has(normalised.key)) {
      throw new Error(`Duplicate module key "${normalised.key}" in ${path} and ${seen.get(normalised.key).path}.`);
    }
    seen.set(normalised.key, { ...normalised, path });
  });
  return [...seen.values()]
    .filter((mod) => (typeof mod.enabled === 'function' ? mod.enabled() : mod.enabled))
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
}

const discovered = import.meta.glob('./*/index.jsx', { eager: true });

export const modules = collectModules(discovered);

/** Routes for inside the /app shell (relative paths). */
export const moduleRoutes = modules.flatMap((mod) => mod.routes.map((route) => ({ ...route, module: mod.key })));

/** Routes outside the shell (absolute paths, rendered without the auth guard). */
export const modulePublicRoutes = modules.flatMap((mod) => mod.publicRoutes.map((route) => ({ ...route, module: mod.key })));

export const moduleMenu = modules.flatMap((mod) => mod.menu.map((item) => ({ order: mod.order, ...item, module: mod.key })));

/* ---------------------------------------------------------------- menu */

const toOf = (item) => (Array.isArray(item) ? item[0] : null);

function visibleFor(item, role, can) {
  if (item.roles && !item.roles.includes(role)) return false;
  if (item.permission && can && !can(item.permission)) return false;
  return true;
}

const asTuple = (item) => [item.to, item.label, item.icon];

/**
 * Merges registry menu items into the shell's base menu (NAV[role] in
 * shell.jsx: tuples [to, label, Icon] and groups { label, icon, children }).
 *
 * Item placement:
 *   - same `to` as a base entry  -> replaces that entry in place
 *   - `group: 'Student Management'` -> appended to that group's children
 *   - `after: '/app/exams'`       -> inserted after that entry
 *   - otherwise                   -> appended before the end, by `order`
 * `can(permission)` filters items that declare a `permission`.
 */
export function buildMenu(base = [], role, items = moduleMenu, can) {
  const menu = base.map((entry) => (Array.isArray(entry) ? entry : { ...entry, children: [...entry.children] }));
  const extra = items.filter((item) => visibleFor(item, role, can)).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

  const findIndex = (to) => menu.findIndex((entry) => toOf(entry) === to);
  // Top-level index of `to`, also when `to` has since moved into a group (so `after` keeps working).
  const findAnchor = (to) => {
    const direct = findIndex(to);
    if (direct >= 0) return direct;
    return menu.findIndex((entry) => !Array.isArray(entry) && entry.children.some(([childTo]) => childTo === to));
  };

  extra.forEach((item) => {
    const tuple = asTuple(item);
    const existing = findIndex(item.to);
    const group = item.group ? menu.find((entry) => !Array.isArray(entry) && entry.label === item.group) : null;
    // A grouped item whose `to` is a top-level base entry turns that entry into the group, in place.
    if (existing >= 0 && item.group) {
      if (group) { menu.splice(existing, 1); group.children.push(tuple); return; }
      menu[existing] = { label: item.group, icon: item.groupIcon || item.icon, children: [tuple] };
      return;
    }
    if (existing >= 0) { menu[existing] = tuple; return; }

    const groupHolder = menu.find((entry) => !Array.isArray(entry) && entry.children.some(([to]) => to === item.to));
    if (groupHolder) { groupHolder.children = groupHolder.children.map((child) => (child[0] === item.to ? tuple : child)); return; }

    if (item.group) {
      if (group) { group.children.push(tuple); return; }
      const created = { label: item.group, icon: item.groupIcon || item.icon, children: [tuple] };
      const at = item.after ? findAnchor(item.after) : -1;
      if (at >= 0) menu.splice(at + 1, 0, created);
      else menu.push(created);
      return;
    }

    const anchor = item.after ? findAnchor(item.after) : -1;
    if (anchor >= 0) menu.splice(anchor + 1, 0, tuple);
    else menu.push(tuple);
  });

  // `groupKeepOrder: true` keeps that group's pages in the declared order
  // (the sidebar link opens the first one) instead of sorting them A–Z.
  const fixed = new Set(extra.filter((item) => item.group && item.groupKeepOrder).map((item) => item.group));
  menu.forEach((entry) => {
    if (!Array.isArray(entry) && fixed.has(entry.label)) entry.keepOrder = true;
  });

  return menu;
}
