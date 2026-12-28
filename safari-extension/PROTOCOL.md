# Toone Safari extension protocol, version 1

How the Toone app, the extension's native handler and the extension's JavaScript talk.
This is the only interface between this folder and the Toone app. The Swift types live
in `Shared/TooneSafariBridge.swift`, which both sides compile. The JavaScript side is
`Extension/protocol.js` and `Extension/background.js`.

Every JSON object in this protocol carries `"v": 1`. A reader that finds any other
version rejects the whole object (`unsupported-version`); it never guesses.

```
 Toone app                         App Group mailbox                 Safari
 ─────────                         ─────────────────                 ──────
 1. write requests/<id>.json  ───▶  requests/<id>.json
 2. dispatchMessage("toone.capture-requested")  ─────────────────▶  background.js (if awake)
    and/or bring Safari forward (window focus wakes the background)
                                                                    3. sendNativeMessage {type:"poll"}
                                    profiles/<profile>.json  ◀───   SafariWebExtensionHandler
                                    reply {request:{requestId}} ───▶
                                                                    4. cookies.getAllCookieStores()
                                                                       cookies.getAll({storeId}) per store
                                                                    5. capture.begin / capture.chunk… / capture.end
                                    results/<id>.json  ◀───────────  SafariWebExtensionHandler
 6. read results/<id>.json, delete it at once  ◀──
 7. inject into a fresh WKWebsiteDataStore
```

## 1. App Group mailbox

The app and the extension share one App Group. Its identifier is in both Info.plists
under `TooneSafariAppGroup`. Inside the group container:

| Path | Written by | Read by | Holds cookies | Lifetime |
|---|---|---|---|---|
| `TooneSafariBridge/` | both | both | | directory, mode `0700` |
| `profiles/<profileKey>.json` | handler, on every `poll` | Toone | **no** | kept; overwritten on each check-in |
| `requests/<requestId>.json` | Toone, on a user action | handler | no | ≤ 120 s; deleted when the capture ends, fails, or expires |
| `staging/<requestId>/` | handler, while chunks arrive | handler | yes | removed when the capture ends or fails; purged after 120 s |
| `results/<requestId>.json` | handler | Toone | yes | **deleted by Toone as soon as it is read**; purged unread after 120 s |

All files are mode `0600` and are written to a temporary name, then renamed, so a reader
never sees a partial file.

- `profileKey` is `"default"` for Safari's default (Personal) profile, otherwise the
  lowercase UUID Safari passes in `SFExtensionProfileKey`. Anything else is rejected.
- `requestId` is a lowercase UUID. Anything else is rejected.

### `requests/<requestId>.json`

```json
{ "v": 1, "requestId": "…uuid…", "profileKey": "default",
  "createdAt": 1762090000.0, "expiresAt": 1762090120.0 }
```

### `profiles/<profileKey>.json`

```json
{ "v": 1, "profileKey": "default", "lastSeen": 1762090000.0,
  "extensionVersion": "1.0.0",
  "websiteAccess": { "allSites": false, "siteCount": 0 } }
```

`websiteAccess.allSites` is true when the extension holds `*://*/*`. `siteCount` is the
number of granted host patterns. Both zero means the extension can read no cookies.

### `results/<requestId>.json`

```json
{ "v": 1, "requestId": "…", "profileKey": "default", "capturedAt": 1762090003.2,
  "extensionVersion": "1.0.0",
  "websiteAccess": { "allSites": true, "siteCount": 1 },
  "cookies": [ Cookie, … ],
  "skippedPrivateStores": 0, "skippedPartitioned": 0,
  "failure": null }
```

`failure` is `null` on success, otherwise `"no-website-access"`, `"cookies-unavailable"`,
or a value a newer extension may add (readers map unknown values to "other").

### Cookie

The WebExtensions `cookies.Cookie`, normalized:

| Field | Type | From `cookies.Cookie` |
|---|---|---|
| `name`, `value`, `domain`, `path` | string | as is (`path` defaults to `/`) |
| `hostOnly` | bool | `hostOnly` |
| `secure`, `httpOnly` | bool | as is |
| `sameSite` | `"none"`, `"lax"`, `"strict"`, `"unspecified"` | `no_restriction` → `none`; unknown → `unspecified` |
| `session` | bool | `session`, or true when there is no `expirationDate` |
| `expires` | number or null | `expirationDate` (seconds since 1970); null for session cookies |

Partitioned cookies (with a `partitionKey`) are skipped and counted in
`skippedPartitioned`; version 1 doesn't carry partitions.

## 2. JavaScript → native handler (`browser.runtime.sendNativeMessage`)

Safari ignores the application id; the JavaScript passes `"application.id"`. Safari adds
the profile (`SFExtensionProfileKey`) itself, so the JavaScript never names a profile.

| `type` | Fields | Handler does | Reply |
|---|---|---|---|
| `poll` | `reason`, `extensionVersion`, `websiteAccess` | writes `profiles/<profileKey>.json`, purges expired files | `{ok:true, request:{requestId}}` or `{ok:true, request:null}` |
| `capture.begin` | `requestId`, `chunks`, `total`, `extensionVersion`, `websiteAccess`, `skippedPrivateStores`, `skippedPartitioned` | checks the request exists, is unexpired and is for **this** profile; creates `staging/<requestId>/` | `{ok:true}` |
| `capture.chunk` | `requestId`, `index`, `cookies` (≤ 300) | same check; writes the chunk | `{ok:true}` |
| `capture.end` | `requestId` | same check; joins chunks, verifies count and order, writes `results/<requestId>.json`, deletes staging and the request | `{ok:true, count}` |
| `capture.fail` | `requestId`, `reason`, `websiteAccess` | same check; writes a result with `failure` and no cookies | `{ok:true}` |

Errors reply `{v:1, ok:false, error}` with `error` one of `malformed`,
`unsupported-version`, `unknown-profile`, `no-container`, `unknown-request`,
`incomplete-capture`, `file-system`, `failed`.

Limits: at most 500 chunks and 50,000 cookies per capture.

## 3. Toone → JavaScript (`SFSafariApplication.dispatchMessage`)

Name `toone.capture-requested`, `userInfo` `{ "v": 1, "requestId": "…" }`. Safari
delivers it on the port the background opened with `browser.runtime.connectNative`.
It is only a wake-up: the background answers by sending `poll`, and the request itself
is always read from the mailbox. A message lost because the background was asleep costs
nothing; the other wake-ups (start-up, window focus, the popup) reach the same `poll`.

## 4. Versioning rules

- Version 1 readers reject any `v` other than 1.
- New optional fields may be added within version 1; readers ignore unknown fields.
- Removing or changing the meaning of a field requires version 2. Toone and the
  extension ship in the same app bundle, so both sides always change together.
