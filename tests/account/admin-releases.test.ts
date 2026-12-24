import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { archiveLink, archiveSize } from "../../lib/releases";

/* The admin page with the released versions. */

const token = "WykMXEDKXTy4v70ppIvqeWzcZSWJh6ZMmIoEAFISBKw";

test("only the server's own archive links are opened", () => {
  assert.match(archiveLink(`/v1/releases/view/${token}/index.html`), new RegExp(`^https?://[^/]+/v1/releases/view/${token}/index\\.html$`));
  assert.match(archiveLink(`/v1/releases/view/${token}/pictures/1-ring.jpg`), /\/pictures\/1-ring\.jpg$/);
  for (const bad of ["", "https://example.com/x", "//example.com/x", "javascript:alert(1)", `/v1/releases/view/${token}/../../journal`, "/v1/releases/view/short/index.html"]) {
    assert.equal(archiveLink(bad), "", bad);
  }
});

test("sizes are whole megabytes", () => {
  assert.equal(archiveSize(12_853_161), "12 MB");
  assert.equal(archiveSize(10), "1 MB");
});

test("every admin page has the admin menu", () => {
  for (const [page, id] of [["CodesAdminPage", "codes"], ["AffiliatesAdminPage", "affiliates"], ["ReleasesAdminPage", "releases"]]) {
    assert.ok(fs.readFileSync(`components/admin/${page}.tsx`, "utf8").includes(`<AdminNav current="${id}" />`), page);
  }
});
