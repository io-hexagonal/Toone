/**
 * The currency the pricing page shows a visitor: US dollars, pounds or euros.
 *
 * It follows what Stripe Checkout charges. Each plan is one Stripe Price in
 * euros with a dollar and a pound option; Checkout uses the option whose
 * currency is the buyer's local one and the euro price for everyone else
 * (converted to the local currency where Stripe offers that). So the page
 * shows dollars only where the dollar is the local currency, pounds likewise,
 * and euros everywhere else, and never a price the checkout will not charge.
 */

export const DISPLAY_CURRENCIES = ["eur", "usd", "gbp"] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

/** The currency of the server-rendered page, and of every country not listed below. */
export const DEFAULT_CURRENCY: DisplayCurrency = "eur";

/** Countries and territories whose local currency is the US dollar (ISO 3166-1 alpha-2). */
const USD_COUNTRIES: ReadonlySet<string> = new Set([
  "US", "PR", "GU", "VI", "AS", "MP", "UM", "EC", "SV", "PA", "TL", "FM", "MH", "PW", "BQ", "TC", "VG", "IO",
]);

/** The United Kingdom and the Crown Dependencies, which use the pound sterling. */
const GBP_COUNTRIES: ReadonlySet<string> = new Set(["GB", "IM", "JE", "GG"]);

export function isDisplayCurrency(value: unknown): value is DisplayCurrency {
  return typeof value === "string" && (DISPLAY_CURRENCIES as readonly string[]).includes(value);
}

/** The display currency for a visitor's country; euros when the country is unknown. */
export function currencyForCountry(country: string | null | undefined): DisplayCurrency {
  const code = (country ?? "").trim().toUpperCase();
  if (USD_COUNTRIES.has(code)) return "usd";
  if (GBP_COUNTRIES.has(code)) return "gbp";
  return DEFAULT_CURRENCY;
}

/** `?currency=usd|eur|gbp` on the address: a preview of another currency's page; null when absent or unknown. */
export function currencyFromSearch(search: string): DisplayCurrency | null {
  const value = new URLSearchParams(search).get("currency")?.toLowerCase();
  return isDisplayCurrency(value) ? value : null;
}

const STORAGE_KEY = "toone.displayCurrency";

/** The currency found for this browser on an earlier page view, so the page does not change under a returning visitor. */
export function rememberedCurrency(): DisplayCurrency | null {
  try {
    const value = window.sessionStorage.getItem(STORAGE_KEY);
    return isDisplayCurrency(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberCurrency(currency: DisplayCurrency): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, currency);
  } catch {
    // No storage: the country is asked again on the next page.
  }
}

/**
 * The visitor's display currency, from the country the hosting platform sees
 * (`GET /api/geo`). Euros when the country is unknown or the request fails:
 * the euro price is the one checkout charges by default.
 */
export async function visitorCurrency(signal?: AbortSignal): Promise<DisplayCurrency> {
  const remembered = rememberedCurrency();
  if (remembered) return remembered;
  try {
    const response = await fetch("/api/geo", { signal, cache: "no-store" });
    if (!response.ok) return DEFAULT_CURRENCY;
    const body = (await response.json()) as { country?: unknown };
    const currency = currencyForCountry(typeof body.country === "string" ? body.country : null);
    rememberCurrency(currency);
    return currency;
  } catch {
    return DEFAULT_CURRENCY;
  }
}
