# react-native-api-watch

An in-app API monitor for React Native, with a draggable floating button and inspector screen.

Your app records each request and response through a small set of functions. The inspector shows them live, with sensitive values masked. It has zero native and zero JavaScript dependencies, so there is no linking and no pod install.

## Features

- Works on iOS and Android, with no native code
- Floating, draggable **API** button with total, pending and error counts
- Drag the button to the bottom of the screen to remove it (it returns on the next app start)
- Full-screen inspector with search (URL, method or status code) and ALL / ERROR / PENDING filters
- View request and response headers and bodies for each call
- Live updates while a call is pending
- Copy headers, bodies or the full call, and share it
- Share a cURL representation of the request
- Works with any HTTP client (fetch, axios, XMLHttpRequest, or your own service layer)
- Records plaintext request bodies and decrypted responses if you record them at the service layer
- Masks sensitive keys (`authorization`, `password`, `token`, ...) at any depth, in headers and bodies, including cURL and Share output
- Records calls served from a cache
- Built-in TypeScript definitions
- Can be turned off with one flag: every function becomes a no-op and the UI renders nothing

## Requirements

| | Version |
|---|---|
| React Native | 0.80 or later |
| React | 19.1 or later |

## Screenshots

### Android

<p float="left" align="center">
  <img src="https://raw.githubusercontent.com/thejogsa/react-native-api-watch/main/docs/images/android-list.png" width="300" />
  <img src="https://raw.githubusercontent.com/thejogsa/react-native-api-watch/main/docs/images/android-details.png" width="300" />
</p>

Drag the floating button to the bottom to remove it:

<p align="center">
  <img src="https://raw.githubusercontent.com/thejogsa/react-native-api-watch/main/docs/images/android-draggable.gif" width="300" />
</p>

## Setup

### Install

```bash
yarn add react-native-api-watch
```

or

```bash
npm install --save react-native-api-watch
```

### Configure

Call `configureApiWatch` once in your app's entry point, before the first request.

```ts
import { configureApiWatch } from 'react-native-api-watch';

configureApiWatch({
  enabled: true, // default: __DEV__
});
```

### Record Requests and Responses

The package does not patch `fetch` or XMLHttpRequest. You record calls where you make them, which lets you log plaintext bodies even when your payload is encrypted on the wire.

```ts
import {
  startApiCall,
  completeApiCall,
  failApiCall,
} from 'react-native-api-watch';

async function postLogin(url: string, body: object) {
  const headers = { 'Content-Type': 'application/json' };
  const id = startApiCall({ method: 'POST', url, requestHeaders: headers, requestBody: body });
  try {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const data = await res.json();
    completeApiCall(id, data, { statusCode: res.status });
    return data;
  } catch (e) {
    failApiCall(id, e, { method: 'POST', url }); // fallback records it even if `id` is undefined
    throw e;
  }
}
```

A call becomes an error when the HTTP status is 400 or higher, or when `isErrorResponse(body)` returns true. `failApiCall` leaves a call alone if it has already been completed.

For a call that has already finished, or one served from a cache:

```ts
import { recordApiCall, recordCachedApiCall } from 'react-native-api-watch';

recordApiCall({ method: 'GET', url, statusCode: 200, responseBody: data, durationMs: 120 });
recordCachedApiCall({ method: 'GET', url, responseBody: cachedData });
```

### Display Requests and Responses

Mount `<ApiWatch />` once near the root of your app. It shows the floating button and opens the inspector. Drag the button to the bottom of the screen to remove it.

```tsx
import { ApiWatch } from 'react-native-api-watch';

export default function App() {
  return (
    <>
      <MyApp />
      <ApiWatch />
    </>
  );
}
```

#### Remove the floating button

Drag the **API** button toward the bottom of the screen. A round remove target appears, and it turns red when the button is over it. Release the button there to delete it. The button comes back the next time the app starts. A plain tap still opens the inspector.

<p align="center">
  <img src="https://raw.githubusercontent.com/thejogsa/react-native-api-watch/main/docs/images/android-draggable.gif" width="300" />
</p>

To open the inspector from your own button instead, render the panel directly:

```tsx
import { ApiWatchPanel } from 'react-native-api-watch';

<ApiWatchPanel visible={open} onClose={() => setOpen(false)} />
```

### Configuration options

All options are passed to `configureApiWatch`.

| Option | Default | Description |
|---|---|---|
| `enabled` | `__DEV__` | Master switch. When `false`, nothing is recorded and the UI renders `null`. |
| `maxRecords` | `200` | Number of calls kept in memory. The oldest are dropped first. |
| `maxBodyChars` | `50000` | Bodies longer than this are truncated. |
| `redactKeys` | `[]` | Extra keys to mask, added to the defaults. |
| `isErrorResponse` | body has a truthy `error` | Decide that a response is an error even when the HTTP status is 2xx. |
| `copyToClipboard` | none | Enables the Copy buttons. See below. |

#### Enable with an environment flag

```ts
import Config from 'react-native-config';

configureApiWatch({ enabled: Config.API_MONITOR_ENABLED === 'true' });
```

The package can be used in release builds behind a flag, for example in QA builds. Masked keys stay hidden, but decrypted bodies are visible to anyone who opens the inspector, so keep it off in store builds.

#### Masking

These keys are replaced with `[REDACTED]` at any depth, in headers and bodies. Matching ignores case, `-` and `_`:

`authorization`, `proxy-authorization`, `auth`, `cookie`, `set-cookie`, `password`, `pass`, `pin`, `otp`, `cvv`, `secret`, `client_secret`, `token`, `access_token`, `refresh_token`, `id_token`, `api_key`, `x-api-key`

Add your own with `redactKeys`:

```ts
configureApiWatch({ redactKeys: ['mpin', 'strapiauth'] });
```

JSON strings are parsed before masking, and circular references become `[Circular]`. Stored records are snapshots, so later changes to your objects do not affect them.

#### Copy to clipboard

The package has no clipboard dependency. Pass the function you already use and the Copy and Copy cURL buttons appear. Without it, they are hidden and Share still works.

```ts
import Clipboard from '@react-native-clipboard/clipboard';

configureApiWatch({ copyToClipboard: (text) => Clipboard.setString(text) });
```

#### Custom error rule

```ts
configureApiWatch({
  isErrorResponse: (body: any) => body?.status === 'FAILED',
});
```

### Read the recorded calls

```ts
import {
  getApiCalls,
  subscribeApiCalls,
  clearApiCalls,
  buildCurl,
  useApiCalls,
} from 'react-native-api-watch';

const calls = useApiCalls();        // hook: live list, newest first
const unsubscribe = subscribeApiCalls((calls) => {});
const curl = buildCurl(getApiCalls()[0]);
clearApiCalls();
```

## API reference

| Export | Purpose |
|---|---|
| `configureApiWatch(options)` | Set options. Call once at startup. |
| `startApiCall(input)` | Record a pending call. Returns an id, or `undefined` when disabled. |
| `completeApiCall(id, responseBody, { statusCode, responseHeaders })` | Finish a call. |
| `failApiCall(id, error, fallback?)` | Mark a call failed. With `fallback`, records it even without an id. |
| `recordApiCall(input)` | Record a finished call in one step. |
| `recordCachedApiCall(input)` | Record a call served from a cache. |
| `getApiCalls()` / `subscribeApiCalls(fn)` / `clearApiCalls()` | Read and manage the store. |
| `buildCurl(call)` | cURL command for a recorded call. |
| `isApiWatchEnabled()` | Current value of the `enabled` flag. |
| `<ApiWatch />` | Floating button plus inspector. |
| `<ApiWatchPanel visible onClose />` | Inspector only. |
| `useApiCalls()` | Hook returning the live list. |

Types: `ApiCall`, `ApiCallStatus`, `StartCallInput`, `CompleteCallOptions`, `ApiWatchConfig`.

## Example App

The `example` folder is a React Native 0.80 app that makes a few dummy API calls through `example/src/api/apiClient.ts`. Metro loads the package from `../src`, so edits show up without republishing.

```sh
npm install
cd example
npm install
cd ios && bundle exec pod install && cd ..   # iOS only
npm start
npm run android   # or npm run ios
```

If another Metro server already uses port 8081, start this one on a different port:

```sh
npx react-native start --port 8082
npx react-native run-android --no-packager --port 8082
```

## Why

Network requests can be debugged with desktop tools, but those need a debug build and a connected machine. Many apps also encrypt their payloads, so proxy tools show only ciphertext.

This library records calls at the point where your app still has the plaintext request and the decrypted response. The inspector lives inside the app, so QA testers can read a failing call and share it with developers without any tooling.

## Contributing

```sh
npm install
npm test          # unit tests for the store, masking and cURL builder
npm run typecheck
npm run build     # compiles src to lib
```

## License

MIT
