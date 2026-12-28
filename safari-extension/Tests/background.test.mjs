// Tests for Extension/background.js with a fake `browser` object.
// Run: node --test SafariExtension/Tests/
// Fake data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const extension = path.join(here, "..", "Extension");
const sources = ["protocol.js", "background.js"].map((name) => readFileSync(path.join(extension, name), "utf8"));

function event() {
  const listeners = [];
  return {
    listeners,
    addListener: (fn) => listeners.push(fn),
    fire: (...args) => listeners.map((fn) => fn(...args)),
  };
}

function fakeCookie(index, overrides = {}) {
  return Object.assign({
    name: `fake_${index}`,
    value: `fake-value-${index}`,
    domain: index % 2 ? ".example.test" : "www.example.test",
    hostOnly: index % 2 === 0,
    path: "/",
    secure: true,
    httpOnly: index % 3 === 0,
    sameSite: ["no_restriction", "lax", "strict", "unspecified"][index % 4],
    session: false,
    expirationDate: 2000000000 + index,
    storeId: "0",
  }, overrides);
}

function makeBrowser({ access = { all: true, origins: ["*://*/*"] }, pending = null, stores, cookiesByStore = {}, tabs = {} }) {
  const sent = [];
  const getAllCalls = [];
  const state = { pending };
  const browser = {
    runtime: {
      id: "toone-test",
      getManifest: () => ({ version: "1.0.0" }),
      onStartup: event(),
      onInstalled: event(),
      onMessage: event(),
      sendNativeMessage: async (_app, message) => {
        sent.push(JSON.parse(JSON.stringify(message)));
        if (message.type === "poll") {
          const request = state.pending ? { requestId: state.pending } : null;
          state.pending = null;
          return { v: 1, ok: true, request };
        }
        return { v: 1, ok: true };
      },
      connectNative: () => ({ onMessage: event(), onDisconnect: event() }),
    },
    permissions: {
      contains: async () => access.all,
      getAll: async () => ({ origins: access.origins, permissions: [] }),
      request: async () => true,
      onAdded: event(),
      onRemoved: event(),
    },
    cookies: {
      getAllCookieStores: async () => stores,
      getAll: async (details) => {
        getAllCalls.push(JSON.parse(JSON.stringify(details)));
        return cookiesByStore[details.storeId] || [];
      },
    },
    tabs: {
      get: async (id) => tabs[id] || { id, incognito: false },
    },
    windows: { onFocusChanged: event(), WINDOW_ID_NONE: -1 },
  };
  return { browser, sent, getAllCalls, state };
}

function load(fake) {
  const logged = [];
  const consoleSpy = new Proxy({}, { get: () => (...args) => logged.push(args.join(" ")) });
  const context = vm.createContext({ browser: fake.browser, console: consoleSpy, Date, Map, Array, Object, String, Boolean, Number, Math, JSON, Promise, Error, Infinity });
  for (const source of sources) {
    vm.runInContext(source, context);
  }
  return { context, logged };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test("a check-in without a pending request reads no cookies", async () => {
  const fake = makeBrowser({ stores: [{ id: "0", tabIds: [] }], cookiesByStore: { 0: [fakeCookie(1)] } });
  load(fake);
  await settle();
  assert.equal(fake.sent.length, 1);
  assert.equal(fake.sent[0].type, "poll");
  assert.equal(fake.sent[0].v, 1);
  assert.deepEqual(fake.sent[0].websiteAccess, { allSites: true, siteCount: 1 });
  assert.equal(fake.getAllCalls.length, 0, "cookies are read only for a pending request");
});

test("a pending request captures every non-private store by id, in chunks", async () => {
  const requestId = "0b6c6a1e-6c39-4c5e-9b4e-7d0e8a1d2f00";
  const many = Array.from({ length: 650 }, (_, i) => fakeCookie(i));
  const fake = makeBrowser({
    pending: requestId,
    stores: [{ id: "0", tabIds: [1] }, { id: "1", tabIds: [2] }],
    cookiesByStore: {
      0: [...many, fakeCookie(0), fakeCookie(9999, { partitionKey: { topLevelSite: "https://a.test" } })],
      1: [fakeCookie(5000, { name: "private_fake" })],
    },
    tabs: { 2: { id: 2, incognito: true } },
  });
  const { logged } = load(fake);
  await settle();

  assert.deepEqual(fake.getAllCalls, [{ storeId: "0" }], "the private store is never read; getAll always has a storeId");
  const types = fake.sent.map((m) => m.type);
  assert.deepEqual(types, ["poll", "capture.begin", "capture.chunk", "capture.chunk", "capture.chunk", "capture.end"]);
  const begin = fake.sent[1];
  assert.equal(begin.requestId, requestId);
  assert.equal(begin.total, 650, "duplicates are merged");
  assert.equal(begin.chunks, 3);
  assert.equal(begin.skippedPrivateStores, 1);
  assert.equal(begin.skippedPartitioned, 1);
  const cookies = fake.sent.filter((m) => m.type === "capture.chunk").flatMap((m) => m.cookies);
  assert.equal(cookies.length, 650);
  assert.ok(cookies.every((c) => c.name !== "private_fake"));
  const first = cookies.find((c) => c.name === "fake_1");
  assert.deepEqual(first, {
    name: "fake_1", value: "fake-value-1", domain: ".example.test", hostOnly: false, path: "/",
    secure: true, httpOnly: false, sameSite: "lax", session: false, expires: 2000000001,
  });
  assert.equal(cookies.find((c) => c.name === "fake_0").sameSite, "none");
  assert.equal(cookies.find((c) => c.name === "fake_3").sameSite, "unspecified");
  assert.ok(logged.every((line) => !line.includes("fake-value")), "no cookie value is ever logged");
});

test("session cookies have no expiry", async () => {
  const fake = makeBrowser({
    pending: "1b6c6a1e-6c39-4c5e-9b4e-7d0e8a1d2f00",
    stores: [{ id: "0", tabIds: [] }],
    cookiesByStore: { 0: [fakeCookie(1, { session: true, expirationDate: undefined })] },
  });
  load(fake);
  await settle();
  const cookie = fake.sent.find((m) => m.type === "capture.chunk").cookies[0];
  assert.equal(cookie.session, true);
  assert.equal(cookie.expires, null);
});

test("without website access the capture fails and reads nothing", async () => {
  const fake = makeBrowser({
    access: { all: false, origins: [] },
    pending: "2b6c6a1e-6c39-4c5e-9b4e-7d0e8a1d2f00",
    stores: [{ id: "0", tabIds: [] }],
  });
  load(fake);
  await settle();
  assert.deepEqual(fake.sent.map((m) => m.type), ["poll", "capture.fail"]);
  assert.equal(fake.sent[1].reason, "no-website-access");
  assert.equal(fake.getAllCalls.length, 0);
});

test("Toone's wake message and the popup trigger a check-in", async () => {
  const fake = makeBrowser({ stores: [] });
  let port;
  fake.browser.runtime.connectNative = () => {
    port = { onMessage: event(), onDisconnect: event() };
    return port;
  };
  load(fake);
  await settle();
  port.onMessage.fire({ name: "toone.capture-requested", userInfo: { v: 1 } });
  await settle();
  const replies = fake.browser.runtime.onMessage.fire({ type: "toone.popup.check-in" }, { id: "toone-test" });
  await Promise.all(replies);
  assert.equal(fake.sent.filter((m) => m.type === "poll").length, 3);
  const ignored = fake.browser.runtime.onMessage.fire({ type: "something-else" }, { id: "toone-test" });
  assert.deepEqual(ignored, [undefined]);
});
