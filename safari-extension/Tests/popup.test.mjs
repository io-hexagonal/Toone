// Tests for Extension/popup.js with a minimal fake DOM and fake `browser`.
// Run: node --test SafariExtension/Tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const extension = path.join(here, "..", "Extension");
const sources = ["protocol.js", "popup.js"].map((name) => readFileSync(path.join(extension, name), "utf8"));

function makeDom() {
  const elements = new Map();
  const makeEl = (id, hidden = false) => {
    const listeners = new Map();
    const el = {
      id,
      hidden,
      textContent: "",
      addEventListener(type, fn) {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      click() {
        for (const fn of listeners.get("click") || []) {
          fn();
        }
      },
    };
    elements.set(id, el);
    return el;
  };
  makeEl("access-needed", true);
  makeEl("access-granted", true);
  makeEl("access-partial", true);
  makeEl("access-manual", true);
  makeEl("site-count", false);
  makeEl("allow", false);
  makeEl("allow-all", false);

  return {
    document: { getElementById: (id) => elements.get(id) },
    elements,
  };
}

function loadPopup({ access = { all: false, origins: [] }, requestResult = false, requestThrows = false }) {
  const state = { access: { ...access }, messages: [], requestCalls: [] };
  const dom = makeDom();
  const browser = {
    runtime: {
      sendMessage: async (msg) => {
        state.messages.push(JSON.parse(JSON.stringify(msg)));
        return { ok: true };
      },
    },
    permissions: {
      contains: async () => state.access.all,
      getAll: async () => ({ origins: state.access.origins, permissions: [] }),
      request: async (req) => {
        state.requestCalls.push(JSON.parse(JSON.stringify(req)));
        if (requestThrows) {
          throw new Error("denied");
        }
        if (requestResult) {
          state.access = { all: true, origins: ["*://*/*"] };
        }
        return requestResult;
      },
    },
  };
  const context = vm.createContext({
    browser,
    document: dom.document,
    Array,
    Object,
    String,
    Boolean,
    Number,
    Promise,
    Error,
  });
  for (const source of sources) {
    vm.runInContext(source, context);
  }
  return { dom, state };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test("initial render reflects website access and checks in", async () => {
  const none = loadPopup({ access: { all: false, origins: [] } });
  await settle();
  assert.equal(none.dom.elements.get("access-needed").hidden, false);
  assert.equal(none.dom.elements.get("access-partial").hidden, true);
  assert.equal(none.dom.elements.get("access-granted").hidden, true);
  assert.equal(none.dom.elements.get("access-manual").hidden, true);
  assert.deepEqual(none.state.messages, [{ type: "toone.popup.check-in" }]);

  const partial = loadPopup({ access: { all: false, origins: ["https://a.test/*", "https://b.test/*"] } });
  await settle();
  assert.equal(partial.dom.elements.get("access-partial").hidden, false);
  assert.equal(partial.dom.elements.get("site-count").textContent, "2");
  assert.equal(partial.dom.elements.get("access-needed").hidden, true);
  assert.equal(partial.dom.elements.get("access-granted").hidden, true);
});

test("when browser.permissions.request returns false, manual guidance is shown", async () => {
  const { dom, state } = loadPopup({ access: { all: false, origins: [] }, requestResult: false });
  await settle();
  assert.equal(dom.elements.get("access-manual").hidden, true);

  dom.elements.get("allow").click();
  await settle();

  assert.equal(state.requestCalls.length, 1);
  assert.deepEqual(state.requestCalls[0], { origins: ["*://*/*"] });
  assert.equal(dom.elements.get("access-manual").hidden, false, "manual Safari Settings guidance becomes visible");
  assert.equal(dom.elements.get("access-needed").hidden, false);
  assert.equal(dom.elements.get("access-granted").hidden, true);
  assert.equal(state.messages.length, 2, "popup still checks in after permission attempt");
});

test("when browser.permissions.request rejects, manual guidance is shown", async () => {
  const { dom } = loadPopup({ access: { all: false, origins: ["https://a.test/*"] }, requestThrows: true });
  await settle();

  dom.elements.get("allow-all").click();
  await settle();

  assert.equal(dom.elements.get("access-manual").hidden, false);
  assert.equal(dom.elements.get("access-partial").hidden, false);
});

test("when browser.permissions.request returns true, granted state shows and manual guidance stays hidden", async () => {
  const { dom, state } = loadPopup({ access: { all: false, origins: [] }, requestResult: true });
  await settle();

  dom.elements.get("allow").click();
  await settle();

  assert.equal(dom.elements.get("access-granted").hidden, false);
  assert.equal(dom.elements.get("access-needed").hidden, true);
  assert.equal(dom.elements.get("access-manual").hidden, true);
  assert.equal(state.messages.length, 2);
});
