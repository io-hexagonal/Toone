import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  checkoutPromotionCode,
  checkoutPromotionEnded,
  discountedLifetimePrice,
  checkoutPromotionEnds,
  rememberCheckoutPromotion,
  activeCheckoutPromotion,
  rememberedCheckoutPromotion,
  siteWideCheckoutPromotion,
} from "../../lib/billing/checkout-promo";
import { activeSeasonalTheme, seasonalTheme, seasonalThemeForPromotion } from "../../lib/seasonal/themes";

test("the launch code is recognised however it is typed, and nothing else is", () => {
  assert.equal(checkoutPromotionCode(" producthunt "), "PRODUCTHUNT");
  assert.equal(checkoutPromotionCode("product-hunt"), "PRODUCTHUNT");
  assert.equal(checkoutPromotionCode("APPSUMO-AAAA-BBBB-CCCC-DDDD"), null);
  assert.equal(checkoutPromotionCode(null), null);
});

test("the lifetime price with the launch code matches what Stripe charges, in the price's own format", () => {
  // Stripe: 199.99 with 81.5% off is a 162.99 discount and 37.00 to pay.
  assert.equal(discountedLifetimePrice("PRODUCTHUNT", 19999, "€199.99"), "€37.00");
  assert.equal(discountedLifetimePrice("PRODUCTHUNT", 19999, "$199.99"), "$37.00");
  assert.equal(discountedLifetimePrice("PRODUCTHUNT", 19999, "199,99 €"), "37,00 €");
  assert.equal(discountedLifetimePrice("OTHER", 19999, "€199.99"), null);
  assert.equal(discountedLifetimePrice("PRODUCTHUNT", 0, "€0.00"), null);
});

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

test("the offer is still there in another tab of the same browser, until the code ends", () => {
  const globals = globalThis as unknown as { window?: unknown };
  const local = memoryStorage();
  const during = new Date("2026-11-18T08:00:00Z");
  try {
    globals.window = { localStorage: local, sessionStorage: memoryStorage() };
    rememberCheckoutPromotion("PRODUCTHUNT");
    // Another tab: same localStorage, its own empty sessionStorage.
    globals.window = { localStorage: local, sessionStorage: memoryStorage() };
    assert.equal(rememberedCheckoutPromotion(during), "PRODUCTHUNT");
    assert.equal(rememberedCheckoutPromotion(new Date("2026-11-26T00:00:00Z")), null);
    // A browser that refuses localStorage keeps the offer for the tab.
    const session = memoryStorage();
    const refusing = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    globals.window = { localStorage: refusing, sessionStorage: session };
    rememberCheckoutPromotion("PRODUCTHUNT");
    assert.equal(rememberedCheckoutPromotion(during), "PRODUCTHUNT");
    globals.window = { localStorage: memoryStorage(), sessionStorage: memoryStorage() };
    assert.equal(rememberedCheckoutPromotion(during), null);
  } finally {
    delete globals.window;
  }
});

test("the launch code ends with the last minute of 25 November UTC", () => {
  assert.equal(checkoutPromotionEnded("PRODUCTHUNT", new Date("2026-11-25T23:59:00Z")), false);
  assert.equal(checkoutPromotionEnded("PRODUCTHUNT", new Date("2026-11-25T23:59:01Z")), true);
  assert.equal(checkoutPromotionEnded("OTHER", new Date("2030-01-01T00:00:00Z")), false);
});

test("the Xmas dress carries no checkout code since the prices of 18 December 2026: no visitor gets one without a link or typing", () => {
  const globals = globalThis as unknown as { window?: unknown };
  const during = new Date("2026-12-18T08:00:00Z");
  const empty = () => ({ getItem: () => null, setItem: () => undefined });
  try {
    globals.window = { localStorage: empty(), sessionStorage: empty() };
    assert.equal(activeSeasonalTheme()?.id, "xmas");
    assert.equal(activeSeasonalTheme()?.promotion, undefined);
    assert.equal(activeSeasonalTheme()?.ends, "2026-12-31T23:59:59Z");
    assert.equal(rememberedCheckoutPromotion(during), null);
    assert.equal(siteWideCheckoutPromotion(during), null);
    assert.equal(activeCheckoutPromotion(during), null);
    // The strip names no amount and no percentage: the pricing page shows each visitor's currency.
    assert.doesNotMatch(JSON.stringify(activeSeasonalTheme()?.strip), /\d/);
  } finally {
    delete globals.window;
  }
});

test("a remembered Xmas code is not shown or sent once the prices changed", () => {
  const globals = globalThis as unknown as { window?: unknown };
  try {
    globals.window = { localStorage: memoryStorage(), sessionStorage: memoryStorage() };
    rememberCheckoutPromotion("XMAS");
    assert.equal(activeCheckoutPromotion(new Date("2026-12-16T08:00:00Z")), "XMAS");
    assert.equal(activeCheckoutPromotion(new Date("2026-12-18T07:00:00Z")), null);
  } finally {
    delete globals.window;
  }
});

test("a visitor's own remembered code wins while it runs; an ended one gives way to the theme's", () => {
  const globals = globalThis as unknown as { window?: unknown };
  try {
    globals.window = { localStorage: memoryStorage(), sessionStorage: memoryStorage() };
    rememberCheckoutPromotion("PRODUCTHUNT");
    assert.equal(activeCheckoutPromotion(new Date("2026-11-24T08:00:00Z")), "PRODUCTHUNT");
    assert.equal(activeCheckoutPromotion(new Date("2026-12-18T08:00:00Z")), null);
  } finally {
    delete globals.window;
  }
});

test("the Xmas code took 80% off the earlier lifetime price and is still recognised when typed", () => {
  // Stripe: 199.99 with 80% off is a 159.99 discount and 40.00 to pay.
  assert.equal(discountedLifetimePrice("XMAS", 19999, "€199.99"), "€40.00");
  assert.equal(discountedLifetimePrice("XMAS", 19999, "199,99 €"), "40,00 €");
  assert.equal(checkoutPromotionCode(" x-mas "), "XMAS");
  assert.equal(checkoutPromotionEnds("XMAS")?.toISOString(), "2026-12-17T00:00:00.000Z");
});

test("every theme with a checkout code has a known code, a discount, an end and its pricing texts in every language", () => {
  for (const id of ["black-friday"] as const) {
    const theme = seasonalTheme(id);
    assert.ok(theme?.promotion && theme.pricing, id);
    assert.equal(checkoutPromotionCode(theme.promotion), theme.promotion);
    assert.ok(discountedLifetimePrice(theme.promotion, 19999, "€199.99"), id);
    assert.ok(checkoutPromotionEnds(theme.promotion), id);
    assert.equal(seasonalThemeForPromotion(theme.promotion)?.id, id);
    const keys: string[] = Object.values(theme.pricing);
    for (const locale of ["en", "de", "es", "fr", "it", "nl", "pt", "ru"]) {
      const messages = JSON.parse(readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), "utf8")) as {
        billing: { pricing: Record<string, unknown> };
      };
      const pricing = messages.billing.pricing;
      for (const key of keys) assert.equal(typeof pricing[key], "string", `${locale} ${key}`);
    }
  }
  assert.equal(seasonalTheme("valentines"), null);
  assert.equal(seasonalThemeForPromotion("PRODUCTHUNT"), null);
});

test("the Black Friday code takes 80% off the lifetime price and is typed like any other code", () => {
  // Stripe: 199.99 with 80% off is a 159.99 discount and 40.00 to pay.
  assert.equal(discountedLifetimePrice("BLACKFRIDAY", 19999, "€199.99"), "€40.00");
  assert.equal(checkoutPromotionCode(" black-friday "), "BLACKFRIDAY");
  assert.equal(checkoutPromotionEnds("BLACKFRIDAY")?.toISOString(), "2026-12-01T23:59:59.000Z");
});

test("the lifetime card can say when the launch code ends", () => {
  assert.equal(checkoutPromotionEnds("PRODUCTHUNT")?.toISOString(), "2026-11-25T23:59:00.000Z");
  assert.equal(checkoutPromotionEnds("UNKNOWN"), null);
});
