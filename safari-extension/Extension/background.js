/*
 * background.js: the Toone Safari extension's (non-persistent) background.
 *
 * What it does, and nothing else:
 *   1. Checks in with Toone ("poll") when Safari wakes it: at start-up, when
 *      website access changes, when a Safari window gains focus (at most
 *      every few seconds), when the popup opens, or when Toone sends a wake
 *      message. A check-in carries no cookies: only this extension's version
 *      and whether it has website access.
 *   2. If, and only if, Toone answers a check-in with a pending capture
 *      request (which Toone creates only when the user asks for it), it
 *      reads this Safari profile's cookies and hands them to the extension's
 *      native handler, which passes them to Toone on this Mac.
 *
 * It never reads private-browsing cookies, never makes a network request,
 * never logs a cookie, and keeps nothing in storage.
 */
"use strict";

const WAKE_THROTTLE_MS = 3000;
let lastCheckIn = 0;
let capturing = false;
let wakePort = null;

// ---- Check-in ---------------------------------------------------------------

async function checkIn(reason, force) {
  const now = Date.now();
  if (!force && now - lastCheckIn < WAKE_THROTTLE_MS) {
    return;
  }
  lastCheckIn = now;
  const access = await tooneWebsiteAccess();
  let reply;
  try {
    reply = await tooneSendNative({
      type: "poll",
      reason: String(reason),
      extensionVersion: browser.runtime.getManifest().version,
      websiteAccess: access,
    });
  } catch (_) {
    return; // Toone isn't reachable; nothing to do.
  }
  const request = reply && reply.ok && reply.request;
  if (request && typeof request.requestId === "string") {
    await capture(request.requestId, access);
  }
}

// ---- Capture ----------------------------------------------------------------

async function capture(requestId, access) {
  if (capturing) {
    return;
  }
  capturing = true;
  const extensionVersion = browser.runtime.getManifest().version;
  try {
    if (!access.allSites && access.siteCount === 0) {
      await tooneSendNative({
        type: "capture.fail",
        requestId,
        reason: "no-website-access",
        extensionVersion,
        websiteAccess: access,
      });
      return;
    }
    const read = await readCookies();
    const chunks = [];
    for (let i = 0; i < read.cookies.length; i += TOONE.CHUNK_SIZE) {
      chunks.push(read.cookies.slice(i, i + TOONE.CHUNK_SIZE));
    }
    await expectOk(tooneSendNative({
      type: "capture.begin",
      requestId,
      chunks: chunks.length,
      total: read.cookies.length,
      extensionVersion,
      websiteAccess: access,
      skippedPrivateStores: read.skippedPrivateStores,
      skippedPartitioned: read.skippedPartitioned,
    }));
    for (let index = 0; index < chunks.length; index += 1) {
      await expectOk(tooneSendNative({ type: "capture.chunk", requestId, index, cookies: chunks[index] }));
    }
    await expectOk(tooneSendNative({ type: "capture.end", requestId }));
  } catch (_) {
    try {
      await tooneSendNative({
        type: "capture.fail",
        requestId,
        reason: "cookies-unavailable",
        extensionVersion,
        websiteAccess: access,
      });
    } catch (__) {
      // Toone times out and explains.
    }
  } finally {
    capturing = false;
  }
}

async function expectOk(promise) {
  const reply = await promise;
  if (!reply || reply.ok !== true) {
    throw new Error("native handler refused the message");
  }
  return reply;
}

/**
 * All cookies of this Safari profile's non-private cookie stores.
 * Safari 18 returns [] from getAll() without a storeId in a background
 * script, so every store is queried by id.
 */
async function readCookies() {
  let stores = [];
  try {
    stores = await browser.cookies.getAllCookieStores();
  } catch (_) {
    stores = [];
  }
  const byKey = new Map();
  let skippedPrivateStores = 0;
  let skippedPartitioned = 0;

  const add = (cookie) => {
    if (cookie.partitionKey) {
      skippedPartitioned += 1; // Partitioned cookies are not supported in v1.
      return;
    }
    const record = toRecord(cookie);
    const key = `${record.name}\u0000${record.domain}\u0000${record.path}`;
    const existing = byKey.get(key);
    if (!existing || (record.expires || Infinity) > (existing.expires || Infinity)) {
      byKey.set(key, record);
    }
  };

  for (const store of stores) {
    if (await isPrivateStore(store)) {
      skippedPrivateStores += 1;
      continue;
    }
    const cookies = await browser.cookies.getAll({ storeId: store.id });
    cookies.forEach(add);
  }
  if (stores.length === 0) {
    // No store list at all: fall back to the default store.
    const cookies = await browser.cookies.getAll({});
    cookies.forEach(add);
  }
  return { cookies: Array.from(byKey.values()), skippedPrivateStores, skippedPartitioned };
}

/** True when a cookie store belongs to private browsing. Errs on "private". */
async function isPrivateStore(store) {
  if (store.incognito === true) {
    return true;
  }
  if (/private|incognito|ephemeral/i.test(String(store.id))) {
    return true;
  }
  for (const tabId of store.tabIds || []) {
    try {
      const tab = await browser.tabs.get(tabId);
      if (tab && tab.incognito) {
        return true;
      }
    } catch (_) {
      // A tab that closed meanwhile says nothing about the store.
    }
  }
  return false;
}

/** A WebExtensions cookie in the protocol's shape (PROTOCOL.md, "Cookie"). */
function toRecord(cookie) {
  const session = Boolean(cookie.session) || typeof cookie.expirationDate !== "number";
  return {
    name: String(cookie.name),
    value: String(cookie.value),
    domain: String(cookie.domain),
    hostOnly: Boolean(cookie.hostOnly),
    path: cookie.path ? String(cookie.path) : "/",
    secure: Boolean(cookie.secure),
    httpOnly: Boolean(cookie.httpOnly),
    sameSite: sameSiteOf(cookie.sameSite),
    session,
    expires: session ? null : cookie.expirationDate,
  };
}

function sameSiteOf(value) {
  switch (value) {
    case "no_restriction":
      return "none";
    case "lax":
      return "lax";
    case "strict":
      return "strict";
    default:
      return "unspecified";
  }
}

// ---- Wake-ups ---------------------------------------------------------------

/** Toone's SFSafariApplication.dispatchMessage arrives on this port. */
function connectWakePort() {
  try {
    wakePort = browser.runtime.connectNative(TOONE.NATIVE_APP);
    wakePort.onMessage.addListener((message) => {
      if (message && message.name === TOONE.WAKE_MESSAGE) {
        checkIn("wake", true);
      }
    });
    wakePort.onDisconnect.addListener(() => {
      wakePort = null;
    });
  } catch (_) {
    wakePort = null;
  }
}

browser.runtime.onStartup.addListener(() => checkIn("startup", true));
browser.runtime.onInstalled.addListener(() => checkIn("installed", true));
browser.permissions.onAdded.addListener(() => checkIn("access", true));
browser.permissions.onRemoved.addListener(() => checkIn("access", true));
browser.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== browser.windows.WINDOW_ID_NONE) {
    checkIn("focus", false);
  }
});
browser.runtime.onMessage.addListener((message, sender) => {
  if (!message || message.type !== TOONE.POPUP_CHECK_IN) {
    return undefined;
  }
  // Only this extension's own popup may ask for a check-in.
  if (sender && sender.id && sender.id !== browser.runtime.id) {
    return undefined;
  }
  return checkIn("popup", true).then(() => ({ ok: true }));
});

connectWakePort();
checkIn("loaded", false);
