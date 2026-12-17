import { modules } from '../modules/registry';

/** Synonyms and aliases users type when looking for a screen. */
const EXTRA_KEYWORDS = {
  '/app/fees': 'fee payment collection receipt dues finance fees management',
  '/app/fees/setup': 'setup structure class fee setup wizard assign rates amount rupees',
  '/app/fees/collect': 'collect payment receipt dues pending',
  '/app/fees/settings': 'fee category fee name bank header configuration',
  '/app/fees/reports': 'fee report outstanding defaulter collection summary',
  '/app/fees/extras': 'special co-curricular extra fee',
  '/app/fees/transport': 'bus transport fee rates',
  '/app/circulars': 'circular document publish parents staff',
  '/app/circulars/ptm': 'ptm parent teacher meeting schedule notice board venue agenda',
  '/app/notice-board': 'notice announcement pin priority',
  '/app/student-admission/students': 'student list roster admission register pupils profile student profile',
  '/app/employees': 'staff employee hr teacher faculty',
  '/app/attendance': 'present absent register daily',
  '/app/exams': 'examination marks results test',
  '/app/homework': 'assignment classwork',
  '/app/library': 'book catalogue circulation issue',
  '/app/transport': 'bus route vehicle tracking',
  '/app/timetable': 'schedule period bell',
  '/app/admissions': 'application enquiry new admission',
  '/app/notifications': 'alerts messages',
  '/app/settings': 'preferences configuration',
  '/app/profile': 'account my profile',
};

function moduleForPath(path) {
  let bestKey = '';
  let bestLen = -1;
  for (const mod of modules) {
    for (const route of mod.routes) {
      const raw = route.path?.replace(/\/\*$/, '') || '';
      const prefix = raw ? `/app/${raw}` : '/app';
      if ((path === prefix || path.startsWith(`${prefix}/`)) && prefix.length > bestLen) {
        bestKey = mod.key;
        bestLen = prefix.length;
      }
    }
    for (const entry of mod.menu) {
      const prefix = entry.to;
      if ((path === prefix || path.startsWith(`${prefix}/`)) && prefix.length > bestLen) {
        bestKey = mod.key;
        bestLen = prefix.length;
      }
    }
  }
  return bestKey;
}

/** Flatten shell menu tuples and groups into searchable rows. */
export function flattenMenuItems(items) {
  const out = [];
  for (const entry of items) {
    if (Array.isArray(entry)) {
      const [to, label] = entry;
      out.push({
        to,
        label,
        group: null,
        module: moduleForPath(to),
        keywords: EXTRA_KEYWORDS[to] || '',
      });
    } else {
      const groupLabels = entry.children.map(([, childLabel]) => childLabel).join(' ');
      if (entry.children.length) {
        out.push({
          to: entry.children[0][0],
          label: entry.label,
          group: 'Module',
          module: moduleForPath(entry.children[0][0]),
          keywords: `${groupLabels} ${EXTRA_KEYWORDS[entry.children[0][0]] || ''}`.trim(),
        });
      }
      for (const [to, label] of entry.children) {
        out.push({
          to,
          label,
          group: entry.label,
          module: moduleForPath(to),
          keywords: EXTRA_KEYWORDS[to] || '',
        });
      }
    }
  }
  return out;
}

function scoreItem(item, tokens) {
  const label = item.label.toLowerCase();
  const path = item.to.toLowerCase();
  const blob = [label, item.group, path, item.module, item.keywords].filter(Boolean).join(' ').toLowerCase();
  if (!tokens.every((t) => blob.includes(t))) return -1;
  const q = tokens.join(' ');
  let score = 0;
  if (label === q) score += 30;
  else if (label.startsWith(q)) score += 18;
  else if (label.includes(q)) score += 10;
  if (path.includes(q)) score += 4;
  if (item.group?.toLowerCase().includes(q)) score += 3;
  if (item.module?.toLowerCase().includes(q)) score += 5;
  if (item.keywords?.includes(q)) score += 6;
  return score;
}

export function searchMenuItems(flat, query, limit = 10) {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const scored = flat
    .map((item) => ({ ...item, score: scoreItem(item, tokens) }))
    .filter((row) => row.score >= 0)
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const seen = new Set();
  const unique = [];
  for (const row of scored) {
    const key = row.to;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
    if (unique.length >= limit) break;
  }
  return unique;
}