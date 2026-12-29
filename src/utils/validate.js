/** Small validators. Each returns an error message, or undefined when the value is fine. */
export const required = (label) => (value) =>
  (value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length)
    ? `Enter ${label}` : undefined);

export const choose = (label) => (value) => (value ? undefined : `Choose ${label}`);

export const email = (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '') ? undefined : 'Enter a valid email address');

export const optionalUrl = (value) => (!value || /^https?:\/\/\S+$/i.test(value) ? undefined : 'Start the URL with http:// or https://');

/** schema: { field: validator | validator[] } → { field: message } */
export function validate(values, schema) {
  const errors = {};
  Object.entries(schema).forEach(([field, rules]) => {
    for (const rule of [].concat(rules)) {
      const message = rule(values[field], values);
      if (message) { errors[field] = message; break; }
    }
  });
  return errors;
}
