import test from "node:test";
import assert from "node:assert/strict";
import { currencyForCountry, currencyFromSearch } from "../../lib/billing/currency";
import { formatLike, referenceAmount, yearlyPerMonth, yearlyReferenceFromSearch, percentOff } from "../../lib/billing/reference-prices";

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

test("reference prices: monthly 40, lifetime 360, yearly twelve months at the monthly price or at its reference", () => {
  assert.equal(referenceAmount("pro_monthly", 1700, 1700), 4000);
  assert.equal(referenceAmount("pro_lifetime", 6700, 1700), 36000);
  assert.equal(referenceAmount("pro_yearly", 16320, 1700, "monthly-price"), 20400);
  assert.equal(referenceAmount("pro_yearly", 16320, 1700, "monthly-reference"), 48000);
  // Never a reference at or below the price, and none for a yearly plan without a monthly one.
  assert.equal(referenceAmount("pro_monthly", 4000, 4000), null);
  assert.equal(referenceAmount("pro_lifetime", 35000, 999), null, "never a reference within 5% of the price");
  assert.equal(referenceAmount("pro_lifetime", 36000, 999), null);
});

test("the percentage off comes from the two amounts, rounded down so it never overstates", () => {
  assert.equal(percentOff(6700, 36000), 81);   // 81.38
  assert.equal(percentOff(1700, 4000), 57);    // 57.5
  assert.equal(percentOff(16320, 20400), 20);  // exactly 20
  assert.equal(percentOff(16320, 48000), 66);  // exactly 66
  assert.equal(percentOff(16300, 20400), 20);  // 20.09
  assert.equal(percentOff(16300, 48000), 66);  // 66.04
  assert.equal(percentOff(1999, 2000), null, "under one percent is not a badge");
  assert.equal(percentOff(4000, 4000), null);
  assert.equal(percentOff(1700, null), null);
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
