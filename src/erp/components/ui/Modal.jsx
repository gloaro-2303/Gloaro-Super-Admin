import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from './cx';
import { Button } from './Button';

const FOCUSABLE = 'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/**
 * Keeps keyboard focus inside `ref` while `active`, closes on Escape,
 * focuses the first focusable element (or [data-autofocus]) on open and
 * restores focus to the previously focused element on close.
 */
export function useFocusTrap(ref, { active = true, onEscape } = {}) {
  const escape = useRef(onEscape);
  escape.current = onEscape;

  useEffect(() => {
    if (!active || !ref.current) return undefined;
    const node = ref.current;
    const previous = document.activeElement;
    const items = () => [...node.querySelectorAll(FOCUSABLE)];
    const first = node.querySelector('[data-autofocus]') || items().find((el) => !el.hasAttribute('data-focus-skip')) || node;
    first.focus?.();

    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        escape.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const list = items();
      if (list.length === 0) { event.preventDefault(); node.focus(); return; }
      const head = list[0];
      const tail = list[list.length - 1];
      if (event.shiftKey && (document.activeElement === head || document.activeElement === node)) {
        event.preventDefault();
        tail.focus();
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
      }
    };
    node.addEventListener('keydown', onKey);
    return () => {
      node.removeEventListener('keydown', onKey);
      if (previous && typeof previous.focus === 'function') previous.focus();
    };
  }, [active, ref]);
}

function useBodyLock(active) {
  useEffect(() => {
    if (!active) return undefined;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [active]);
}

const SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', full: 'max-w-6xl' };

/**
 * Accessible dialog. Render it conditionally or pass `open`.
 * `dismissible={false}` blocks Escape/backdrop close (e.g. while saving).
 */
export function Modal({ open = true, title, description, onClose, size = 'md', footer, dismissible = true, className, children }) {
  const panel = useRef(null);
  const titleId = useId();
  const descId = useId();
  const close = () => { if (dismissible) onClose?.(); };
  useFocusTrap(panel, { active: open, onEscape: close });
  useBodyLock(open);
  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-modal flex items-start justify-center overflow-y-auto bg-sidebar/50 p-3 sm:p-8"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx('my-auto w-full max-h-[min(100%,calc(100dvh-1.5rem))] overflow-y-auto rounded-card bg-surface-canvas shadow-pop outline-none sm:max-h-none sm:overflow-visible', SIZES[size] || SIZES.md, className)}
      >
        <div className="flex items-start justify-between gap-3 rounded-t-card border-b border-line bg-white px-4 py-4 sm:gap-4 sm:px-6">
          <div className="min-w-0">
            {title && <h2 id={titleId} className="text-lg font-bold text-ink">{title}</h2>}
            {description && <p id={descId} className="mt-0.5 text-sm text-ink-muted">{description}</p>}
          </div>
          {dismissible && (
            <button type="button" aria-label="Close" data-focus-skip className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={close}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="p-4 sm:p-6">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 rounded-b-card border-t border-line bg-white px-4 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open = true, title = 'Are you sure?', message, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  tone = 'primary', busy = false, onConfirm, onClose, children,
}) {
  return (
    <Modal
      open={open}
      title={title}
      size="sm"
      onClose={onClose}
      dismissible={!busy}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={busy} data-autofocus>{confirmLabel}</Button>
        </>
      )}
    >
      {message && <p className="text-sm text-ink-soft">{message}</p>}
      {children}
    </Modal>
  );
}

const DRAWER_WIDTH = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-xl', xl: 'max-w-3xl' };

export function Drawer({ open = true, title, description, onClose, side = 'right', size = 'md', footer, dismissible = true, children }) {
  const panel = useRef(null);
  const titleId = useId();
  const close = () => { if (dismissible) onClose?.(); };
  useFocusTrap(panel, { active: open, onEscape: close });
  useBodyLock(open);
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-drawer bg-sidebar/40" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cx('absolute inset-y-0 flex w-full flex-col bg-white shadow-pop outline-none', side === 'left' ? 'left-0' : 'right-0', DRAWER_WIDTH[size] || DRAWER_WIDTH.md)}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-4 sm:gap-4 sm:px-5">
          <div className="min-w-0">
            {title && <h2 id={titleId} className="text-base font-bold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
          </div>
          {dismissible && (
            <button type="button" aria-label="Close" data-focus-skip className="grid h-10 w-10 place-items-center rounded-full text-ink-muted hover:bg-surface-sunken" onClick={close}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3 sm:px-5">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}
