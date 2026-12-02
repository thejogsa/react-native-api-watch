import { buildRedactSet, sanitize } from './redact';
import {
  ApiCall,
  CompleteCallOptions,
  NetworkLensConfig,
  StartCallInput,
} from './types';

declare const __DEV__: boolean | undefined;

const DEFAULTS = { maxRecords: 200, maxBodyChars: 50000 };

const defaultIsError = (body: unknown): boolean =>
  !!body && typeof body === 'object' && !Array.isArray(body) && !!(body as { error?: unknown }).error;

let enabled = typeof __DEV__ !== 'undefined' ? !!__DEV__ : false;
let maxRecords = DEFAULTS.maxRecords;
let maxBodyChars = DEFAULTS.maxBodyChars;
let redactSet = buildRedactSet();
let isErrorResponse: (body: unknown) => boolean = defaultIsError;
let clipboardFn: ((text: string) => void) | undefined;

// Newest first. Replaced (never mutated) on each change so UIs can compare by reference.
let calls: ApiCall[] = [];
const listeners: Array<(c: ApiCall[]) => void> = [];
let counter = 0;

export function configureNetworkLens(config: NetworkLensConfig = {}): void {
  if (config.enabled !== undefined) enabled = config.enabled;
  if (config.maxRecords !== undefined) maxRecords = Math.max(1, config.maxRecords);
  if (config.maxBodyChars !== undefined) maxBodyChars = Math.max(100, config.maxBodyChars);
  if (config.redactKeys) redactSet = buildRedactSet(config.redactKeys);
  if (config.isErrorResponse) isErrorResponse = config.isErrorResponse;
  if (config.copyToClipboard) clipboardFn = config.copyToClipboard;
  if (calls.length > maxRecords) {
    calls = calls.slice(0, maxRecords);
    emit();
  }
}

export function isNetworkLensEnabled(): boolean {
  return enabled;
}

export function getCopyToClipboard(): ((text: string) => void) | undefined {
  return clipboardFn;
}

function emit(): void {
  listeners.slice().forEach((l) => l(calls));
}

function snapshot(value: unknown): unknown {
  if (value === undefined) return undefined;
  let clean: unknown;
  try {
    clean = sanitize(value, redactSet);
  } catch (e) {
    return '[Unserializable]';
  }
  if (typeof clean === 'string') {
    return clean.length > maxBodyChars ? clean.slice(0, maxBodyChars) + '…[truncated]' : clean;
  }
  try {
    const text = JSON.stringify(clean);
    if (text !== undefined && text.length > maxBodyChars) {
      return text.slice(0, maxBodyChars) + '…[truncated]';
    }
  } catch (e) {
    return '[Unserializable]';
  }
  return clean;
}

function update(id: string, patch: Partial<ApiCall>): void {
  let found = false;
  calls = calls.map((c) => {
    if (c.id !== id) return c;
    found = true;
    return { ...c, ...patch };
  });
  if (found) emit();
}

function add(call: ApiCall): void {
  calls = [call].concat(calls).slice(0, maxRecords);
  emit();
}

function makeCall(input: StartCallInput, status: ApiCall['status']): ApiCall {
  counter += 1;
  return {
    id: Date.now().toString(36) + '-' + counter,
    method: (input.method || 'GET').toUpperCase(),
    url: input.url,
    status,
    startedAt: Date.now(),
    requestHeaders: snapshot(input.requestHeaders),
    requestBody: snapshot(input.requestBody),
    encrypted: input.encrypted,
  };
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch (e) {
    return String(err);
  }
}

/** Records the start of a call. Returns an id for completeApiCall/failApiCall, or undefined when disabled. */
export function startApiCall(input: StartCallInput): string | undefined {
  if (!enabled) return undefined;
  const call = makeCall(input, 'pending');
  add(call);
  return call.id;
}

/** Marks a call as finished with its response. Becomes 'error' for HTTP >= 400 or when isErrorResponse(body) is true. */
export function completeApiCall(
  id: string | undefined,
  responseBody?: unknown,
  options: CompleteCallOptions = {},
): void {
  if (!enabled || !id) return;
  const existing = calls.filter((c) => c.id === id)[0];
  if (!existing) return;
  const { statusCode } = options;
  let failed = typeof statusCode === 'number' && statusCode >= 400;
  let error: string | undefined = failed ? 'HTTP ' + statusCode : undefined;
  if (!failed) {
    let flagged = false;
    try {
      flagged = isErrorResponse(responseBody);
    } catch (e) {
      flagged = false;
    }
    if (flagged) {
      failed = true;
      error = 'Error in response body';
    }
  }
  update(id, {
    status: failed ? 'error' : 'success',
    statusCode,
    durationMs: Date.now() - existing.startedAt,
    responseHeaders: snapshot(options.responseHeaders),
    responseBody: snapshot(responseBody),
    error,
  });
}

/**
 * Marks a call as failed. If `id` is undefined or unknown (e.g. the error happened before
 * startApiCall ran), pass `fallback` to still record the failure.
 */
export function failApiCall(
  id: string | undefined,
  err: unknown,
  fallback?: StartCallInput & CompleteCallOptions,
): void {
  if (!enabled) return;
  const existing = id ? calls.filter((c) => c.id === id)[0] : undefined;
  const message = errorMessage(err);
  if (existing) {
    // Already completed (e.g. an HTTP error recorded by completeApiCall): keep its status code and body.
    if (existing.status !== 'pending') return;
    update(existing.id, {
      status: 'error',
      durationMs: Date.now() - existing.startedAt,
      error: message,
      statusCode: fallback && fallback.statusCode,
      responseHeaders: fallback ? snapshot(fallback.responseHeaders) : undefined,
    });
  } else if (fallback) {
    const call = makeCall(fallback, 'error');
    call.error = message;
    call.durationMs = 0;
    call.statusCode = fallback.statusCode;
    add(call);
  }
}

/** Records a call that was served from a cache and never hit the network. */
export function recordCachedApiCall(input: StartCallInput & { responseBody?: unknown }): void {
  if (!enabled) return;
  const call = makeCall(input, 'cached');
  call.durationMs = 0;
  call.responseBody = snapshot(input.responseBody);
  add(call);
}

/** One-shot: records a call that has already finished. */
export function recordApiCall(
  input: StartCallInput & CompleteCallOptions & { responseBody?: unknown; durationMs?: number; error?: unknown },
): void {
  if (!enabled) return;
  const id = startApiCall(input);
  if (input.error !== undefined) {
    failApiCall(id, input.error, input);
  } else {
    completeApiCall(id, input.responseBody, input);
  }
  if (id && input.durationMs !== undefined) update(id, { durationMs: input.durationMs });
}

export function getApiCalls(): ApiCall[] {
  return calls;
}

export function subscribeApiCalls(listener: (c: ApiCall[]) => void): () => void {
  listeners.push(listener);
  return () => {
    const i = listeners.indexOf(listener);
    if (i !== -1) listeners.splice(i, 1);
  };
}

export function clearApiCalls(): void {
  calls = [];
  emit();
}

/** Test helper: restores defaults and clears records. */
export function resetNetworkLens(): void {
  enabled = typeof __DEV__ !== 'undefined' ? !!__DEV__ : false;
  maxRecords = DEFAULTS.maxRecords;
  maxBodyChars = DEFAULTS.maxBodyChars;
  redactSet = buildRedactSet();
  isErrorResponse = defaultIsError;
  clipboardFn = undefined;
  calls = [];
  listeners.length = 0;
}
