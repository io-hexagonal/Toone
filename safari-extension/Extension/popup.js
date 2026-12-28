/*
 * popup.js: the toolbar popup. Shows whether the extension has website
 * access, asks for it only when the user clicks, and lets the background
 * check in with Toone (which picks up a capture Toone is waiting for).
 */
"use strict";

function show(id, visible) {
  document.getElementById(id).hidden = !visible;
}

async function render() {
  const access = await tooneWebsiteAccess();
  show("access-granted", access.allSites);
  show("access-partial", !access.allSites && access.siteCount > 0);
  show("access-needed", !access.allSites && access.siteCount === 0);
  if (access.allSites) {
    show("access-manual", false);
  }
  document.getElementById("site-count").textContent = String(access.siteCount);
}

function checkIn() {
  return browser.runtime.sendMessage({ type: TOONE.POPUP_CHECK_IN }).catch(() => undefined);
}

function requestAllSites() {
  // Called directly from the click handler: Safari needs the user gesture.
  show("access-manual", false);
  browser.permissions
    .request({ origins: TOONE.ALL_SITES })
    .catch(() => false)
    .then((granted) => {
      if (!granted) {
        show("access-manual", true);
      }
      return render();
    })
    .then(() => checkIn());
}

document.getElementById("allow").addEventListener("click", requestAllSites);
document.getElementById("allow-all").addEventListener("click", requestAllSites);

render().then(() => checkIn());
