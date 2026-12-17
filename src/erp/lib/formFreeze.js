/*
 * Freezes a <form> while the save it triggered is in flight.
 *
 * A capture-phase "submit" listener remembers the form that was just submitted. The
 * api.js interceptors then attribute every mutating request (POST/PUT/PATCH/DELETE)
 * that starts shortly after to that form. While any of them is pending the form gets
 * the `inert` attribute (no typing, clicking or focusing inside it, so no double
 * submit either) plus `data-submitting` for styling. It is released when the last
 * request settles, success or error.
 *
 * Forms that only search (GET) are never frozen. Opt a form out with `data-no-freeze`.
 */

const MUTATING = new Set(['post', 'put', 'patch', 'delete']);
/** How long after a submit (or after its last request settled) a new request still belongs to it. */
export const CLAIM_WINDOW_MS = 2000;
/** Grace period before unfreezing, so chained requests (upload, then save) keep it frozen. */
const RELEASE_DELAY_MS = 60;

let candidate = null; // { form, at }
const pending = new Map(); // form -> in-flight request count

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function freeze(form) {
  form.setAttribute('inert', '');
  form.setAttribute('aria-busy', 'true');
  form.setAttribute('data-submitting', '');
}

function unfreeze(form) {
  form.removeAttribute('inert');
  form.removeAttribute('aria-busy');
  form.removeAttribute('data-submitting');
}

export function isFrozen(form) {
  return (pending.get(form) || 0) > 0;
}

function onSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || form.hasAttribute('data-no-freeze')) return;
  candidate = { form, at: now() };
}

let installed = false;
export function installFormFreeze(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || installed) return;
  doc.addEventListener('submit', onSubmit, true);
  installed = true;
}

/** Axios request interceptor: claim a mutating request for the recently submitted form. */
export function claimRequest(config) {
  if (!config || config.__freezeForm) return config; // retried request: already claimed
  const method = String(config.method || 'get').toLowerCase();
  if (!MUTATING.has(method) || !candidate) return config;
  const { form, at } = candidate;
  const recent = now() - at <= CLAIM_WINDOW_MS;
  // Stale submit (and nothing still saving for it), or the form was removed: let go.
  if (!form.isConnected || (!recent && !isFrozen(form))) {
    candidate = null;
    return config;
  }
  config.__freezeForm = form;
  const count = (pending.get(form) || 0) + 1;
  pending.set(form, count);
  if (count === 1) freeze(form);
  return config;
}

/** Call once the request (including any 401 retry) has settled. Idempotent per config. */
export function releaseRequest(config) {
  const form = config?.__freezeForm;
  if (!form || config.__freezeReleased) return;
  config.__freezeReleased = true;
  const count = (pending.get(form) || 1) - 1;
  if (count > 0) { pending.set(form, count); return; }
  pending.delete(form);
  // Let a follow-up request from the same submit handler claim the form again.
  if (candidate?.form === form) candidate.at = now();
  setTimeout(() => { if (!isFrozen(form)) unfreeze(form); }, RELEASE_DELAY_MS);
}

/** Wires the claim/release hooks into an axios instance (after its other interceptors). */
export function attachFormFreeze(instance) {
  instance.interceptors.request.use(claimRequest);
  instance.interceptors.response.use(
    (response) => { releaseRequest(response.config); return response; },
    (error) => { releaseRequest(error?.config); return Promise.reject(error); },
  );
}

/** Test helper. */
export function resetFormFreeze() {
  candidate = null;
  for (const form of pending.keys()) unfreeze(form);
  pending.clear();
}
