import { completeApiCall, failApiCall, startApiCall } from 'react-native-api-watch';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

interface RequestOptions {
  method?: Method;
  headers?: Record<string, string>;
  body?: unknown;
}

/**
 * Example of using the recording API around any HTTP client.
 * Works the same around axios, XMLHttpRequest, or an encrypting service layer:
 * call startApiCall before the request, then completeApiCall or failApiCall after.
 */
export async function request<T = unknown>(url: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers = { 'Content-Type': 'application/json', ...options.headers };

  const id = startApiCall({ method, url, requestHeaders: headers, requestBody: options.body });
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await res.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {
      // keep raw text
    }
    const responseHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    completeApiCall(id, data, { statusCode: res.status, responseHeaders });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return data as T;
  } catch (e) {
    // Ignored if completeApiCall already finished the call; this covers network failures.
    failApiCall(id, e, { method, url });
    throw e;
  }
}
