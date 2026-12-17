import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../../components/ui';

/*
 * Super Admin keyboard shortcuts (C4). Two-key "g" sequences jump to console pages; "/" or
 * Ctrl/⌘+K opens the command palette; "?" lists everything. Ignored while typing in a field.
 */

export const GO_SHORTCUTS = [
  ['d', '/app', 'Dashboard'],
  ['s', '/app/schools', 'All schools'],
  ['n', '/app/create-school', 'Add school'],
  ['p', '/app/plans', 'Plans'],
  ['m', '/app/platform-modules', 'Modules'],
  ['i', '/app/invoices', 'Invoices'],
  ['a', '/app/announcements', 'Announcements'],
  ['l', '/app/audit-logs', 'Audit logs'],
  ['h', '/app/system-health', 'System health'],
  ['c', '/app/schools-compare', 'Compare schools'],
];

function typing(target) {
  const tag = target?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;
}

/** Pure key handler state machine (unit-tested): returns { action, pendingG }. */
export function shortcutFor(key, { pendingG = false, ctrl = false } = {}) {
  const k = String(key || '').toLowerCase();
  if ((ctrl && k === 'k') || (!ctrl && k === '/')) return { action: { type: 'palette' }, pendingG: false };
  if (ctrl) return { action: null, pendingG: false };
  if (k === '?') return { action: { type: 'help' }, pendingG: false };
  if (pendingG) {
    const hit = GO_SHORTCUTS.find(([letter]) => letter === k);
    return { action: hit ? { type: 'go', to: hit[1] } : null, pendingG: false };
  }
  if (k === 'g') return { action: null, pendingG: true };
  return { action: null, pendingG: false };
}

export function useConsoleShortcuts({ enabled, onPalette }) {
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (!enabled) return undefined;
    let pendingG = false;
    let timer = null;
    const onKey = (event) => {
      if (typing(event.target) || event.altKey) return;
      const ctrl = event.ctrlKey || event.metaKey;
      const result = shortcutFor(event.key, { pendingG, ctrl });
      pendingG = result.pendingG;
      clearTimeout(timer);
      if (pendingG) timer = setTimeout(() => { pendingG = false; }, 1200);
      const { action } = result;
      if (!action) return;
      event.preventDefault();
      if (action.type === 'palette') onPalette();
      if (action.type === 'help') setHelp(true);
      if (action.type === 'go') navigate(action.to);
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(timer); };
  }, [enabled, onPalette, navigate]);
  return { help, closeHelp: () => setHelp(false) };
}

export function ShortcutHelp({ open, onClose }) {
  return (
    <Modal open={open} title="Keyboard shortcuts" size="sm" onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt><kbd className="rounded border border-line px-1.5">/</kbd> or <kbd className="rounded border border-line px-1.5">Ctrl K</kbd></dt><dd>Search everything</dd>
        <dt><kbd className="rounded border border-line px-1.5">?</kbd></dt><dd>This help</dd>
        {GO_SHORTCUTS.map(([letter, , label]) => (
          <div key={letter} className="contents">
            <dt><kbd className="rounded border border-line px-1.5">g</kbd> <kbd className="rounded border border-line px-1.5">{letter}</kbd></dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
