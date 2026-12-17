import test from "node:test";
import assert from "node:assert/strict";
import { currencyForCountry, currencyFromSearch } from "../../lib/billing/currency";
import { formatLike, referenceAmount, yearlyPerMonth, yearlyReferenceFromSearch, yearlySavingPercent } from "../../lib/billing/reference-prices";

test("the display currency follows the visitor's local currency: dollars, pounds, euros for everyone else", () => {
  assert.equal(currencyForCountry("US"), "usd");
  assert.equal(currencyForCountry("pr"), "usd");
  assert.equal(currencyForCountry("GB"), "gbp");
  assert.equal(currencyForCountry("JE"), "gbp");
  for (const country of ["PT", "DE", "FR", "CA", "AU", "BR", "IN", "CH", "", null, undefined, "UK"]) {
    assert.equal(currencyForCountry(country), "eur", String(country));
  }
});

test("?currency= previews a known currency only", () => {
  assert.equal(currencyFromSearch("?currency=USD"), "usd");
  assert.equal(currencyFromSearch("?plan=yearly&currency=gbp"), "gbp");
  assert.equal(currencyFromSearch("?currency=cad"), null);
  assert.equal(currencyFromSearch(""), null);
});

test("reference prices: monthly 40, lifetime 200, yearly twelve months at the monthly price or at its reference", () => {
  assert.equal(referenceAmount("pro_monthly", 1700, 1700), 4000);
  assert.equal(referenceAmount("pro_lifetime", 6700, 1700), 20000);
  assert.equal(referenceAmount("pro_yearly", 16320, 1700, "monthly-price"), 20400);
  assert.equal(referenceAmount("pro_yearly", 16320, 1700, "monthly-reference"), 48000);
  // Never a reference at or below the price, and none for a yearly plan without a monthly one.
  assert.equal(referenceAmount("pro_monthly", 4000, 4000), null);
  assert.equal(referenceAmount("pro_lifetime", 19999, 999), null, "never 200 beside 199.99");
  assert.equal(referenceAmount("pro_lifetime", 20000, 999), null);
  // The saving is computed from the prices sent, so it is right whatever the server lists.
  assert.equal(yearlySavingPercent(16320, 1700), 20);
  assert.equal(yearlySavingPercent(16300, 1700), 20);
  assert.equal(yearlySavingPercent(7999, 999), 33);
  assert.equal(yearlySavingPercent(20400, 1700), null);
  assert.equal(yearlySavingPercent(16320, null), null);
  assert.equal(referenceAmount("pro_yearly", 16320, null, "monthly-price"), null);
  assert.equal(yearlyReferenceFromSearch("?yearlyRef=480"), "monthly-reference");
  assert.equal(yearlyReferenceFromSearch("?yearlyRef=204"), "monthly-price");
  assert.equal(yearlyReferenceFromSearch("?yearlyRef=1"), null);
});

test("amounts are written like the server's price, without empty cents", () => {
  assert.equal(formatLike("€17.00", 4000), "€40");
  assert.equal(formatLike("$163.20", 20400), "$204");
  assert.equal(formatLike("£163.20", yearlyPerMonth(16320)), "£13.60");
  assert.equal(formatLike("163,20 €", 1360), "13,60 €");
  assert.equal(yearlyPerMonth(16300), 1358);
});
