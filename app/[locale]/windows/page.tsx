import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { WindowsGlyph } from "@/components/WindowsBetaLink";
import { Link } from "@/lib/navigation";
import { localeRobots, localeVersions } from "@/i18n/indexing";
import { openGraphLocale } from "@/i18n/open-graph";
import { WINDOWS_BETA, WINDOWS_PATH } from "@/lib/windows-beta";

/**
 * Toone for Windows, public beta: what it is, the installer, what a PC needs,
 * the four install steps (with the SmartScreen warning the unsigned beta
 * installer shows), what is and is not in the beta, where to report problems
 * and one line on privacy. The installer link, version and checksum come from
 * lib/windows-beta.ts. Public page: outcomes only, no internals.
 */
type Props = { params: Promise<{ locale: string }> };

const SUPPORT_EMAIL = "hello@trytoone.com";
const GIT_FOR_WINDOWS_URL = "https://git-scm.com/downloads/win";
const CLAUDE_CODE_INSTALL = "irm https://claude.ai/install.ps1 | iex";
const CODEX_INSTALL =
  'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"';

const NEEDS = ["windows", "claude", "account", "git"] as const;
const STEPS = [1, 2, 3, 4] as const;
const IN_BETA = ["signin", "chat", "routines", "browser", "editor"] as const;
const NOT_YET = ["providers", "mac", "explore", "arm", "updates"] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "windowsPage" });
  const url = `https://trytoone.com/${locale}${WINDOWS_PATH}`;
  return {
    // The title carries the brand; `absolute` skips the root template.
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    // TECH-021: self-canonical, no hreflang, `noindex, follow` outside English.
    alternates: { canonical: url },
    robots: localeRobots(locale),
    other: localeVersions(WINDOWS_PATH),
    openGraph: {
      type: "website",
      url,
      title: t("metaTitle"),
      description: t("metaDescription"),
      siteName: "Toone",
      ...openGraphLocale(locale),
      images: ["https://trytoone.com/assets/og/toone-og.png"],
    },
  };
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3.4 8.4 2.9 2.9 6.3-6.6" />
    </svg>
  );
}

function Later() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="5.6" />
      <path d="M8 5.2V8l1.9 1.3" />
    </svg>
  );
}

export default async function WindowsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "windowsPage" });
  const landing = await getTranslations({ locale, namespace: "landing" });

  const external = (href: string) => (chunks: ReactNode) => (
    <a href={href} target="_blank" rel="noopener noreferrer">{chunks}</a>
  );

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            .win-page {
              min-height: 100vh; max-width: 980px; margin: 0 auto;
              padding: var(--site-hero-top) 24px 120px; color: rgba(255,255,255,0.94);
            }
            .win-head { text-align: center; margin: 0 auto 64px; max-width: 720px; }
            .win-eyebrow {
              display: inline-block; border-radius: 999px; padding: 6px 11px;
              background: rgba(124,190,255,0.12); color: rgba(190,224,255,0.9);
              font-size: 10.5px; font-weight: 650; letter-spacing: 0.14em;
              text-transform: uppercase; margin-bottom: 20px;
            }
            .win-head h1 {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-size: clamp(40px, 5.4vw, 62px); line-height: 1.04;
              letter-spacing: -0.035em; margin: 0 0 18px;
            }
            .win-lede {
              color: rgba(255,255,255,0.6); font-size: 17.5px;
              line-height: 1.6; margin: 0 auto 34px; max-width: 56ch; text-wrap: pretty;
            }
            .win-language {
              max-width: 62ch; margin: -18px auto 30px; text-align: center;
              color: rgba(255,255,255,0.6); font-size: 13px; line-height: 1.55;
            }
            .win-download {
              display: inline-flex; align-items: center; justify-content: center; gap: 10px;
              border-radius: 12px; padding: 16px 26px; background: #f0ede6; color: #1d1c19;
              text-decoration: none; font-weight: 650; font-size: 16.5px;
              transition: transform 0.16s ease, background-color 0.16s ease;
            }
            .win-download:hover { transform: translateY(-2px); background: #fff; }
            .win-download:focus-visible { outline: 2px solid rgba(190,224,255,0.9); outline-offset: 3px; }
            .win-download .windows-glyph { width: 16px; height: 16px; }
            .win-meta {
              margin: 18px 0 0; color: rgba(255,255,255,0.5); font-size: 13px; line-height: 1.7;
            }
            .win-meta code, .win-card code {
              font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
              font-size: 12px; color: rgba(255,255,255,0.72); overflow-wrap: anywhere;
            }
            .win-mac { margin: 14px 0 0; font-size: 13.5px; }
            .win-mac a, .win-card a {
              color: rgba(255,255,255,0.88); text-decoration: underline;
              text-decoration-color: rgba(255,255,255,0.35); text-underline-offset: 3px;
            }
            .win-mac a:hover, .win-card a:hover { color: #fff; }

            .win-sections { display: grid; gap: 20px; }
            .win-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
            .win-card {
              border: 1px solid rgba(255,255,255,0.1); border-radius: 24px;
              background: rgba(255,255,255,0.035); padding: 32px;
            }
            .win-card h2 {
              font-size: 24px; letter-spacing: -0.02em; margin: 0 0 20px; font-weight: 600;
            }
            .win-card p, .win-card li {
              color: rgba(255,255,255,0.62); font-size: 15px; line-height: 1.6;
            }
            .win-card p { margin: 0; }
            .win-card p + p { margin-top: 12px; }
            .win-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
            .win-list li { display: grid; grid-template-columns: 18px 1fr; gap: 10px; align-items: start; }
            .win-list svg { width: 16px; height: 16px; margin-top: 4px; color: rgba(190,224,255,0.85); }
            .win-list.later svg { color: rgba(255,255,255,0.4); }
            .win-list.plain li { display: list-item; list-style: disc; margin-left: 18px; }
            .win-command {
              display: block; margin: 10px 0 8px; padding: 10px 14px; border-radius: 10px;
              background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.08);
              white-space: pre-wrap;
            }
            .win-card p.win-alt { margin-top: 18px; }
            .win-note { margin-top: 18px !important; font-size: 13.5px !important; color: rgba(255,255,255,0.5) !important; }

            .win-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
            .win-steps li { display: flex; flex-direction: column; gap: 8px; }
            .win-step-n {
              width: 28px; height: 28px; border-radius: 999px; display: grid; place-items: center;
              background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.85);
              font-size: 13px; font-weight: 650; margin-bottom: 4px;
            }
            .win-steps h3 { margin: 0; font-size: 16px; font-weight: 600; color: rgba(255,255,255,0.92); letter-spacing: -0.01em; }
            .win-steps p { font-size: 14px; }
            .win-steps li[data-warning] .win-step-n { background: rgba(124,190,255,0.18); color: rgba(210,234,255,0.95); }
            .win-warning {
              margin-top: 24px; padding: 20px 22px; border-radius: 16px;
              background: rgba(124,190,255,0.07); border: 1px solid rgba(174,219,255,0.2);
            }
            .win-warning h3 { margin: 0 0 8px; font-size: 15.5px; font-weight: 600; color: rgba(255,255,255,0.92); }
            .win-warning p { font-size: 14.5px; }
            .win-warning .win-command { margin-bottom: 0; }

            @media (max-width: 860px) {
              .win-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 16px; }
            }
            @media (max-width: 720px) {
              .win-grid { grid-template-columns: 1fr; }
              .win-card { padding: 26px 22px; border-radius: 20px; }
              .win-download { width: 100%; max-width: 360px; }
            }
            @media (max-width: 480px) {
              .win-steps { grid-template-columns: 1fr; }
            }
          `,
        }}
      />
      <Navigation />
      <main className="win-page">
        <header className="win-head">
          <div className="win-eyebrow">{t("eyebrow")}</div>
          <h1>{t("title")}</h1>
          <p className="win-lede">{t("subtitle")}</p>
          {locale !== "en" && <p className="win-language">{landing("productLanguageDisclosure")}</p>}
          <a
            className="win-download"
            href={WINDOWS_BETA.downloadUrl}
            data-umami-event="windows-download"
          >
            <WindowsGlyph className="windows-glyph" />
            {t("download")}
          </a>
          <p className="win-meta">
            {t("requirementShort")} · {t("version", { version: WINDOWS_BETA.version })}
          </p>
          <p className="win-mac">
            <Link href="/downloads">{t("macLink")}</Link>
          </p>
        </header>

        <div className="win-sections">
          <section className="win-card" aria-labelledby="win-need">
            <h2 id="win-need">{t("needTitle")}</h2>
            <ul className="win-list">
              {NEEDS.map((need) => (
                <li key={need}>
                  <Check />
                  <div>
                    <p>
                      {t.rich(`need.${need}`, { git: external(GIT_FOR_WINDOWS_URL) })}
                    </p>
                    {need === "claude" && (
                      <>
                        <code className="win-command">{CLAUDE_CODE_INSTALL}</code>
                        <p>{t("need.claudeAfter")}</p>
                        <p className="win-alt">{t("need.codex")}</p>
                        <code className="win-command">{CODEX_INSTALL}</code>
                        <p>{t("need.codexAfter")}</p>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="win-card" aria-labelledby="win-install">
            <h2 id="win-install">{t("installTitle")}</h2>
            <ol className="win-steps">
              {STEPS.map((step) => (
                <li key={step} data-warning={step === 2 ? "" : undefined}>
                  <span className="win-step-n" aria-hidden="true">{step}</span>
                  <h3>{t(`steps.${step}.title`)}</h3>
                  <p>{t(`steps.${step}.body`)}</p>
                </li>
              ))}
            </ol>
            <div className="win-warning">
              <h3>{t("warningTitle")}</h3>
              <p>{t("warningBody")}</p>
            </div>
          </section>

          <div className="win-grid">
            <section className="win-card" aria-labelledby="win-in">
              <h2 id="win-in">{t("inTitle")}</h2>
              <ul className="win-list">
                {IN_BETA.map((item) => (
                  <li key={item}><Check /><span>{t(`in.${item}`)}</span></li>
                ))}
              </ul>
            </section>
            <section className="win-card" aria-labelledby="win-out">
              <h2 id="win-out">{t("outTitle")}</h2>
              <ul className="win-list later">
                {NOT_YET.map((item) => (
                  <li key={item}><Later /><span>{t(`out.${item}`)}</span></li>
                ))}
              </ul>
              <p className="win-note">{t("outNote")}</p>
            </section>
          </div>

          <section className="win-card" aria-labelledby="win-updates">
            <h2 id="win-updates">{t("updatesTitle")}</h2>
            <p>{t("updatesBody")}</p>
            <p>{t("testFolder")}</p>
          </section>

          <div className="win-grid">
            <section className="win-card" aria-labelledby="win-report">
              <h2 id="win-report">{t("reportTitle")}</h2>
              <p>
                {t.rich("reportBody", {
                  mail: (chunks) => <a href={`mailto:${SUPPORT_EMAIL}?subject=Toone%20for%20Windows%20beta`}>{chunks}</a>,
                  email: SUPPORT_EMAIL,
                })}
              </p>
            </section>
            <section className="win-card" aria-labelledby="win-privacy">
              <h2 id="win-privacy">{t("privacyTitle")}</h2>
              <p>
                {t.rich("privacyBody", {
                  // The policy is English-only.
                  privacy: (chunks) => <a href="/en/privacy">{chunks}</a>,
                })}
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
