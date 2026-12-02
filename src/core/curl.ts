import { ApiCall } from './types';

const q = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";

/** Builds a cURL command from a stored (already masked) call. */
export function buildCurl(call: ApiCall): string {
  const parts = ['curl', '-X', call.method, q(call.url)];
  const headers = call.requestHeaders;
  if (headers && typeof headers === 'object') {
    const h = headers as { [k: string]: unknown };
    Object.keys(h).forEach((k) => {
      parts.push('-H', q(k + ': ' + String(h[k])));
    });
  }
  if (call.requestBody !== undefined && call.requestBody !== null) {
    const body = typeof call.requestBody === 'string' ? call.requestBody : JSON.stringify(call.requestBody);
    parts.push('--data-raw', q(body));
  }
  return parts.join(' ');
}
