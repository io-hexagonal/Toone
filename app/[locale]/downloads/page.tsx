import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { openGraphLocale } from "@/i18n/open-graph";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import AuthenticatedDownloadGrid from "@/components/AuthenticatedDownloadGrid";
import DownloadGate from "@/components/billing/DownloadGate";
import WindowsBetaLink from "@/components/WindowsBetaLink";
import { checkoutAvailable } from "@/components/billing/PricingPlans.helpers";
import { PRICING_CSS } from "@/components/billing/pricing-styles";
import { getBillingFeaturesOrOff, getLocalPrices, getPrices, type Price } from "@/lib/billing/api";
import { TOONE_PRO_WITHDRAWAL_DAYS, TOONE_PRO_FREE_ROUTINE_CREATIONS } from "@/lib/legal/terms";

const CACHE = { next: { revalidate: 300 } } as const;

/** Development only: a local API without a Stripe catalog borrows the public price list, so the plan cards can be seen. */
async function developmentPrices(): Promise<Price[]> {
  if (process.env.NODE_ENV === "production") return [];
  try {
    const res = await fetch("https://api.trytoone.com/v1/billing/prices", CACHE);
    const body = (await res.json()) as { data?: Price[] };
    return Array.isArray(body.data) ? body.data : [];
  } catch {
    return [];
  }
}

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "downloadPage" });
  const url = `https://trytoone.com/${locale}/downloads`;

  return {
    robots: { index: false, follow: false },
    title: t("metaTitle"),
    description: t("metaDescription"),
    // noindex, so a self-canonical (TECH-021) instead of the root layout's
    // locale-home canonical.
    alternates: { canonical: url },
    // og:url follows the canonical (R7) instead of inheriting the locale home.
    openGraph: { type: "website", url, siteName: "Toone", ...openGraphLocale(locale, []) },
  };
}

export default async function DownloadPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "downloadPage" });
  const landing = await getTranslations({ locale, namespace: "landing" });
  const [listed, features] = await Promise.all([
    getPrices(CACHE).catch((): Price[] => []),
    getBillingFeaturesOrOff(CACHE),
  ]);
  const prices = listed.length ? listed : await developmentPrices();
  const localPrices = listed.length ? await getLocalPrices(listed, CACHE) : {};

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            .download-page:has([data-paid-entry]) { max-width: 1120px; }
            .download-page {
              min-height: 100vh; max-width: 980px; margin: 0 auto;
              padding: var(--site-hero-top) 24px 120px; color: rgba(255,255,255,0.94);
            }
            .download-head { text-align: center; margin: 0 auto 54px; max-width: 700px; }
            .download-eyebrow {
              color: rgba(255,255,255,0.34); font-size: 11px; font-weight: 650;
              letter-spacing: 0.18em; text-transform: uppercase; margin-bottom: 16px;
            }
            .download-head h1 {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-size: clamp(38px, 5vw, 58px); line-height: 1.04;
              letter-spacing: -0.035em; margin: 0 0 16px;
            }
            .download-head p {
              color: rgba(255,255,255,0.5); font-size: 17px;
              line-height: 1.6; margin: 0 auto; max-width: 58ch;
            }
            .download-language {
              max-width: 62ch; margin: -28px auto 32px; text-align: center;
              color: rgba(255,255,255,0.72); font-size: 13px; line-height: 1.55;
            }
            .download-grid {
              display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 20px;
            }
            .download-card {
              display: flex; flex-direction: column; min-height: 330px;
              border: 1px solid rgba(255,255,255,0.1); border-radius: 24px;
              background: rgba(255,255,255,0.035); padding: 32px;
            }
            .download-card.liquid {
              background:
                radial-gradient(circle at 75% 5%, rgba(124,190,255,0.18), transparent 42%),
                rgba(255,255,255,0.045);
              border-color: rgba(174,219,255,0.24);
            }
            .download-badge {
              align-self: flex-start; border-radius: 999px; padding: 6px 10px;
              background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.58);
              font-size: 10px; font-weight: 650; letter-spacing: 0.11em;
              text-transform: uppercase; margin-bottom: 24px;
            }
            .download-card-head {
              display: flex; align-items: center; gap: 16px; margin-bottom: 12px;
            }
            .download-appicon {
              width: 56px; height: 56px; border-radius: 13px;
              box-shadow: 0 4px 18px rgba(0,0,0,0.35);
            }
            .download-card h2 {
              font-size: 27px; letter-spacing: -0.025em; margin: 0;
            }
            .download-requirement {
              display: flex; align-items: center; gap: 7px;
              color: rgba(255,255,255,0.42); font-size: 13px; margin-bottom: 20px;
            }
            .download-requirement svg {
              width: 13px; height: 13px; flex-shrink: 0;
              fill: rgba(255,255,255,0.42);
            }
            .download-card p {
              color: rgba(255,255,255,0.54); font-size: 15px; line-height: 1.6;
              margin: 0 0 28px;
            }
            .download-button {
              margin-top: auto; display: flex; justify-content: center;
              align-items: center; border-radius: 12px; padding: 14px 18px;
              border: 0; background: #f0ede6; color: #1d1c19; text-decoration: none;
              font-weight: 650; transition: transform 0.16s ease;
              cursor: pointer; font: inherit;
            }
            .download-button:hover { transform: translateY(-2px); }
            .download-button:disabled { cursor: default; opacity: .65; transform: none; }
            .download-card.liquid .download-button {
              background: rgba(206,232,255,0.94);
            }
            .download-note {
              color: rgba(255,255,255,0.58); text-align: center;
              font-size: 12px; line-height: 1.6; margin-top: 28px;
            }
            .download-note a { color: rgba(255,255,255,0.86); text-underline-offset: 3px; }
            .download-access {
              max-width: 430px; margin: 0 auto; padding: 30px;
              border: 1px solid rgba(255,255,255,.11); border-radius: 20px;
              background: rgba(255,255,255,.035); text-align: center;
            }
            .download-access h2 { margin: 0 0 8px; font-size: 24px; }
            .download-access p { margin: 0 0 22px; color: rgba(255,255,255,.56); }
            .download-access .download-button { width: 100%; }
            .download-waitlist-link {
              display: inline-block; margin-top: 17px; color: rgba(255,255,255,.72);
              font-size: 13px; text-decoration: none;
            }
            .download-waitlist-link:hover { text-decoration: underline; }
            /* The Windows beta, beside the Mac builds; a chip on a Windows PC. */
            .download-windows { text-align: center; margin-top: 14px; }
            .download-windows a {
              display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px;
              border-radius: 999px; border: 1px solid transparent;
              color: rgba(255,255,255,0.72); font-size: 13px; text-underline-offset: 3px;
            }
            .download-windows a:hover { color: #fff; }
            .download-windows .windows-glyph { width: 11px; height: 11px; }
            .download-windows a[data-windows-visitor] {
              color: rgba(255,255,255,0.94); font-weight: 600; text-decoration: none;
              background: rgba(124,190,255,0.12); border-color: rgba(174,219,255,0.28);
            }
            .download-error { color: rgba(255,138,122,.95); text-align: center; margin: 20px 0 0; }
            @media (max-width: 720px) {
              .download-grid { grid-template-columns: 1fr; }
              .download-card { min-height: 290px; }
            }
          `,
        }}
      />
      <style dangerouslySetInnerHTML={{ __html: PRICING_CSS }} />
      <Navigation />
      <main className="download-page">
        <DownloadGate
          paidEntry={features.paid_entry}
          prices={prices}
          localPrices={localPrices}
          checkoutEnabled={checkoutAvailable(features.stripe_pro_checkout, prices)}
          freeCreations={TOONE_PRO_FREE_ROUTINE_CREATIONS}
          refundDays={TOONE_PRO_WITHDRAWAL_DAYS}
        >
        <header className="download-head">
          <div className="download-eyebrow">{t("eyebrow")}</div>
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </header>


        {locale !== "en" && (
          <p className="download-language">{landing("productLanguageDisclosure")}</p>
        )}

        <AuthenticatedDownloadGrid
          copy={{
            choicesLabel: t("choicesLabel"),
            standardBadge: t("standardBadge"),
            standardTitle: t("standardTitle"),
            standardRequirement: t("standardRequirement"),
            standardDescription: t("standardDescription"),
            standardButton: t("standardButton"),
            liquidBadge: t("liquidBadge"),
            liquidTitle: t("liquidTitle"),
            liquidRequirement: t("liquidRequirement"),
            liquidDescription: t("liquidDescription"),
            liquidButton: t("liquidButton"),
          }}
        />

        <p className="download-note">
          {t("compatibilityNote")}{" "}
          {/* How-to is English-only, so every locale links the /en page. */}
          <a href="/en/how-to/getting-started/install-and-connect">{t("setupLink")}</a>
        </p>
        <p className="download-windows">
          <WindowsBetaLink placement="downloads">{landing("alsoWindows")}</WindowsBetaLink>
        </p>
        </DownloadGate>

      </main>
      <Footer />
    </>
  );
}
