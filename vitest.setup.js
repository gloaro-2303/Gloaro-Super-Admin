/**
 * Node 26 + jsdom can leave `localStorage` / `sessionStorage` undefined
 * (opaque origin). Provide an in-memory Storage so AuthProvider and tests work.
 */
function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      const k = String(key);
      return store.has(k) ? store.get(k) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
    key(index) {
      return [...store.keys()][index] ?? null;
    },
    get length() {
      return store.size;
    },
  };
}

function ensureStorage(name) {
  const existing = globalThis[name];
  if (existing && typeof existing.setItem === 'function') return;
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, name, { value: storage, configurable: true, writable: true });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, name, { value: storage, configurable: true, writable: true });
  }
}

ensureStorage('localStorage');
ensureStorage('sessionStorage');
