/** Joins truthy class names. */
export function cx(...parts) {
  return parts.flat().filter(Boolean).join(' ');
}

let counter = 0;
/** Stable-ish id for non-React contexts; prefer React.useId inside components. */
export function uid(prefix = 'ui') {
  counter += 1;
  return `${prefix}-${counter}`;
}
