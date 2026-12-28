import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { locales } from "@/i18n/routing";
import { openGraphLocale } from "@/i18n/open-graph";
import { localeRobots } from "@/i18n/indexing";
import type { Metadata, Viewport } from "next";
import type { Graph } from "schema-dts";
import { notFound } from "next/navigation";
import { Hanken_Grotesk, Newsreader, Rubik } from "next/font/google";
import localFont from "next/font/local";
import "../globals.css";
import AnnouncementModal from "@/components/announcements/AnnouncementModal";
import PrivacyChoices from "@/components/PrivacyChoices";
import LocaleSuggestion from "@/components/LocaleSuggestion";
import LaunchOfferCapture from "@/components/billing/LaunchOfferCapture";
import { accountShellMessages } from "@/components/account/AccountMessages";

/** Tints Safari/Chrome UI chrome to the site's dark ground. */
export const viewport: Viewport = {
  themeColor: "#141413",
};

/**
 * Toone's wordmark face — Rubik 600, always lowercase, tracking -0.03em.
 * Locked 2026-07-15; see docs/brand/toone-mark/README.md § The wordmark.
 * Rubik is SIL OFL, which permits wordmark/logo use outright.
 */
const rubik = Rubik({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-wordmark",
  display: "swap",
});

/**
 * Toone's pixel display face, matching the pixel typography used inside the
 * desktop app next to the pixel mark. Reserved for brand moments (the
 * showcases CTA lockup), never for body copy.
 */
const pixel = localFont({
  src: "../../public/assets/fonts/10Pixel-Bold.ttf",
  variable: "--font-pixel",
  display: "swap",
  preload: false,
});

/**
 * Stand-in for Anthropic Serif in the "Claude Startups" lockup
 * (components/SupportBand.tsx). Anthropic's own faces are proprietary
 * (© Anthropic PBC, no licence to embed), so this is the closest SIL OFL serif.
 */
const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-claude-serif",
  display: "swap",
  preload: false,
});

/**
 * The landing's text face: body copy, the routine graph and the primary
 * button (Rubik stays the heading face). Not preloaded: only the landing
 * uses it.
 */
const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ui",
  display: "swap",
  preload: false,
});

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

function isSupportedLocale(locale: string): locale is (typeof locales)[number] {
  return locales.includes(locale as (typeof locales)[number]);
}

// BRAND-002: only verified, live profiles Toone controls, shared by the
// Organization and SoftwareApplication nodes. The similarly named X account is
// unrelated to Toone and must never be claimed here. Wikidata Q141510503 was
// removed after Wikidata deleted the item on 2026-09-21.
const sameAs = [
  "https://github.com/io-hexagonal/Toone",
  "https://www.producthunt.com/products/toone",
];

const siteSchema: Graph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://trytoone.com/#organization",
      name: "Toone",
      // Owner-ratified 2026-09-20 (BRAND-001/002): "Toone AI" is a target term
      // for the same entity, so it belongs here rather than on a second node.
      alternateName: "Toone AI",
      url: "https://trytoone.com",
      logo: {
        "@type": "ImageObject",
        url: "https://trytoone.com/assets/profiles/toone-icon-light-512.png",
        width: "512",
        height: "512",
      },
      description:
        "Toone is an app for Mac, with a public beta for Windows 11, that turns work you repeat into routines: scripts run the steps that never change and AI agents handle only the steps that need judgment, on the AI plan you already have (Claude Code or Codex; on a Mac also Gemini, or Pi with your own API key). You describe the work in plain words and watch every run. An alternative to hand-wired automation such as n8n, Make and Zapier.",
      sameAs,
      founder: {
        "@type": "Person",
        "@id": "https://trytoone.com/en/about#founder",
        name: "Matheus Paranhos",
        jobTitle: "Founder",
        url: "https://trytoone.com/en/about",
        sameAs: ["https://www.linkedin.com/in/matheusbparanhos/"],
      },
      parentOrganization: {
        "@type": "Organization",
        "@id": "https://hexagonal.io/#organization",
        name: "Hexagonal.io",
        url: "https://hexagonal.io",
      },
    },
    {
      "@type": "WebSite",
      "@id": "https://trytoone.com/#website",
      name: "Toone",
      url: "https://trytoone.com",
      description:
        "Toone is an app for Mac, with a public beta for Windows 11, that turns work you repeat into routines: scripts run the steps that never change and AI agents handle only the steps that need judgment, on the AI plan you already have (Claude Code or Codex; on a Mac also Gemini, or Pi with your own API key). You describe the work in plain words and watch every run. An alternative to hand-wired automation such as n8n, Make and Zapier.",
      inLanguage: [...locales],
      publisher: { "@id": "https://trytoone.com/#organization" },
    },
    {
      // The Mac app and the Windows 11 public beta. No aggregateRating/review
      // (none is collected) and no `offers`: prices live on /en/pricing.
      "@type": "SoftwareApplication",
      "@id": "https://trytoone.com/#software",
      name: "Toone",
      alternateName: "Toone AI",
      applicationCategory: "BusinessApplication",
      operatingSystem: "macOS 14 or later, Windows 11 (beta)",
      url: "https://trytoone.com",
      description:
        "Toone is an app for Mac, with a public beta for Windows 11, that turns work you repeat into routines: scripts run the steps that never change and AI agents handle only the steps that need judgment, on the AI plan you already have (Claude Code or Codex; on a Mac also Gemini, or Pi with your own API key). You describe the work in plain words and watch every run. An alternative to hand-wired automation such as n8n, Make and Zapier.",
      publisher: { "@id": "https://trytoone.com/#organization" },
      sameAs,
    },
  ],
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  const t = await getTranslations({ locale, namespace: "meta" });

  return {
    title: {
      default: t("siteTitle"),
      template: `%s | Toone`,
    },
    description: t("siteDescription"),
    // The `keywords` meta was retired 2026-09-20 (audit P3-1): ignored by every
    // engine since 2009 and a standing repo/live sync liability.
    applicationName: "Toone",
    metadataBase: new URL("https://trytoone.com"),
    // TECH-021: self-canonical and no hreflang. English is the only indexed
    // locale, so no page declares language alternates. Routes that do not set
    // `alternates` inherit this canonical, so every 200 route sets its own.
    alternates: { canonical: `https://trytoone.com/${locale}`, },
    // og:title is deliberately NOT siteTitle. The <title> carries the SEO tail
    // ("| Built on Claude Code ..."), which social cards give no room for: it
    // pushed the real headline onto a second line on every platform.
    openGraph: {
      type: "website",
      url: `https://trytoone.com/${locale}`,
      title: t("ogTitle"),
      description: t("ogDescription"),
      siteName: "Toone",
      ...openGraphLocale(locale),
      // Dimensions must match the real files (they were declared at half size,
      // 1200x630, while the assets are 2400x1260). Scrapers use these to
      // reserve layout before the image downloads.
      images: [
        {
          url: "https://trytoone.com/assets/og/toone-og.png",
          width: 2400,
          height: 1260,
          alt: "Toone: The native workspace for agentic workflows.",
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      // No twitter:site/twitter:creator until Toone owns a handle. @trytoone is
      // the unrelated account BRAND-002 bars from sameAs (audit P3-4).
      title: t("ogTitle"),
      description: t("ogDescription"),
      images: [
        {
          url: "https://trytoone.com/assets/og/toone-twitter.png",
          width: 2400,
          height: 1200,
          alt: "Toone: The native workspace for agentic workflows.",
        },
      ],
    },
    icons: {
      // Pixel-fit favicons (16/32 from the brand kit) — a scaled 512 goes
      // mushy in Safari tabs; these are hand-fit at native sizes.
      icon: [
        { url: "/favicon.ico", sizes: "16x16 32x32" },
        { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
        { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/assets/profiles/toone-icon-light-512.png", sizes: "512x512", type: "image/png" },
      ],
      shortcut: "/favicon.ico",
      apple: "/apple-touch-icon.png",
      other: [
        // Safari pinned-tab: monochrome mask, tinted by `color`.
        { rel: "mask-icon", url: "/safari-pinned-tab.svg", color: "#1b1b1b" },
      ],
    },
    manifest: "/site.webmanifest",
    // `noindex, follow` outside English (TECH-021). A route that sets its own
    // `robots` replaces this one (TECH-011) and must use `localeRobots` too.
    robots: localeRobots(locale),
    other: {
      // Ahrefs Webmaster Tools ownership proof (server-rendered on every locale
      // route because the bare root redirects and Ahrefs does not run JS).
      "ahrefs-site-verification":
        "4085885d162ed3dabcea3d63dcd15d39eb8d58506c768dc7887eeef3228e1d92",
      "apple-mobile-web-app-title": "Toone",
      "apple-mobile-web-app-capable": "yes",
      "msapplication-TileColor": "#141413",
      "msapplication-TileImage": "/assets/profiles/toone-icon-light-512.png",
    },
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  const clientMessages = {
    announcement: messages.announcement,
    auth: messages.auth,
    // Pricing link in the header, plan cards, checkout return pages.
    billing: messages.billing,
    contact: messages.contact,
    footer: messages.footer,
    landing: messages.landing,
    nav: messages.nav,
    privacyChoices: messages.privacyChoices,
    account: accountShellMessages(messages.account),
  };

  return (
    <html lang={locale} className={`${newsreader.variable} ${pixel.variable} ${rubik.variable} ${hanken.variable}`}>
      <head>
        {/* No hreflang (TECH-021): English is the only indexed locale. The
            language links read each page's versions from the metadata API
            (`localeVersions`, i18n/indexing.ts) instead. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(siteSchema).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          background: "#141413",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
        }}
      >
        <NextIntlClientProvider messages={clientMessages}>
          {children}
          <AnnouncementModal />
          <PrivacyChoices />
          <LocaleSuggestion />
          <LaunchOfferCapture />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
