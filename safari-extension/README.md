# Toone for Safari

Toone for Mac comes with a small Safari extension. It brings the sign-ins of one Safari profile into Toone's own browser, so you don't have to sign in to every site again.

This page explains what it does. The source code isn't published here yet.

## What it reads

- The cookies of one Safari profile, including sign-in cookies.
- Nothing else: no pages, history, bookmarks, passwords or form data.

## When

- Only when you ask in Toone, or approve an agent's request there. A request ends after two minutes.
- At other times it only tells Toone its version and whether it may access websites. No cookies are sent.

## Where it goes

- Only to the Toone app on the same Mac. The extension makes no network requests.
- Toone reads the cookies, puts them in a separate Toone browser profile and deletes the handover file. A file nobody read expires after two minutes and is removed at the next check.

## What it never does

- It doesn't read private windows.
- It doesn't change or delete anything in Safari.
- It has no analytics and doesn't log cookies.

## Permissions

Safari returns cookies only for websites an extension may access. The extension asks for that when you click **Allow on every website** in its popup. You can take it back in Safari Settings › Extensions. You need Safari 18 or later, and you turn the extension on for each Safari profile you want to use.

Questions: [hello@trytoone.com](mailto:hello@trytoone.com).
