import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { locales } from "../../i18n/routing";
import { GET as siteSitemap } from "../../app/sitemap.xml/route";
import { pricingMetadata } from "../../app/[locale]/pricing/pricing-metadata";
import PricingPlans from "../../components/billing/PricingPlans";
import {
  checkoutAvailable,
  checkoutErrorKey,
  hasTemporaryPro,
  isPaymentPending,
  isUnpaidWebSubscription,
  PAYMENT_PENDING_RECHECKS,
  PAYMENT_PENDING_RECHECK_MS,
  orderedPrices,
  ownedMessageKey,
  ownedReason,
  planAvailability,
  readPricingParams,
  taxNoteKey,
  tidyPricingSearch,
} from "../../components/billing/PricingPlans.helpers";
import { normalizeEntitlement, normalizePrices, type Price } from "../../lib/billing/api";
import messages from "../../messages/en.json" with { type: "json" };

const read = (path: string) => fs.readFileSync(path, "utf8");

const PRICES: Price[] = normalizePrices([
  { plan: "pro_lifetime", interval: "lifetime", amount: 6700, currency: "eur", display_price: "€67.00", tax_inclusive: true },
  { plan: "pro_monthly", interval: "month", amount: 1700, currency: "eur", display_price: "€17.00", tax_inclusive: true },
  { plan: "pro_yearly", interval: "year", amount: 16320, currency: "eur", display_price: "€163.20", tax_inclusive: true },
]);

function render(props: Partial<Parameters<typeof PricingPlans>[0]> = {}) {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "en",
    messages,
    timeZone: "UTC",
    children: createElement(PricingPlans, { prices: PRICES, checkoutEnabled: true, freeCreations: 2, refundDays: 14, ...props }),
  }));
}

/* ---- indexing */

test("pricing: indexable and in the sitemap in English only, self-canonical everywhere", async () => {
  for (const locale of locales) {
    const meta = pricingMetadata(locale, "Title", "Description");
    assert.deepEqual(meta.robots, { index: locale === "en", follow: true }, locale);
    assert.equal(meta.alternates?.canonical, `https://trytoone.com/${locale}/pricing`, locale);
    assert.equal((meta.alternates as Record<string, unknown>).languages, undefined, `${locale} declares hreflang`);
    assert.equal((meta.openGraph as { url?: string }).url, `https://trytoone.com/${locale}/pricing`);
  }
  const xml = await (await siteSitemap()).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(urls.filter((url) => url.endsWith("/pricing")), ["https://trytoone.com/en/pricing"]);
});

test("the page goes through pricingMetadata and never reads the query on the server", () => {
  const page = read("app/[locale]/pricing/page.tsx");
  assert.match(page, /pricingMetadata\(locale,/);
  assert.doesNotMatch(page, /searchParams/);
  assert.match(page, /getBillingFeaturesOrOff\(/);
  assert.match(page, /export const revalidate = \d+;/);
});

test("header and footer link to pricing only once checkout is available", () => {
  assert.match(read("components/Footer.tsx"), /<PricingLink href="\/pricing">\{billing\("nav"\)\}<\/PricingLink>/);
  assert.match(read("components/SiteHeader.tsx"), /<PricingLink href="\/pricing" data-optional>\{billing\("nav"\)\}<\/PricingLink>/);
  const link = read("components/billing/PricingLink.tsx");
  assert.match(link, /stripe_pro_checkout/);
  assert.match(link, /if \(!visible\) return null;/);
});

test("account-like pages send no Referer, by header", () => {
  const config = read("next.config.ts");
  assert.match(config, /:page\(success\|cancel\|account\|connections\|redeem\|cancel-contract\|unsubscribe\|admin\)/);
  assert.match(config, /key: "Referrer-Policy", value: "no-referrer"/);
});

/* ---- server HTML */

test("with checkout on, the plans render in order with the disclosures", () => {
  const html = render();
  const order = ["Monthly", "Yearly", "Lifetime"].map((name) => html.indexOf(`<h2>${name}</h2>`));
  assert.ok(order.every((at) => at >= 0) && order[0] < order[1] && order[1] < order[2], "monthly, yearly, lifetime");
  // Each plan: its struck-through reference price, then the price charged.
  const card = (before: string, off: string, amount: string) => new RegExp(
    `<s class="pricing-before">${before}</s> <span class="pricing-amount">${amount}</span> <span class="pricing-off">−${off}%</span>`);
  assert.match(html, card("€40", "57", "€17"));
  assert.match(html, card("€204", "20", "€163\\.20"));
  // Lifetime is sold on AppSumo, in US dollars for every visitor, and its button goes there.
  assert.match(html, card("\\$360", "81", "\\$67"));
  assert.match(html, /<a class="pricing-button" href="https:\/\/appsumo\.com\/pl\/dqCSEZkGYF\/" target="_blank" rel="noopener"[^>]*>Get Lifetime on AppSumo<\/a>/);
  assert.match(html, /Pay once on AppSumo, in US dollars, and redeem your code here\./);
  assert.match(html, /About €13\.60 a month/);
  assert.match(html, /Prices include VAT where applicable\. Checkout may show the price in your local currency, with any tax that applies there; it shows the exact amount before you pay\./);
  assert.match(html, /renew automatically until you cancel/);
  assert.match(html, /Withdraw from a subscription within 14 days and the unused part of the period is refunded\. Lifetime starts at once and isn&#x27;t refunded on withdrawal\. At full price you can ask for a goodwill refund within 14 days; Lifetime bought with a discount code, including the Product Hunt price, is final\./);
  assert.match(html, /14‑day withdrawal on subscriptions, unused part refunded\./);
  assert.doesNotMatch(html, /refunded in full|first purchase/, "no automatic full refund is promised");
  assert.match(html, /href="\/en\/terms#toone-pro"/);
  // The session is only known in the browser: no buy button in the server HTML.
  assert.doesNotMatch(html, /Get (Monthly|Yearly|Lifetime)</);
  // ...and no placeholder text either: the pending buttons are labelled for
  // screen readers only, so crawlers read no "Checking your account…" (A10).
  assert.doesNotMatch(html, />Checking your account…</);
  assert.match(html, /aria-label="Checking your account…"/);
  assert.match(html, /<button[^>]*class="pricing-button pricing-button--pending"[^>]*aria-busy="true"[^>]*><\/button>/, "pending buttons are empty");
  assert.doesNotMatch(html, /coming soon/i);
});

test("the pricing heading reads 'Automate', not 'Automatise'", () => {
  assert.match(messages.billing.pricing.title, /^Save your tokens\. Automate /);
});

test("with checkout off, there is no purchase control, only 'coming soon'", () => {
  const html = render({ checkoutEnabled: false, prices: [] });
  assert.match(html, /Toone Pro on the web is coming soon/);
  assert.match(html, /every account can create 2 routines for free/);
  assert.doesNotMatch(html, /<button/);
  assert.doesNotMatch(html, /Sign in to buy|Checking your account/);
});

test("an empty price list (payments off answer 200 []) reads as 'coming soon', whatever the flag says", () => {
  const prices = normalizePrices([
    { plan: "pro_monthly", interval: "month", amount: 999, currency: "eur", display_price: "€9.99", tax_inclusive: true },
  ]);
  assert.equal(checkoutAvailable(true, prices), true);
  assert.equal(checkoutAvailable(true, []), false);
  assert.equal(checkoutAvailable(false, prices), false);
  // Release gate: a production build with the Legal notice unpublished offers no checkout.
  assert.equal(checkoutAvailable(true, prices, false), false);
  assert.match(fs.readFileSync("app/[locale]/pricing/page.tsx", "utf8"), /checkoutAvailable\(features\.stripe_pro_checkout, prices\)/);
});

/* ---- plan availability and errors */

const entitlement = (raw: Record<string, unknown>) => normalizeEntitlement(raw);

test("which plans the account may buy", () => {
  const free = entitlement({ plan: "free" });
  const appStore = entitlement({ plan: "pro", source: "subscription", billing_provider: "app_store" });
  const web = entitlement({ plan: "pro", source: "subscription", billing_provider: "stripe" });
  const lifetime = entitlement({ plan: "pro", source: "lifetime", billing_provider: "stripe" });
  const code = entitlement({ plan: "pro", source: "grant", billing_provider: "toone", expires_at: "2026-12-31T00:00:00Z" });
  const permanent = entitlement({ plan: "pro", source: "grant", billing_provider: "toone", expires_at: null });
  const guest = entitlement({ plan: "pro", source: "guest", billing_provider: "toone" });
  const future = entitlement({ plan: "pro", source: "partner", billing_provider: "paddle" });
  for (const plan of ["pro_monthly", "pro_yearly", "pro_lifetime"] as const) {
    assert.equal(planAvailability(plan, null), "open");
    assert.equal(planAvailability(plan, free), "open");
    assert.equal(planAvailability(plan, code), "open");
    assert.equal(planAvailability(plan, guest), "open");
    assert.equal(planAvailability(plan, appStore), "app_store");
    assert.equal(planAvailability(plan, lifetime), "lifetime");
    assert.equal(planAvailability(plan, future), "other");
    assert.equal(planAvailability(plan, permanent), "permanent_grant", "a code or grant without an end owns Pro for good");
  }
  assert.equal(planAvailability("pro_monthly", web), "web_subscription");
  assert.equal(planAvailability("pro_yearly", web), "web_subscription");
  assert.equal(planAvailability("pro_lifetime", web), "open", "a web subscription can move to Lifetime");
  assert.equal(hasTemporaryPro(code), true);
  assert.equal(hasTemporaryPro(web), false);
  assert.equal(hasTemporaryPro(guest), true);
  assert.equal(hasTemporaryPro(permanent), false, "Pro that never ends is not called temporary");
  assert.equal(ownedMessageKey("permanent_grant"), "ownedPermanent");
  assert.equal(checkoutErrorKey({ kind: "already_pro", source: "grant", provider: "toone" }), "ownedPermanent");
});

test("checkout failures map to copy, and already_pro names where Pro comes from", () => {
  assert.equal(checkoutErrorKey({ kind: "unauthenticated" }), "errSession");
  assert.equal(checkoutErrorKey({ kind: "payments_unavailable" }), "errUnavailable");
  assert.equal(checkoutErrorKey({ kind: "rate_limited" }), "errRate");
  assert.equal(checkoutErrorKey({ kind: "conflict" }), "errConflict");
  assert.equal(checkoutErrorKey({ kind: "unknown", status: 0, code: "untrusted_redirect", message: "" }), "errGeneric");
  assert.equal(checkoutErrorKey({ kind: "already_pro", source: "subscription", provider: "app_store" }), "ownedAppStore");
  assert.equal(checkoutErrorKey({ kind: "already_pro", source: "subscription", provider: "stripe" }), "ownedWeb");
  assert.equal(checkoutErrorKey({ kind: "already_pro", source: "lifetime", provider: "stripe" }), "ownedLifetime");
  assert.equal(checkoutErrorKey({ kind: "already_pro", source: "lifetime", provider: "app_store" }), "ownedLifetime");
  assert.equal(checkoutErrorKey({ kind: "already_pro", source: null, provider: null }), "ownedOther");
  assert.equal(ownedReason("unknown", "unknown"), "other");
  const copy = messages.billing.pricing as Record<string, string>;
  for (const key of ["errSession", "errUnavailable", "errRate", "errGeneric", "ownedAppStore", "ownedWeb", "ownedLifetime", "ownedPermanent", "ownedOther"]) {
    assert.ok(copy[key], key);
  }
  assert.match(copy.ownedAppStore, /App Store/);
  assert.match(copy.ownedWeb, /trytoone\.com/);
});

test("a 409 conflict says a checkout is being prepared or a payment is being confirmed", () => {
  const copy = messages.billing.pricing as Record<string, string>;
  assert.equal(checkoutErrorKey({ kind: "conflict" }), "errConflict");
  assert.match(copy.errConflict, /still being prepared/);
  assert.match(copy.errConflict, /payment you just made that is still being confirmed/);
  assert.match(copy.errConflict, /check your account page before paying again/);
});

test("a 409 conflict with reason payment_pending says the payment is being confirmed and reads the plan again", () => {
  const copy = messages.billing.pricing as Record<string, string>;
  const pending = { kind: "conflict", reason: "payment_pending" } as const;
  assert.equal(checkoutErrorKey(pending), "errPaymentPending");
  assert.equal(isPaymentPending(pending), true);
  assert.equal(isPaymentPending({ kind: "conflict" }), false);
  assert.equal(checkoutErrorKey({ kind: "conflict" }), "errConflict", "no reason: the existing copy");
  assert.match(copy.errPaymentPending, /Your payment is being confirmed, and Toone Pro starts in a moment/);
  assert.match(copy.errPaymentPending, /don't pay again/);
  assert.doesNotMatch(copy.errPaymentPending, /still being prepared/);

  const source = read("components/billing/PricingPlans.tsx");
  assert.match(source, /setPaymentPending\(isPaymentPending\(failure\)\)/);
  assert.match(source, /if \(value\.plan === "pro"\) \{\s*setPaymentPending\(false\);\s*setErrorKey\(null\);/);
  assert.ok(PAYMENT_PENDING_RECHECKS > 0 && PAYMENT_PENDING_RECHECK_MS >= 1000);
});

test("already_pro with reason renewal_unpaid is an unpaid web subscription whatever the plan reads", () => {
  const pro = normalizeEntitlement({ plan: "pro", source: "lifetime", billing_provider: "app_store", manage: null });
  const unpaid = { kind: "already_pro", source: "subscription", provider: "stripe", reason: "renewal_unpaid" } as const;
  for (const plan of [null, pro]) {
    assert.equal(isUnpaidWebSubscription(unpaid, plan), true);
    assert.equal(checkoutErrorKey(unpaid, plan), "errPaymentDue");
  }
  const sparse = { kind: "already_pro", source: null, provider: null, reason: "renewal_unpaid" } as const;
  assert.equal(checkoutErrorKey(sparse, null), "errPaymentDue", "the reason alone decides");
  // No re-read of the plan when the server says why.
  assert.match(read("components/billing/PricingPlans.tsx"), /failure\.kind === "already_pro" && !failure\.reason && token/);
});

test("already_pro from an unpaid web subscription points to the billing page, not 'you already have Pro'", () => {
  const free = normalizeEntitlement({ plan: "free", source: null, billing_provider: null, manage: null, free_routine_creations: { used: 2, limit: 2 } });
  const pro = normalizeEntitlement({ plan: "pro", source: "subscription", billing_provider: "stripe", manage: "stripe_portal", status: "grace" });
  const refusal = { kind: "already_pro", source: "subscription", provider: "stripe" } as const;
  // The account reads free, yet a Stripe subscription still blocks: its payment failed.
  assert.equal(isUnpaidWebSubscription(refusal, free), true);
  assert.equal(checkoutErrorKey(refusal, free), "errPaymentDue");
  // Pro (grace included) or an unknown plan: the subscription is simply there.
  assert.equal(isUnpaidWebSubscription(refusal, pro), false);
  assert.equal(checkoutErrorKey(refusal, pro), "ownedWeb");
  assert.equal(isUnpaidWebSubscription(refusal, null), false);
  assert.equal(checkoutErrorKey(refusal, null), "ownedWeb");
  // Other refusals never read as unpaid.
  assert.equal(isUnpaidWebSubscription({ kind: "already_pro", source: "subscription", provider: "app_store" }, free), false);
  assert.equal(isUnpaidWebSubscription({ kind: "already_pro", source: "lifetime", provider: "stripe" }, free), false);
  assert.equal(isUnpaidWebSubscription({ kind: "conflict" }, free), false);

  const copy = messages.billing.pricing as Record<string, string>;
  assert.match(copy.errPaymentDue, /didn't go through, so Toone Pro is off until it is paid/);
  assert.match(copy.errPaymentDue, /update your payment method on the billing page/);
  assert.doesNotMatch(copy.errPaymentDue, /already has/);
  assert.ok(copy.fixPayment && copy.fixPaymentBusy && copy.errPortal);

  // The page offers the billing page (Stripe Portal) right under that error.
  const source = read("components/billing/PricingPlans.tsx");
  assert.match(source, /setFixPayment\(isUnpaidWebSubscription\(failure, plan\)\)/);
  assert.match(source, /checkoutErrorKey\(failure, plan\)/);
  assert.match(source, /startPortal\(token, \{ locale, return: fromApp \? "app" : "web" \}\)/);
  assert.match(source, /errorKey && fixPayment && session &&/);
  assert.match(source, /t\("errPortal"\)/);
});

/* ---- query parameters and prices */

test("plan, from=app and checkout=cancelled are read; the one-shot ones are tidied away", () => {
  assert.deepEqual(readPricingParams("?plan=yearly&from=app"), { plan: "pro_yearly", fromApp: true, cancelled: false });
  assert.deepEqual(readPricingParams("?checkout=cancelled"), { plan: null, fromApp: false, cancelled: true });
  assert.deepEqual(readPricingParams("?plan=team&from=web"), { plan: null, fromApp: false, cancelled: false });
  assert.equal(tidyPricingSearch("?plan=yearly&from=app"), "?plan=yearly");
  assert.equal(tidyPricingSearch("?checkout=cancelled"), "");
  assert.equal(tidyPricingSearch("?plan=yearly"), null);
  assert.equal(tidyPricingSearch(""), null);
});

test("prices: known plans in display order, unknown plans skipped, tax line from the server flag", () => {
  const withUnknown = normalizePrices([
    ...PRICES,
    { plan: "pro_team", interval: "month", amount: 2900, currency: "eur", display_price: "€29", tax_inclusive: true },
  ]);
  assert.deepEqual(orderedPrices(withUnknown).map((price) => price.plan), ["pro_monthly", "pro_yearly", "pro_lifetime"]);
  assert.equal(taxNoteKey(PRICES), "vatIncluded");
  assert.equal(taxNoteKey(PRICES.map((price) => ({ ...price, tax_inclusive: false }))), "taxExcluded");
  assert.equal(taxNoteKey([]), "taxExcluded");
});

test("the blank pending button is as tall as a one-line buy button (padding + 1lh)", () => {
  const styles = read("components/billing/pricing-styles.ts");
  assert.match(styles, /\.pricing-button \{[^}]*padding: 14px 18px;/);
  assert.match(styles, /\.pricing-button--pending \{[^}]*box-sizing: border-box;[^}]*min-height: calc\(28px \+ 1lh\);/);
});
