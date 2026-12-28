import assert from "node:assert/strict";
import test from "node:test";
import nextConfig from "../../next.config";

test("the Mac app's support link leads to the contact page", async () => {
  const rules = await nextConfig.redirects!();
  for (const source of ["/support", "/en/support"]) {
    assert.equal(rules.find((rule) => rule.source === source)?.destination, "/en/contact");
  }
});
