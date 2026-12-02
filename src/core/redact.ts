export const REDACTED = '[REDACTED]';
export const CIRCULAR = '[Circular]';

export const DEFAULT_REDACT_KEYS = [
  'authorization', 'proxyauthorization', 'auth', 'cookie', 'setcookie',
  'password', 'pass', 'pin', 'otp', 'cvv', 'secret', 'clientsecret',
  'token', 'accesstoken', 'refreshtoken', 'idtoken', 'apikey', 'xapikey',
];

export function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[-_]/g, '');
}

/**
 * Deep-copies `value` into plain data: masks sensitive keys at any depth,
 * replaces circular references, and turns Errors/functions into readable values.
 * JSON-looking strings are parsed first so keys inside them can be masked.
 */
export function sanitize(value: unknown, redactSet: { [k: string]: true }): unknown {
  const seen: unknown[] = [];

  const walk = (v: unknown, depth: number): unknown => {
    if (typeof v === 'string') {
      const t = v.trim();
      if ((t[0] === '{' || t[0] === '[') && depth === 0) {
        try {
          return walk(JSON.parse(t), depth + 1);
        } catch (e) {
          return v;
        }
      }
      return v;
    }
    if (v === null || v === undefined) return v;
    if (typeof v === 'function') return '[Function]';
    if (typeof v !== 'object') return v;
    if (seen.indexOf(v) !== -1) return CIRCULAR;
    if (v instanceof Error) return { name: v.name, message: v.message };
    if (v instanceof Date) return v.toISOString();

    seen.push(v);
    let out: unknown;
    if (Array.isArray(v)) {
      out = v.map((item) => walk(item, depth + 1));
    } else {
      const obj: { [k: string]: unknown } = {};
      const src = v as { [k: string]: unknown };
      Object.keys(src).forEach((k) => {
        obj[k] = redactSet[normalizeKey(k)] ? REDACTED : walk(src[k], depth + 1);
      });
      out = obj;
    }
    seen.pop();
    return out;
  };

  return walk(value, 0);
}

export function buildRedactSet(extra?: string[]): { [k: string]: true } {
  const set: { [k: string]: true } = {};
  DEFAULT_REDACT_KEYS.concat(extra || []).forEach((k) => {
    set[normalizeKey(k)] = true;
  });
  return set;
}
