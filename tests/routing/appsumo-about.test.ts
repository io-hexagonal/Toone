import assert from "node:assert/strict";
import test from "node:test";
import nextConfig from "../../next.config";

test("only AppSumo's visitors go from the About page to toone.si, and only for now", async () => {
  const rules = (await nextConfig.redirects!()).filter((rule) => rule.source === "/en/about");
  assert.equal(rules.length, 2);
  for (const rule of rules) {
    assert.equal(rule.destination, "https://toone.si/about");
    assert.equal("permanent" in rule && rule.permanent, false);
    assert.equal(rule.has?.length, 1, "directories check their badges on this page");
  }
  assert.deepEqual(rules[0].has, [{ type: "query", key: "utm_source", value: "appsumo" }]);
  const referer = new RegExp(`^${rules[1].has![0].value}$`);
  assert.match("https://appsumo.com/products/toone/", referer);
  assert.match("https://www.appsumo.com/", referer);
  assert.doesNotMatch("https://macbase.app/?from=https://appsumo.com/", referer);
});
