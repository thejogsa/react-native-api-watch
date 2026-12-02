# API Monitor: Session Reference

Reference for work done in `aub-merchant-app` (React Native 0.81.1, React 19.1, TypeScript, Yarn 1.22).
Use it to continue the work in a new folder or a new package repo.

Contents:

1. Earlier fixes (package.json duplicate, iOS version bug)
2. API Monitor: what it does and how it works
3. Files added and changed in the app
4. Env flag `API_MONITOR_ENABLED`
5. Plan: move the monitor into an NPM package
6. Open items
7. Appendix: full source code (generated from the repo)

---

## 1. Earlier fixes

### 1.1 Duplicate package in `package.json`

- `@babel/plugin-transform-nullish-coalescing-operator@7.27.1` was in both `dependencies` and `devDependencies`.
- Removed it from `dependencies` and kept it in `devDependencies`, since a Babel plugin is only needed at build time.
- Run `yarn install` to refresh `yarn.lock`.
- Left as they are (not exact duplicates):
  - `@babel/plugin-proposal-optional-chaining` and `@babel/plugin-proposal-nullish-coalescing-operator` are the old names of the `plugin-transform-*` packages. `babel.config.js` still uses the old `proposal` names.
  - `babel.config.js` loads `@babel/plugin-transform-runtime`, which `package.json` doesn't declare. It only resolves because another package installs it.

### 1.2 iOS `CFBundleShortVersionString` became `1.3.33\n^1.5.0`

- **Cause:** Xcode build phases in `ios/mobileApp.xcodeproj/project.pbxproj` read the version with
  `grep -w 'version":' package.json | cut -d '"' -f4`.
  `-w` treats `-` as a word boundary, so it also matched `"react-native-check-version": "^1.5.0"`.
- **Fix (2 places in `project.pbxproj`):** the *SET CFBundleShortVersionString* phase and the *SET Extension Version From package.json* phase now use
  ```sh
  grep -m1 -E '^[[:space:]]*"version":' package.json | cut -d '"' -f4
  ```
- Repaired `ios/mobileApp/Info.plist` back to `1.3.33`. The build always overwrites this value from `package.json`.
- The old archive in `ios/iOSBuild/` still contains the bad version. Rebuild before uploading.

---

## 2. API Monitor: what it does and how it works

An in-app screen that shows API calls live, for local and QA debugging.

- **Where calls are captured:** inside `send()` and `uploadFileToAws()` in `src/core-services/api-request.service.ts`, not in axios interceptors.
  For encrypted services, axios only sees the encrypted payload. The monitor records the **plaintext request body** and the **decrypted response**.
  Reactotron, which already runs in dev, only sees ciphertext.
- **What gets recorded:** method, URL, status (`pending`, `success`, `error` or `cached`), HTTP code, duration, request and response headers and bodies, and whether the call was encrypted on the wire.
- **Counted as errors:** thrown axios errors, timeout cancellations (`Cancelled (request timeout)`), the `'SSL Pinning Failed'` string result, and HTTP 2xx responses that carry `data.error`.
- **Store:** in memory, using a module-level array and a listener set. The UI reads it with React's `useSyncExternalStore`.
  It keeps the last **200** calls and cuts bodies off at **50,000** characters.
  Records are serialized snapshots, so later changes to the objects don't affect them.
- **Masking:** these keys are replaced with `[REDACTED]` at any depth, in headers and bodies, including in cURL and Share output:
  `authorization, auth, strapiauth, cookie, set-cookie, password, mpin, pin, newmpin, oldmpin, otp, cvv, accesstoken, refreshtoken` (matched case-insensitively).
  Circular references become `[Circular]`.
- **UI:**
  - A draggable floating **API** button shows the total number of calls, a yellow badge for pending calls and a red badge for errors.
  - Tapping it opens a full-screen modal list with a search box (URL, method or status code), filter chips (ALL, ERROR, PENDING), and Clear and Close buttons.
  - The detail view updates live while a call is pending. It has a Copy button per section, plus **Copy cURL** and **Share**.
- **On/off switch:** `isApiMonitorEnabled()` returns `Config.API_MONITOR_ENABLED === 'true'`. When it's off, every store function does nothing and `<ApiMonitor />` renders `null`.

### How `send()` was instrumented

| Point in `send()` | Call |
|---|---|
| Cache hit, before `return cachedData` | `recordCachedApiCall({ method, url, responseBody })` |
| Declared before `try` | `let monitorId: string \| undefined;` |
| After `Url` and headers are built, before `RESET_TIMER` | `monitorId = startApiCall({ method, url: Url, encrypted: isEncrypted, requestHeaders: headers, requestBody: params.obj })` |
| After the `[API Inspect] response` log | `completeApiCall(monitorId, decryptedResponse)` |
| First line of `catch` | `failApiCall(monitorId, err, { method, url, encrypted, requestBody })`. The fallback still records errors thrown before `startApiCall` ran. |

`uploadFileToAws()`: headers were moved into `uploadHeaders`, then `startApiCall` runs, the axios call is wrapped in `try/catch` (`failApiCall` and rethrow), and `completeApiCall` runs on both the encrypted and the plain return path.

---

## 3. Files added and changed in the app

**Added**

```
src/core-services/api-monitor/
  api-monitor.store.ts            store, masking, serialization, cURL builder
  index.ts
  __tests__/api-monitor.store.test.ts   13 tests
src/core-components/api-monitor/
  ApiMonitor.tsx                  draggable floating button, mounts the panel
  ApiMonitorPanel.tsx             list, filters and detail view
  use-api-calls.hook.ts           useSyncExternalStore hook
  index.ts
```

**Changed**

- `src/core-services/api-request.service.ts`: the instrumentation described above. An earlier uncommitted change by the user (the response `__log` no longer prints the body) was kept.
- `src/App.tsx`: `import { ApiMonitor } from '@core-components/api-monitor';` and `<ApiMonitor />` as the last child inside `<ErrorBoundary>`.
- All 12 `.env*` files: `API_MONITOR_ENABLED` added after `ENCRYPTION_STATUS`.

**Verification run**

- 13 out of 13 API monitor tests pass, including the env flag cases.
- `npx tsc --noEmit` reports 0 errors across the project.
- ESLint and Prettier are clean on all changed files.
- The 16 existing test suites that use `send()` still pass (61 tests).
- The UI has **not** been run on a device or simulator yet.

---

## 4. Env flag `API_MONITOR_ENABLED`

| File | Value |
|---|---|
| `.env`, `.env.mr.dev` | `true` |
| `.env.mr`, `.env.mr.sit`, `.env.mr.uat`, `.env.mr.cug`, `.env.mr.prod`, `.env.so`, `.env.so.sit`, `.env.so.prod`, `.env.fn.so`, `.env.fn.so.prod` | `false` |

- Only the exact string `true` turns it on. `TRUE`, `1`, an empty value or a missing value all leave it off.
- `react-native-config` reads values at **native build time**. After changing the flag, rebuild the app, for example with `yarn android:mr:dev:debug` or `yarn ios:mr:dev:debug`. Reloading Metro isn't enough.
- CI (`.ios-ci.yml`, `.android-ci.yml`) changes `PINNING_STATUS` and `ENCRYPTION_STATUS` with `sed` but **not** this flag. Whatever is committed is what ships.
  Option: add `sed -i -e "s|API_MONITOR_ENABLED=.*|API_MONITOR_ENABLED=false|" ".env."$APPIDENTIFIER` to store-build jobs.
- Risk: in a SIT, UAT or release build with the flag on, testers can see decrypted bodies. Masked keys are still hidden.

---

## 5. Plan: move the monitor into an NPM package

**Name and registry:** `@au-sdk/react-native-api-monitor`, published to the existing private GitLab registry:

```
@au-sdk:registry=https://gitlab.au.bank.in/api/v4/projects/213/packages/npm/
```

Keep the auth token in `~/.npmrc` or a CI variable, never in the repo. Don't publish to public npm.

### 5.1 Remove the app-specific parts

| In the app now | In the package |
|---|---|
| `Config.API_MONITOR_ENABLED` (`react-native-config`) | `configureApiMonitor({ enabled })`. The app passes its env value, and the package has no `react-native-config` dependency. |
| Hard-coded mask keys (`mpin`, `otp`, `strapiauth`…) | Generic defaults plus a `redactKeys` option |
| "A 2xx with `data.error` is an error" | An `isErrorResponse(res)` callback, with that rule as the default |
| `@src/...` path aliases | Relative imports |
| `@react-native-clipboard/clipboard` | An optional peer dependency. Hide the Copy buttons if it's missing. |
| Calls in `send()` and `uploadFileToAws()` | **These stay in the app**, because only the service layer sees plaintext and decrypted data. |
| (none) | Optional `attachAxiosMonitor(instance)` helper for apps that don't encrypt |

### 5.2 Layout

Scaffold with `npx create-react-native-library@latest` and choose the *JavaScript library* type, which uses `react-native-builder-bob`.

```
react-native-api-monitor/
  src/
    core/store.ts          from api-monitor.store.ts (no React)
    core/redact.ts
    core/curl.ts
    ui/ApiMonitor.tsx
    ui/ApiMonitorPanel.tsx
    ui/useApiCalls.ts
    index.ts
  __tests__/store.test.ts
  package.json
```

### 5.3 `package.json` (key fields)

```json
{
  "name": "@au-sdk/react-native-api-monitor",
  "version": "0.1.0",
  "main": "lib/commonjs/index.js",
  "module": "lib/module/index.js",
  "types": "lib/typescript/src/index.d.ts",
  "react-native": "src/index.ts",
  "files": ["src", "lib", "!**/__tests__"],
  "peerDependencies": {
    "react": ">=18",
    "react-native": ">=0.72",
    "@react-native-clipboard/clipboard": ">=1.11"
  },
  "peerDependenciesMeta": {
    "@react-native-clipboard/clipboard": { "optional": true }
  },
  "publishConfig": {
    "registry": "https://gitlab.au.bank.in/api/v4/projects/213/packages/npm/"
  }
}
```

The package needs no runtime dependencies.

### 5.4 Public API

```ts
// Setup
configureApiMonitor({
  enabled: boolean,
  maxRecords?: number,                // default 200
  maxBodyChars?: number,              // default 50_000
  redactKeys?: string[],              // added to the defaults
  isErrorResponse?: (res: unknown) => boolean,
});

// Recording calls
startApiCall, completeApiCall, failApiCall, recordCachedApiCall

// Reading the store
getApiCalls, subscribeApiCalls, clearApiCalls, buildCurl, isApiMonitorEnabled

// UI
<ApiMonitor />, <ApiMonitorPanel />, useApiCalls()
```

### 5.5 How the app uses it after migration

```ts
// index.js, before App renders
import Config from 'react-native-config';
import { configureApiMonitor } from '@au-sdk/react-native-api-monitor';

configureApiMonitor({
  enabled: Config.API_MONITOR_ENABLED === 'true',
  redactKeys: ['mpin', 'oldmpin', 'newmpin', 'strapiauth'],
});
```

- `api-request.service.ts`: change only the import to `from '@au-sdk/react-native-api-monitor'`.
- `App.tsx`: import `ApiMonitor` from the package.
- Delete `src/core-services/api-monitor/` and `src/core-components/api-monitor/`.
- Optional: to keep the package out of prod bundles, load it with `require()` inside the `enabled` check instead of a top-level import.

### 5.6 Develop, test and publish

1. **Test locally:** `yarn add file:../react-native-api-monitor`, or use `yalc`. Avoid `yarn link`, because Metro can load a second copy of React through the symlink, which causes "Invalid hook call" errors.
2. **Build:** `yarn prepare` (Bob writes to `lib/`), then `yarn test`.
3. **Publish:** `npm publish`, preferably from a GitLab CI job triggered by a release tag.
4. **Install:** pin the exact version in the app, for example `"@au-sdk/react-native-api-monitor": "0.1.0"`, the same way `@au-sdk/react-native-odfd` is pinned.

---

## 6. Open items

- [ ] Run the monitor UI on Android and iOS simulators. It hasn't been tested on a device.
- [ ] Decide whether store-build CI jobs should force `API_MONITOR_ENABLED=false`.
- [ ] **Check `.env.mr.prod`:** there's an uncommitted change that wasn't part of this work, `PROTECTT_APP_FLAVOR="prod"` → `"nonprod"`. It's probably wrong for a prod build.
- [ ] Run `yarn install` after the `package.json` change.
- [ ] Rebuild iOS before the next upload. The old `ios/iOSBuild/` archive has the bad version string.
- [ ] Optional cleanup: move `babel.config.js` from the `plugin-proposal-*` names to the `plugin-transform-*` names, and declare `@babel/plugin-transform-runtime`.

---

## 7. Appendix: full source code

Copied from the repo when this file was generated. The paths are the app paths.
