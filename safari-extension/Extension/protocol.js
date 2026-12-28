/*
 * protocol.js: constants shared by the background script and the popup.
 * The message format is documented in PROTOCOL.md (protocol version 1).
 */
"use strict";

const TOONE = Object.freeze({
  PROTOCOL_VERSION: 1,
  // Safari ignores the application id and always talks to the containing
  // app's extension handler.
  NATIVE_APP: "application.id",
  // The only host permission the extension ever asks for, and only from the
  // popup when the user clicks "Allow on every website".
  ALL_SITES: ["*://*/*"],
  // Cookies per native message.
  CHUNK_SIZE: 300,
  // Name of the SFSafariApplication.dispatchMessage that wakes a capture.
  WAKE_MESSAGE: "toone.capture-requested",
  // Popup -> background messages.
  POPUP_CHECK_IN: "toone.popup.check-in",
});

/** Website access in this Safari profile. Never throws. */
async function tooneWebsiteAccess() {
  let allSites = false;
  let siteCount = 0;
  try {
    allSites = await browser.permissions.contains({ origins: TOONE.ALL_SITES });
  } catch (_) {
    allSites = false;
  }
  try {
    const granted = await browser.permissions.getAll();
    siteCount = Array.isArray(granted.origins) ? granted.origins.length : 0;
  } catch (_) {
    siteCount = 0;
  }
  return { allSites: Boolean(allSites), siteCount: allSites ? Math.max(siteCount, 1) : siteCount };
}

/** Sends one protocol message to the extension's native handler. */
function tooneSendNative(message) {
  return browser.runtime.sendNativeMessage(
    TOONE.NATIVE_APP,
    Object.assign({ v: TOONE.PROTOCOL_VERSION }, message)
  );
}
