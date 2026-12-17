import { NextResponse } from "next/server";

/**
 * The visitor's country as the hosting platform sees it (Vercel's
 * `x-vercel-ip-country`), for the pricing page's display currency
 * (lib/billing/currency.ts). Null when the platform does not say, as in local
 * development: the page then shows euros. Nothing is stored or forwarded.
 */
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const header = request.headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
  const country = /^[A-Z]{2}$/.test(header) ? header : null;
  return NextResponse.json({ country }, { headers: { "Cache-Control": "private, no-store" } });
}
