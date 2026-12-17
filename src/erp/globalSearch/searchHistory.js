/**
 * Recent and frequent global-search keywords, kept in this browser per signed-in user.
 * A keyword is recorded when the user opens a result for it, so half-typed words are not kept.
 * Entries: { term, count, last }.
 */

const MAX_ENTRIES = 30;
const STORAGE_PREFIX = 'erp.searchHistory.v1:';

/** Trims and collapses spaces; returns '' for terms too short to be worth keeping. */
export function normalizeSearchTerm(term) {
  const clean = String(term ?? '').trim().replace(/\s+/g, ' ');
  return clean.length >= 2 ? clean.slice(0, 80) : '';
}

/** Adds one use of `term` (case-insensitive match keeps the latest spelling). */
export function addSearchTerm(entries, term, now = Date.now()) {
  const clean = normalizeSearchTerm(term);
  if (!clean) return entries;
  const key = clean.toLowerCase();
  const prev = entries.find((e) => e.term.toLowerCase() === key);
  const rest = entries.filter((e) => e !== prev);
  const next = [{ term: clean, count: (prev?.count ?? 0) + 1, last: now }, ...rest];
  // Over the cap, drop the least recently used.
  return next.length > MAX_ENTRIES ? [...next].sort((a, b) => b.last - a.last).slice(0, MAX_ENTRIES) : next;
}

export function removeSearchTerm(entries, term) {
  const key = String(term).toLowerCase();
  return entries.filter((e) => e.term.toLowerCase() !== key);
}

/** Latest first. */
export function recentSearches(entries, limit = 6) {
  return [...entries].sort((a, b) => b.last - a.last).slice(0, limit).map((e) => e.term);
}

/** Searched at least twice, most used first (ties: most recent first). */
export function frequentSearches(entries, limit = 6) {
  return entries
    .filter((e) => e.count >= 2)
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .slice(0, limit)
    .map((e) => e.term);
}

export function loadSearchHistory(userKey) {
  if (!userKey) return [];
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_PREFIX + userKey) || '[]');
    return Array.isArray(data)
      ? data.filter((e) => e && typeof e.term === 'string' && typeof e.count === 'number' && typeof e.last === 'number')
      : [];
  } catch {
    return [];
  }
}

export function saveSearchHistory(userKey, entries) {
  if (!userKey) return;
  try {
    localStorage.setItem(STORAGE_PREFIX + userKey, JSON.stringify(entries));
  } catch {
    /* storage full or blocked: history is a convenience only */
  }
}
