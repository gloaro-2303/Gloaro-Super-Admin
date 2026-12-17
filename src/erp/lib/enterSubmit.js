// Keyboard-friendly forms, app-wide: Enter in a field submits the form or screen it belongs to.
//
// - Inside a <form>: submits it (native when it has a submit button; requestSubmit() otherwise,
//   and for <select>, which never submits natively).
// - Outside a <form> (many create screens use plain buttons): clicks the nearest primary action
//   (the shared <Button> with variant "primary", or a submit button) of the dialog / card / page
//   section that holds the field.
// - Textarea: Enter is a new line; Ctrl+Enter (Cmd+Enter on Mac) submits.
// - Skipped: search/filter bars, comboboxes, checkboxes/radios/buttons (native behaviour), key repeat,
//   IME composition, and anything inside [data-enter-submit="off"]. Mark a specific button with
//   data-primary-action to make it the Enter target of its section.

const SKIP_INPUT_TYPES = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'search', 'image', 'hidden']);
const NOT_A_SUBMIT = /\b(delete|remove|cancel|close|back|reset|clear|export|download|print|logout|log out)\b/i;
const BOUNDARY = '[role="dialog"], [data-form-scope], main, body';
const OPT_OUT = '[data-enter-submit="off"], [role="search"], [role="combobox"], [role="listbox"], [role="menu"], [role="grid"]';

function isUsable(button) {
  if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return false;
  if (button.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
  if (button.closest(OPT_OUT)) return false;
  const label = `${button.textContent || ''} ${button.getAttribute('aria-label') || ''}`.trim();
  return !NOT_A_SUBMIT.test(label);
}

function primaryIn(scope) {
  const marked = [...scope.querySelectorAll('button[data-primary-action]')].filter(isUsable);
  if (marked.length) return marked[marked.length - 1];
  const candidates = [...scope.querySelectorAll('button[data-variant="primary"], button[type="submit"]')].filter(isUsable);
  // Action buttons sit after the fields: the last one is the screen's main action.
  return candidates.length ? candidates[candidates.length - 1] : null;
}

/** The button Enter should press for a field outside any <form>, or null. */
export function primaryActionFor(field) {
  let node = field.parentElement;
  while (node) {
    const found = primaryIn(node);
    if (found) return found;
    if (node.matches(BOUNDARY)) return null;
    node = node.parentElement;
  }
  return null;
}

function enterTarget(event) {
  const field = event.target;
  if (!(field instanceof HTMLElement)) return null;
  const tag = field.tagName;
  if (tag === 'TEXTAREA') return event.ctrlKey || event.metaKey ? field : null;
  if (event.ctrlKey || event.metaKey) return null;
  if (tag === 'SELECT') return field;
  if (tag !== 'INPUT') return null;
  const type = (field.getAttribute('type') || 'text').toLowerCase();
  if (SKIP_INPUT_TYPES.has(type) || field.hasAttribute('list') || field.getAttribute('aria-autocomplete')) return null;
  return field;
}

export function handleEnterKey(event) {
  if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.repeat || event.shiftKey || event.altKey) return;
  const field = enterTarget(event);
  if (!field || field.closest(OPT_OUT) || field.readOnly || field.disabled) return;

  const form = field.closest('form');
  if (form) {
    if (form.closest('[data-enter-submit="off"]')) return;
    const hasSubmit = Boolean(form.querySelector('button[type="submit"]:not([disabled]), input[type="submit"]:not([disabled])'));
    // Browsers already submit on Enter in an <input> when the form has a submit button.
    if (field.tagName === 'INPUT' && hasSubmit) return;
    event.preventDefault();
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return;
  }

  const button = primaryActionFor(field);
  if (!button) return;
  event.preventDefault();
  button.click();
}

let installed = false;
/** Install once at app start. Runs after React's own handlers, so a component that handles Enter wins. */
export function installEnterSubmit(target = document) {
  if (installed) return () => {};
  installed = true;
  target.addEventListener('keydown', handleEnterKey);
  return () => {
    installed = false;
    target.removeEventListener('keydown', handleEnterKey);
  };
}
