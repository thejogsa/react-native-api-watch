import {
  clearApiCalls, completeApiCall, configureNetworkLens, failApiCall, getApiCalls,
  recordApiCall, recordCachedApiCall, resetNetworkLens, startApiCall, subscribeApiCalls,
} from '../src/core/store';
import { buildCurl } from '../src/core/curl';

beforeEach(() => {
  resetNetworkLens();
  configureNetworkLens({ enabled: true });
});

test('does nothing when disabled', () => {
  configureNetworkLens({ enabled: false });
  expect(startApiCall({ url: 'http://x' })).toBeUndefined();
  recordCachedApiCall({ url: 'http://x' });
  expect(getApiCalls()).toHaveLength(0);
});

test('start then complete records success and duration', () => {
  const id = startApiCall({ method: 'post', url: 'http://x', requestBody: { a: 1 } });
  expect(getApiCalls()[0].status).toBe('pending');
  completeApiCall(id, { ok: true }, { statusCode: 200 });
  const c = getApiCalls()[0];
  expect(c.status).toBe('success');
  expect(c.method).toBe('POST');
  expect(c.statusCode).toBe(200);
  expect(c.responseBody).toEqual({ ok: true });
  expect(typeof c.durationMs).toBe('number');
});

test('HTTP >= 400 and body.error count as errors', () => {
  completeApiCall(startApiCall({ url: 'a' }), {}, { statusCode: 500 });
  completeApiCall(startApiCall({ url: 'b' }), { error: 'nope' }, { statusCode: 200 });
  expect(getApiCalls().map((c) => c.status)).toEqual(['error', 'error']);
});

test('custom isErrorResponse', () => {
  configureNetworkLens({ isErrorResponse: (b: any) => b && b.code !== 0 });
  completeApiCall(startApiCall({ url: 'a' }), { code: 5 }, { statusCode: 200 });
  expect(getApiCalls()[0].status).toBe('error');
});

test('failApiCall updates existing and falls back when id missing', () => {
  const id = startApiCall({ url: 'a' });
  failApiCall(id, new Error('timeout'));
  expect(getApiCalls()[0]).toMatchObject({ status: 'error', error: 'timeout' });
  failApiCall(undefined, 'boom', { url: 'b', method: 'GET' });
  expect(getApiCalls()[0]).toMatchObject({ url: 'b', status: 'error', error: 'boom' });
});

test('redacts sensitive keys at any depth, in JSON strings, and handles circulars', () => {
  const circ: any = { Authorization: 'Bearer abc', nested: { 'x-api-key': 'k', password: 'p', keep: 1 } };
  circ.self = circ;
  const id = startApiCall({ url: 'a', requestHeaders: { Authorization: 'Bearer t' }, requestBody: circ });
  completeApiCall(id, '{"token":"zzz","a":1}');
  const c = getApiCalls()[0];
  expect(c.requestHeaders).toEqual({ Authorization: '[REDACTED]' });
  expect((c.requestBody as any).Authorization).toBe('[REDACTED]');
  expect((c.requestBody as any).nested).toEqual({ 'x-api-key': '[REDACTED]', password: '[REDACTED]', keep: 1 });
  expect((c.requestBody as any).self).toBe('[Circular]');
  expect(c.responseBody).toEqual({ token: '[REDACTED]', a: 1 });
});

test('custom redactKeys are added to defaults', () => {
  configureNetworkLens({ redactKeys: ['mpin'] });
  startApiCall({ url: 'a', requestBody: { mpin: '1', otp: '2', ok: 3 } });
  expect(getApiCalls()[0].requestBody).toEqual({ mpin: '[REDACTED]', otp: '[REDACTED]', ok: 3 });
});

test('keeps at most maxRecords, newest first', () => {
  configureNetworkLens({ maxRecords: 3 });
  for (let i = 0; i < 5; i++) startApiCall({ url: 'u' + i });
  expect(getApiCalls().map((c) => c.url)).toEqual(['u4', 'u3', 'u2']);
});

test('truncates large bodies', () => {
  configureNetworkLens({ maxBodyChars: 100 });
  recordApiCall({ url: 'a', responseBody: { big: 'x'.repeat(500) }, statusCode: 200 });
  const body = getApiCalls()[0].responseBody as string;
  expect(typeof body).toBe('string');
  expect(body.endsWith('…[truncated]')).toBe(true);
});

test('stored records are snapshots', () => {
  const body = { a: 1 };
  recordApiCall({ url: 'a', requestBody: body, statusCode: 200 });
  body.a = 2;
  expect(getApiCalls()[0].requestBody).toEqual({ a: 1 });
});

test('subscribe, unsubscribe, clear', () => {
  const fn = jest.fn();
  const off = subscribeApiCalls(fn);
  startApiCall({ url: 'a' });
  expect(fn).toHaveBeenCalledTimes(1);
  off();
  clearApiCalls();
  expect(fn).toHaveBeenCalledTimes(1);
  expect(getApiCalls()).toHaveLength(0);
});

test('recordCachedApiCall and recordApiCall with error', () => {
  recordCachedApiCall({ url: 'c', responseBody: { x: 1 } });
  recordApiCall({ url: 'e', error: new Error('bad') });
  expect(getApiCalls().map((c) => c.status)).toEqual(['error', 'cached']);
});

test('buildCurl escapes quotes and uses masked values', () => {
  recordApiCall({
    method: 'POST', url: 'http://x/y', statusCode: 200,
    requestHeaders: { Authorization: 'Bearer t', 'Content-Type': 'application/json' },
    requestBody: { note: "it's" },
  });
  const curl = buildCurl(getApiCalls()[0]);
  expect(curl).toContain("-X POST 'http://x/y'");
  expect(curl).toContain("-H 'Authorization: [REDACTED]'");
  expect(curl).toContain("--data-raw '{\"note\":\"it'\\''s\"}'");
});

test('failApiCall does not overwrite an already completed call', () => {
  const id = startApiCall({ url: 'a' });
  completeApiCall(id, { m: 'not found' }, { statusCode: 404 });
  failApiCall(id, new Error('HTTP 404'), { url: 'a' });
  expect(getApiCalls()[0]).toMatchObject({ status: 'error', statusCode: 404, responseBody: { m: 'not found' } });
});
