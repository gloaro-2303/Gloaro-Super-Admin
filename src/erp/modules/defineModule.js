/**
 * Validates and normalises a module definition. Lives in its own file so
 * module index.jsx files can import it without an import cycle through
 * registry.js (which imports every module eagerly).
 */
export function defineModule(definition) {
  if (!definition?.key) throw new Error('Module definition is missing "key".');
  return {
    enabled: true,
    order: 100,
    routes: [],
    publicRoutes: [],
    menu: [],
    ...definition,
  };
}
