# Toone for Safari

The small Safari Web Extension that ships inside the Toone app for macOS. It lets you
bring the sign-ins (cookies) of one Safari profile into Toone's own browser, so Toone
and its agents can work on sites where you're already signed in.

This folder is everything that runs inside Safari. It doesn't depend on the rest of the
Toone code; the app talks to it only through the protocol in [PROTOCOL.md](PROTOCOL.md).

## What it reads

- **Cookies of one Safari profile, including sign-in cookies** (HttpOnly and session
  cookies), through Safari's `browser.cookies` API.
- Nothing else. It doesn't read pages, history, bookmarks, passwords, form data, local
  storage or IndexedDB.

## When

- **Only when you ask from Toone** ("Import Safari profile…" or "Refresh … from
  Safari", or when you approve an agent's request in Toone).
- Toone writes a capture request; the extension reads cookies only when it finds such a
  request for its Safari profile. Requests expire after two minutes.
- When the extension wakes up for any other reason (Safari starts, a window gains
  focus, you open its popup), it only checks in: it tells Toone its version and whether
  it has website access. A check-in carries no cookies.
- There is no background collection and no live sync.

## Where the data goes

- **Only to the Toone app on this Mac**, through an App Group folder that only Toone and
  this extension can open (macOS enforces this).
- A capture is one file with permissions `0600` in a `0700` folder. Toone reads it and
  deletes it immediately; an unread file is deleted after two minutes.
- Toone then puts the cookies into a separate, new Toone browser profile.

## What it never does

- **No private browsing.** Cookie stores of private windows are skipped. The extension
  never asks to run in Private Browsing.
- **No network.** The extension makes no requests, and its native part has no network
  entitlement.
- **No analytics, no telemetry, no remote code.**
- **No logging of cookies.** Logs contain counts only.
- **No writing to Safari.** It never sets or deletes a Safari cookie.

## Permissions

| Permission | Why |
|---|---|
| `cookies` | read the profile's cookies when Toone asks |
| `nativeMessaging` | hand them to the extension's native part, which hands them to Toone |
| `*://*/*`, **optional** | Safari returns cookies only for websites the extension may access. The extension asks for this only when you click **Allow on every website** in its popup, and you can withdraw it in Safari Settings › Extensions. |

Safari turns the extension on per profile: turn it on in each Safari profile you want to
bring into Toone.

## Layout

```
Extension/   manifest.json, background.js, popup.*, protocol.js, icons
             (Safari loads these; copied flat into the extension bundle)
Native/      SafariWebExtensionHandler.swift, Info.plist, PrivacyInfo.xcprivacy,
             SafariExtension.entitlements (the sandboxed app extension Safari talks to)
Shared/      TooneSafariBridge.swift: protocol types and App Group mailbox,
             compiled by both the extension and the Toone app
Tests/       background.test.mjs, popup.test.mjs (Node, fake `browser` object)
PROTOCOL.md  the message and file protocol (version 1)
LICENSE      source-available for inspection only (All Rights Reserved)
```

## Building

The extension is built as a macOS **Safari Web Extension** app extension embedded in a
containing app. In the Toone app it is built by two app-extension targets, one per
edition (Developer ID and Mac App Store), from this same folder.

To build it in your own containing app:

1. In Xcode, add a target: macOS › Safari Extension, type **Web Extension**.
2. Replace the generated files with this folder: `Extension/*` as the extension's
   resources (flat, at the bundle's `Resources` root), `Native/*` and `Shared/*` as its
   sources, `Native/Info.plist` as its Info.plist, `Native/SafariExtension.entitlements`
   as its entitlements.
3. Define the build setting `TOONE_SAFARI_APP_GROUP` (an App Group id prefixed with your
   Team ID, for example `ABCDE12345.com.example.app.safari`) on the extension **and** the
   containing app, give both the `com.apple.security.application-groups` entitlement with
   that id, and set `TooneSafariAppGroup` = `$(TOONE_SAFARI_APP_GROUP)` in the app's
   Info.plist.
4. The extension's bundle identifier must start with the containing app's
   (`<app id>.safari-extension`).
5. Sign with a Developer ID (Safari 18.4 or later) or for the Mac App Store. For local
   development builds, Safari may need Develop › Developer Settings › Allow unsigned
   extensions.

Check the JavaScript with `node --check Extension/*.js` and run
`node --test Tests/` for the background script's tests.

Requires Safari 18 or later: earlier versions don't return HttpOnly cookies to
extensions.

## License

**All Rights Reserved — Source-Available for Inspection Only.** See [LICENSE](LICENSE).

This source code is published so users and reviewers can read, audit, and verify what the
extension does. Copying, modifying, redistributing, or reusing the code in other products
or services requires prior written permission from Hexagonal.io / Matheus Paranhos.
