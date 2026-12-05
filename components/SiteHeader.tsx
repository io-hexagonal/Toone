"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/lib/navigation";
import InvitationAdminLink from "@/components/InvitationAdminLink";
import LocalePicker from "@/components/LocalePicker";
import CreateAccountLink from "@/components/CreateAccountLink";
import SignedInLink from "@/components/SignedInLink";
import SignedOutLink from "@/components/SignedOutLink";
import PricingLink from "@/components/billing/PricingLink";
import type { LandingAudience } from "@/components/LandingAudienceBar";
import { linksBusinessLanding } from "@/lib/page-indexing";

/**
 * Morphing landing header — one element, two states.
 *
 * Over the hero it is a flat full-width bar (big lockup, content inset 10vw
 * per side). Past the hero it shrinks into the glassy cream pill. The same
 * DOM nodes stay put and every property tweens, so the elements visibly
 * "stay" while the chrome contracts around them.
 *
 * tone="light" is for a light hero (the landing): ink text from the start,
 * nav links next to the logo, the account actions pushed right. With
 * `audience` set, Personal / Business lead the nav, unless the page may not
 * link the Business landing (lib/page-indexing.ts): then neither shows.
 */
type Props = {
  landingPath?: "/" | "/business";
  scrollThreshold?: number;
  tone?: "dark" | "light";
  /** The landing being shown (marked current), or "any" to list both on other pages. */
  audience?: LandingAudience | "any";
};

const AUDIENCES = [
  { id: "personal", href: "/", labelKey: "audiencePersonal" },
  { id: "business", href: "/business", labelKey: "audienceBusiness" },
] as const;

export default function SiteHeader({
  landingPath = "/",
  scrollThreshold,
  tone = "dark",
  audience,
}: Props) {
  const t = useTranslations("nav");
  const landing = useTranslations("landing");
  const billing = useTranslations("billing");
  const links = useTranslations("account.links");
  const locale = useLocale();
  const showAudiences = !!audience && linksBusinessLanding(locale, audience);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () =>
      setScrolled(window.scrollY > (scrollThreshold ?? window.innerHeight * 0.72));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [scrollThreshold]);

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            .hdr2 {
              position: fixed; z-index: 40;
              top: 36px; left: 50%; transform: translateX(-50%);
              width: 100%;
              display: flex; align-items: center; gap: 28px;
              padding: 24px 10vw;
              background-color: rgba(240, 237, 230, 0);
              border-radius: 0;
              -webkit-backdrop-filter: blur(0px); backdrop-filter: blur(0px);
              transition:
                width 0.5s cubic-bezier(0.22, 0.8, 0.36, 1),
                top 0.5s cubic-bezier(0.22, 0.8, 0.36, 1),
                padding 0.5s cubic-bezier(0.22, 0.8, 0.36, 1),
                border-radius 0.5s cubic-bezier(0.22, 0.8, 0.36, 1),
                background-color 0.4s ease,
                box-shadow 0.4s ease;
            }
            .hdr2[data-scrolled="true"] {
              top: 14px;
              width: min(var(--site-max, 1080px), calc(100vw - var(--site-gutter, 32px)));
              padding: 10px 14px 10px 22px;
              border-radius: 999px;
              background-color: rgba(240, 237, 230, 0.94);
              -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
              box-shadow: 0 8px 30px rgba(0, 0, 0, 0.28);
            }

            .hdr2 .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; }
            .hdr2 .mark { position: relative; width: 34px; height: 34px; transition: width 0.5s cubic-bezier(0.22,0.8,0.36,1), height 0.5s cubic-bezier(0.22,0.8,0.36,1); }
            .hdr2[data-scrolled="true"] .mark { width: 27px; height: 27px; }
            .hdr2 .mark img {
              position: absolute; inset: 0; width: 100%; height: 100%;
              transition: opacity 0.4s ease;
            }
            .hdr2 .mark .on-light { opacity: 0; }
            .hdr2[data-scrolled="true"] .mark .on-dark { opacity: 0; }
            .hdr2[data-scrolled="true"] .mark .on-light { opacity: 1; }

            .hdr2 .wm {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; letter-spacing: -0.03em; text-transform: lowercase;
              color: rgba(255,255,255,0.92); font-size: 21px;
              transition: color 0.4s ease, font-size 0.5s cubic-bezier(0.22,0.8,0.36,1);
            }
            .hdr2[data-scrolled="true"] .wm { color: #1d1c19; font-size: 18.5px; }

            .hdr2 .links { display: flex; align-items: center; gap: 26px; margin-left: auto; }
            .hdr2 .links a:not(.dl) {
              color: rgba(255,255,255,0.62); text-decoration: none; white-space: nowrap;
              font-size: 14.5px; font-weight: 500;
              transition: color 0.4s ease, opacity 0.2s ease;
            }
            .hdr2 .links a:not(.dl):hover { opacity: 0.75; }
            .hdr2[data-scrolled="true"] .links a:not(.dl) { color: #1d1c19; }

            .hdr2 .lp { color: rgba(255,255,255,0.62); transition: color 0.4s ease; }
            .hdr2[data-scrolled="true"] .lp { color: #1d1c19; }

            .hdr2 .dl {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; letter-spacing: -0.01em; font-size: 14.5px;
              border-radius: 999px; padding: 11px 24px; text-decoration: none;
              background: #f0ede6; color: #1d1c19;
              transition: background-color 0.4s ease, color 0.4s ease, transform 0.15s ease;
            }
            .hdr2 .dl:hover { transform: scale(1.03); }
            .hdr2[data-scrolled="true"] .dl { background: #141311; color: #f0ede6; }

            @media (max-width: 720px) {
              .hdr2 { padding: 16px 20px; gap: 14px; }
              .hdr2 .links { gap: 12px; }
              .hdr2 .links [data-optional] { display: none; }
              .hdr2 .dl { padding: 10px 14px; font-size: 12px; white-space: nowrap; }
              /* No room for the language menu on phones: the footer has its own. */
              .hdr2 .links .lp { display: none; }
            }

            /* Nav and account actions are two groups; on the dark tone they
               still sit together on the right, as one row. */
            .hdr2 .links-actions { margin-left: 0; }

            /* --- light tone: ink on a light hero, nav beside the logo --- */
            .hdr2[data-tone="light"]:not([data-scrolled="true"]) { top: 0; }
            .hdr2[data-tone="light"] .links-nav { margin-left: 22px; gap: 28px; }
            .hdr2[data-tone="light"] .links-actions { margin-left: auto; gap: 22px; }
            .hdr2[data-tone="light"] .wm { color: #1d1c19; }
            .hdr2[data-tone="light"] .mark .on-dark { opacity: 0; }
            .hdr2[data-tone="light"] .mark .on-light { opacity: 1; }
            .hdr2[data-tone="light"] .links a:not(.dl),
            .hdr2[data-tone="light"] .links span:not(.dl) { color: rgba(29,28,25,0.74); }
            .hdr2[data-tone="light"] .links [aria-current="page"] { color: #1d1c19; font-weight: 600; }
            .hdr2[data-tone="light"] .links-nav span[aria-current] {
              font-size: 14.5px; white-space: nowrap;
            }
            .hdr2[data-tone="light"] .lp { color: rgba(29,28,25,0.74); }
            /* Scrolled, the light header is a pane of glass: translucent,
               blurred and lifted, with a 1px rim that catches light at the
               top-left. Corners match the button inside it (16 = 8 + 8). */
            .hdr2[data-tone="light"][data-scrolled="true"] {
              border-radius: 16px; padding: 8px 8px 8px 20px;
              background-color: rgba(249, 248, 245, 0.82);
              -webkit-backdrop-filter: blur(24px) saturate(1.2) brightness(1.06);
                      backdrop-filter: blur(24px) saturate(1.2) brightness(1.06);
              box-shadow:
                inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 0 rgba(29,28,25,0.06),
                0 0 0 1px rgba(29,28,25,0.07), 0 14px 34px -18px rgba(29,28,25,0.4);
            }
            .hdr2[data-tone="light"]::before {
              content: ""; position: absolute; inset: 0; padding: 1px; border-radius: inherit;
              pointer-events: none; opacity: 0; transition: opacity 0.4s ease;
              background: linear-gradient(115deg, rgba(255,255,255,0.9), transparent 35%, rgba(29,28,25,0.1) 60%, rgba(255,255,255,0.7));
              -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
              -webkit-mask-composite: xor; mask-composite: exclude;
            }
            .hdr2[data-tone="light"][data-scrolled="true"]::before { opacity: 1; }
            @media (max-width: 720px) {
              /* The hero's button is the only call to action in the first screen. */
              .hdr2[data-tone="light"]:not([data-scrolled="true"]) .dl { display: none; }
            }
            /* Light tone: the landing's .holo-btn (app/globals.css), header size. */
            .hdr2 .dl.holo-btn {
              font-family: var(--font-ui), "Helvetica Neue", -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
              font-weight: 500; font-size: 0.96rem; letter-spacing: normal;
              padding: 0.72rem 1.25rem; border-radius: 6px;
              background:
                var(--holo-sheen) padding-box,
                linear-gradient(var(--holo-base, #0b0c10), var(--holo-base, #0b0c10)) padding-box,
                var(--holo-edge) border-box;
              background-size: 200% 100%, 100% 100%, 200% 100%;
              background-position: 0% 50%, 0 0, 0% 50%;
              color: #fff;
              transition: background-position .7s, box-shadow .15s;
            }
            .hdr2 .dl.holo-btn:hover { transform: none; background-position: 100% 50%, 0 0, 100% 50%; }
            @media (max-width: 720px) {
              .hdr2 .dl.holo-btn { padding: 9px 13px; font-size: 13px; }
            }
          `,
        }}
      />

      <header className="hdr2" data-scrolled={scrolled} data-tone={tone}>
        <Link href={landingPath} aria-label="Toone" className="brand">
          <span className="mark">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="on-dark" src="/assets/brand/toone-mark.svg" alt="" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="on-light" src="/assets/brand/toone-mark-light.svg" alt="" />
          </span>
          <span className="wm">toone</span>
        </Link>
        <nav className="links links-nav" aria-label="Primary">
          {showAudiences &&
            AUDIENCES.map((a) =>
              a.id === audience ? (
                <span key={a.id} aria-current="page" data-optional>
                  {landing(a.labelKey)}
                </span>
              ) : (
                <Link key={a.id} href={a.href} data-optional>
                  {landing(a.labelKey)}
                </Link>
              ),
            )}
          <SignedInLink href="/how-to" data-optional>
            {t("howTo")}
          </SignedInLink>
          <Link href="/explore" data-optional>{t("explore")}</Link>
          <Link href="/journal" data-optional>{t("journal")}</Link>
          <PricingLink href="/pricing" data-optional>{billing("nav")}</PricingLink>
        </nav>
        <div className="links links-actions">
          <LocalePicker />
          <SignedOutLink href="/signin">{t("signin")}</SignedOutLink>
          <SignedInLink href="/account" data-optional>{links("account")}</SignedInLink>
          <InvitationAdminLink />
          <CreateAccountLink className={tone === "light" ? "dl holo-btn" : "dl"} placement="header">{t("download")}</CreateAccountLink>
        </div>
      </header>
    </>
  );
}
