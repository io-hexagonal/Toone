/**
 * Toone Pro Lifetime is sold on AppSumo, not at Toone's own checkout: the
 * Lifetime card links there, and the buyer redeems AppSumo's code on their
 * Toone account. AppSumo charges US dollars everywhere, so the card shows
 * its dollar price to every visitor, whatever currency the other plans are in.
 *
 * The amounts mirror AppSumo's listing (67 with a list price of 360) and are
 * in cents. Set to null to sell Lifetime at Toone's checkout again.
 */
export const LIFETIME_ON_APPSUMO: { url: string; amount: number; displayPrice: string } | null = {
  url: "https://appsumo.com/pl/dqCSEZkGYF/",
  amount: 6700,
  displayPrice: "$67.00",
};
