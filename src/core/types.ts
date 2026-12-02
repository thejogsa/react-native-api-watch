export type ApiCallStatus = 'pending' | 'success' | 'error' | 'cached';

export type Headers = Record<string, unknown>;

export interface ApiCall {
  id: string;
  method: string;
  url: string;
  status: ApiCallStatus;
  statusCode?: number;
  startedAt: number;
  durationMs?: number;
  requestHeaders?: unknown;
  requestBody?: unknown;
  responseHeaders?: unknown;
  responseBody?: unknown;
  /** Error message when status is 'error'. */
  error?: string;
  /** True if the payload was encrypted on the wire (you record the plaintext). */
  encrypted?: boolean;
}

export interface StartCallInput {
  method?: string;
  url: string;
  requestHeaders?: Headers;
  requestBody?: unknown;
  encrypted?: boolean;
}

export interface CompleteCallOptions {
  statusCode?: number;
  responseHeaders?: Headers;
}

export interface NetworkLensConfig {
  /** Master switch. Defaults to `__DEV__`. When false, nothing is recorded and the UI renders null. */
  enabled?: boolean;
  /** Max records kept in memory. Default 200. */
  maxRecords?: number;
  /** Bodies longer than this (serialized) are truncated. Default 50000. */
  maxBodyChars?: number;
  /** Extra keys to mask, added to the defaults. Case-insensitive; `-` and `_` are ignored. */
  redactKeys?: string[];
  /** Decide if a response body is an error even when the HTTP code is 2xx. Default: body has a truthy `error` field. */
  isErrorResponse?: (body: unknown) => boolean;
  /** Enables Copy buttons in the UI, e.g. `Clipboard.setString` from @react-native-clipboard/clipboard. */
  copyToClipboard?: (text: string) => void;
}
