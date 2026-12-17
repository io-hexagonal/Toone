/**
 * Seasonal themes of the landing page: Black Friday, Xmas, and whatever comes
 * next (Valentine's, a launch week...). A theme is data only:
 *
 *   - the strip above the header (its texts and where it links),
 *   - the colours that replace the page's ink on the landing's dark fills
 *     (strip, headline chip, buttons, footer),
 *   - an optional effect over the page (snow),
 *   - the checkout code every visitor gets while it runs, and the pricing
 *     page's texts for it (keys in messages/*.json, billing.pricing).
 *
 * To add a theme: add its id to SeasonalThemeId, one entry below, its
 * checkout code in lib/billing/checkout-promo.ts (if it has one) and the
 * three pricing texts in every messages file. To switch: change
 * ACTIVE_SEASONAL_THEME. Nothing else knows a theme by name.
 *
 * A theme ends with its checkout code (checkoutPromotionEnds) or, without a
 * code, at `ends`. The landing is built ahead of time, so the strip checks the
 * clock in the browser and retires the theme without a rebuild.
 */
export type SeasonalThemeId = "black-friday" | "xmas" | "valentines" | "easter" | "summer" | "halloween" | "new-year";

export type SeasonalEffect = "snow";

export type SeasonalPalette = {
  /** Replaces the ink (#1d1c19) on small dark fills: strip, headline chip, rules and dots. */
  ink: string;
  /** Replaces the ink on large dark surfaces: the footer and the page ground behind it. */
  surface: string;
  /** Text and icons on `ink`. */
  onInk: string;
  /** The primary button's fill, and its edge gradient (three stops, dark to light). */
  button: string;
  buttonEdge: readonly [string, string, string];
  /** The browser toolbar's colour while the strip is at the top of the page. */
  themeColor: string;
};

export type SeasonalTheme = {
  id: SeasonalThemeId;
  /** Accessible name of the strip, read before "see pricing". */
  label: string;
  /** The strip's texts, in order; `hot` ones sit in a pill. Not translated, like the strip before it. */
  strip: readonly { text: string; hot?: boolean }[];
  /** Where the strip links. */
  href: string;
  palette: SeasonalPalette;
  effect?: SeasonalEffect;
  /** The checkout code applied for every visitor while the theme runs (lib/billing/checkout-promo.ts). */
  promotion?: string;
  /** End of a theme that has no checkout code (ISO 8601). */
  ends?: string;
  /** Keys under billing.pricing for the pricing page's notice and badge; the note takes {code} and {until}. */
  pricing?: { title: string; note: string; badge: string };
};

const INK = "#1d1c19";

const THEMES: Partial<Record<SeasonalThemeId, SeasonalTheme>> = {
  "black-friday": {
    id: "black-friday",
    label: "Black Friday Week: 80% off Toone Lifetime",
    strip: [
      { text: "Black Friday Week" },
      { text: "80% off Toone Lifetime", hot: true },
      { text: "Pay once, keep Toone for good" },
      { text: "Hand off the work that comes back every week" },
      { text: "Claim 80% off →", hot: true },
    ],
    href: "/pricing",
    palette: {
      ink: INK,
      surface: INK,
      onInk: "#ffffff",
      button: "#0b0c10",
      buttonEdge: ["#3b3a37", "#7d7b76", "#8c8a85"],
      themeColor: INK,
    },
    promotion: "BLACKFRIDAY",
    pricing: { title: "promoTitleBlackFriday", note: "promoNoteBlackFriday", badge: "promoBadgeBlackFriday" },
  },
  xmas: {
    id: "xmas",
    // The strip names no amount: the pricing page shows each visitor's currency.
    label: "Xmas Sale: Toone Lifetime at its launch price",
    strip: [
      { text: "Xmas Sale" },
      { text: "Toone Lifetime at its launch price", hot: true },
      { text: "Pay once, keep Toone for good" },
      { text: "Hand off the work that comes back every week" },
      { text: "See the prices →", hot: true },
    ],
    href: "/pricing",
    palette: {
      ink: "#c1121f",
      surface: "#8f0f1a",
      onInk: "#ffffff",
      button: "#b3101c",
      buttonEdge: ["#8f0f1a", "#e5484d", "#f2777b"],
      themeColor: "#c1121f",
    },
    effect: "snow",
    // No checkout code since the prices of 18 December 2026: the XMAS code
    // took 80% off the earlier lifetime price and ended with it
    // (lib/billing/checkout-promo.ts). The dress stays until the year ends.
    ends: "2026-12-31T23:59:59Z",
  },
};

/** The theme the landing wears now; null for the plain page. */
export const ACTIVE_SEASONAL_THEME: SeasonalThemeId | null = "xmas";

export function seasonalTheme(id: SeasonalThemeId | null): SeasonalTheme | null {
  return (id && THEMES[id]) || null;
}

export function activeSeasonalTheme(): SeasonalTheme | null {
  return seasonalTheme(ACTIVE_SEASONAL_THEME);
}

/** The theme a checkout code belongs to, running or not; null for a code that is no theme's. */
export function seasonalThemeForPromotion(code: string | null): SeasonalTheme | null {
  if (!code) return null;
  return Object.values(THEMES).find((theme) => theme?.promotion === code) ?? null;
}
