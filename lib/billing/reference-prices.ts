/**
 * The struck-through reference prices the pricing page shows beside each
 * plan, and the yearly plan's saving. Display only: the price charged is the
 * one the server sends (`GET /billing/prices`), and Stripe computes the total.
 *
 * Amounts are in the currency's minor unit and are the same number in euros,
 * dollars and pounds, like the prices themselves.
 */

import type { ProPlanId } from "@/lib/billing/api";

/** What the yearly plan is compared with: twelve months at the monthly price, or at the monthly reference price. */
export type YearlyReference = "monthly-price" | "monthly-reference";

/** The variant the site shows. `?yearlyRef=204|480` on the pricing page previews the other one. */
export const YEARLY_REFERENCE: YearlyReference = "monthly-price";

/** The monthly plan's reference price. */
const MONTHLY_REFERENCE = 4000;

/** The lifetime plan's reference price (its price until 17 December 2026, rounded as the page always showed it). */
const LIFETIME_REFERENCE = 20000;

/**
 * What the yearly plan saves against twelve monthly payments, in whole
 * percent, computed from the prices the server sent (20 for 163.20 against
 * 12 x 17); null when it saves nothing or the monthly price is unknown.
 */
export function yearlySavingPercent(yearlyAmount: number, monthlyAmount: number | null): number | null {
  if (!monthlyAmount || monthlyAmount <= 0 || yearlyAmount <= 0) return null;
  const percent = Math.round((1 - yearlyAmount / (monthlyAmount * 12)) * 100);
  return percent > 0 ? percent : null;
}

/** A reference price is only shown when it is at least this much above the price (never "200" beside "199.99"). */
const MINIMUM_REFERENCE_GAP = 1.05;

/** `?yearlyRef=` values: 204 is twelve months at the monthly price, 480 at the monthly reference price. */
export function yearlyReferenceFromSearch(search: string): YearlyReference | null {
  const value = new URLSearchParams(search).get("yearlyRef");
  if (value === "204") return "monthly-price";
  if (value === "480") return "monthly-reference";
  return null;
}

/**
 * The reference amount for a plan; null when there is none to show (an
 * unknown monthly price, or a reference that is not above the price).
 * `monthlyAmount` is the monthly plan's price in the same currency.
 */
export function referenceAmount(
  plan: ProPlanId,
  amount: number,
  monthlyAmount: number | null,
  yearly: YearlyReference = YEARLY_REFERENCE,
): number | null {
  let reference: number | null;
  if (plan === "pro_monthly") reference = MONTHLY_REFERENCE;
  else if (plan === "pro_lifetime") reference = LIFETIME_REFERENCE;
  else if (yearly === "monthly-reference") reference = MONTHLY_REFERENCE * 12;
  else reference = monthlyAmount ? monthlyAmount * 12 : null;
  return reference !== null && reference >= amount * MINIMUM_REFERENCE_GAP ? reference : null;
}

const PRICE_NUMBER = /\d[\d.,\u00a0\u202f ]*\d|\d/;

/**
 * `amount` written like `displayPrice` (same symbol, position and decimal
 * separator), without empty cents: 4000 beside "€17.00" reads "€40", 1360
 * reads "€13.60".
 */
export function formatLike(displayPrice: string, amount: number): string {
  const number = displayPrice.match(PRICE_NUMBER);
  if (!number || !Number.isFinite(amount) || amount <= 0) return displayPrice;
  const decimalComma = /,\d{2}$/.test(number[0]);
  const whole = amount % 100 === 0;
  const text = whole ? String(amount / 100) : (amount / 100).toFixed(2);
  return displayPrice.replace(number[0], decimalComma ? text.replace(".", ",") : text);
}

/** The yearly price per month, in minor units, rounded to the nearest one. */
export function yearlyPerMonth(amount: number): number {
  return Math.round(amount / 12);
}
