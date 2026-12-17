"use client";

import { useEffect, useRef, useState, FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/lib/navigation";
import AccessAvatar from "@/components/AccessAvatar";
import AppleSignInButton from "@/components/AppleSignInButton";
import WindowsBetaLink from "@/components/WindowsBetaLink";
import InvitationAdminLink from "@/components/InvitationAdminLink";
import {
  ApiError,
  checkInvitation,
  claimHandle,
  loadSession,
  loginEmail,
  loginApple,
  loginGoogle,
  logout,
  signupInvitation,
  requestEmailSignupCode,
  verifyEmailSignup,
  syncSiteSession,
  type InvitationPreview,
  type ToneSession,
} from "@/lib/api";
import { appleSignInConfig } from "@/lib/appleSignIn";
import { rememberedCheckoutPromotion } from "@/lib/billing/checkout-promo";
import { rememberedAffiliate } from "@/lib/affiliates";
import { normalizeBenefit, type CodeBenefit } from "@/lib/billing/api";
import { benefitCopy, codeCampaign } from "@/components/account/redeem-code";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
const GSI_SCRIPT_ID = "google-gsi-client";
const GSI_RENDER_TIMEOUT_MS = 5_000;

type GoogleButtonState = "loading" | "ready" | "unavailable";

function isUnsupportedIOSWebView(): boolean {
  const ua = navigator.userAgent;
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  // Threads identifies itself as Barcelona; the other tokens cover Meta's
  // sibling in-app browsers, which have the same unsupported GIS environment.
  return isIOS && /Threads|Barcelona|Instagram|FBAN|FBAV/i.test(ua);
}

/** Minimal surface of Google Identity Services we use (ID-token flow). */
type GoogleId = {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

function track(event: string) {
  if (typeof window === "undefined") return;
  (window as unknown as { umami?: { track: (n: string) => void } }).umami?.track(
    event,
  );
}

/** "signup" is the public sign-up: an emailed code proves the address, no access code needed. */
type Mode = "signin" | "invite" | "signup";

/** Which identity provider a submission came from, for provider-specific errors. */
type Via = "google" | "apple";

/**
 * Shared sign-in / sign-up page: dark ground, brand lockup, one card in the
 * HeroAuth idiom (same border/input/button/soon patterns). Google on top via
 * GIS renderButton (or the disabled "Soon" button when no client id is
 * configured), Sign in with Apple beneath it once a Services ID is configured,
 * divider, then the email form. Success swaps the card for a
 * "you're signed in" panel pointing at the macOS download — the desktop app
 * is where the account is used.
 */
/**
 * Where to go after signing in, from `?next=`: only a listed page of this
 * site, never an arbitrary URL. Each pattern is anchored and allows no other
 * query than the one it names; a code never rides in `next`.
 */
const SIGN_IN_RETURN_PATHS: readonly RegExp[] = [
  // /how-to and its guides (signed-in only)
  /^\/how-to(\/[a-z0-9-]+)*\/?$/,
  // /pricing, optionally with the plan the visitor chose
  /^\/pricing(\?plan=(monthly|yearly|lifetime))?$/,
  // signed-in account pages
  /^\/account\/?$/,
  /^\/redeem\/?$/,
];

export function signInReturnPath(search: string): string | null {
  const next = new URLSearchParams(search).get("next");
  return next && SIGN_IN_RETURN_PATHS.some((pattern) => pattern.test(next)) ? next : null;
}

/** How a sign-up with a code (invite mode) went, for a page that hosts it (the redeem page). */
export type InvitationOutcome = {
  session: ToneSession;
  /** The verified code the sign-up carried. */
  code: string;
  /** What the code gives, from the check; null for an access code without a benefit. */
  benefit: CodeBenefit | null;
  /** A code many people can use: its benefit waits for a confirmed address after an email and password signup. */
  shared: boolean;
  /**
   * "email": a new account (an existing address is refused). Google and Apple
   * may sign in an existing account instead, which ignores the code.
   */
  via: "email" | Via;
};

type AuthPageProps = {
  mode: Mode;
  onAuthenticated?: (session: ToneSession) => void;
  /** Invite mode: the code to check straight away, instead of one in the link's `#code=` fragment. */
  initialCode?: string;
  /** Invite mode: called once a sign-up (or a Google or Apple sign-in) with the verified code finishes. */
  onInvitationAccepted?: (outcome: InvitationOutcome) => void;
  /**
   * Replaces the links under the card with a switch to the other mode on the
   * same page (the redeem page keeps the code across it): "Create one with
   * this code" when signing in, "Sign in" when signing up.
   */
  onSwitchMode?: () => void;
  /** Sign-in mode: a title and line of its own, for a page that hosts the sign-in (the consent page). */
  heading?: { title: string; sub: string };
  /**
   * Sign-in mode, hosted inside another flow (the consent page an assistant
   * opens): nothing leads off into the site (the logo is not a link; no
   * "Create account", "Forgot password?" or account links, whose pages offer
   * plans), and no "Soon" placeholder for a sign-in method that is not live.
   */
  contained?: boolean;
};

export default function AuthPage({ mode, onAuthenticated, initialCode, onInvitationAccepted, onSwitchMode, heading, contained = false }: AuthPageProps) {
  const t = useTranslations("auth");
  const accountCopy = useTranslations("account");
  const landingCopy = useTranslations("landing");
  const locale = useLocale();
  const router = useRouter();
  // Hidden entirely until the deployment configures a Services ID + return URL.
  const [appleConfig] = useState(appleSignInConfig);
  const [code, setCode] = useState("");
  // Invite mode asks for the code first and only reveals the account form once
  // the server confirms it is still redeemable.
  const [step, setStep] = useState<"code" | "account" | "verify" | "handle">(mode === "invite" ? "code" : "account");
  // Both ways of creating an account (with a code, or the public sign-up) share the account form and the handle step.
  const creating = mode === "invite" || mode === "signup";
  // Public sign-up: the code emailed to the address.
  const [emailCode, setEmailCode] = useState("");
  const [resent, setResent] = useState(false);
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  // What a code with a benefit adds to the new account (Pro days, Pro for good, extra creations).
  const [benefit, setBenefit] = useState<CodeBenefit | null>(null);
  // Read by the provider callbacks, which are registered once.
  const benefitRef = useRef<CodeBenefit | null>(null);
  benefitRef.current = benefit;
  const sharedRef = useRef(false);
  sharedRef.current = preview?.shared === true;
  const [handle, setHandle] = useState("");
  const codeRef = useRef("");
  codeRef.current = code;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<ToneSession | null>(null);
  const [googleButtonState, setGoogleButtonState] =
    useState<GoogleButtonState>("loading");
  const googleRef = useRef<HTMLDivElement>(null);
  // Refs so the GIS callback (registered once) sees fresh state without
  // re-initializing the button on every render.
  const busyRef = useRef(false);

  function friendlyError(e: unknown, via?: Via): string {
    if (e instanceof ApiError) {
      switch (e.code) {
        case "already_exists":
          // Provider flows: the backend never links a new provider identity to
          // an existing account by email — point to the original method.
          if (via === "google") return t("errExistsGoogle");
          if (via === "apple") return t("errExistsApple");
          return t("errExists");
        case "unauthorized":
          // Public sign-up answers a wrong or expired emailed code this way.
          return mode === "signup" ? t("errSignupCode") : t("errInvalid");
        case "invalid_input":
          return t("errInvalidInput");
        case "rate_limit_exceeded":
          return t("errRate");
        case "invalid_invitation":
          // A personal invitation is bound to one address; Hide My Email never matches it.
          return via === "apple" ? t("errInvitationApple") : t("errInvitation");
        case "registration_closed":
          return t("errRegistrationClosed");
      }
    }
    return t("errGeneric");
  }

  async function finish(
    promise: Promise<ToneSession>,
    event: string,
    via?: Via,
  ) {
    busyRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const s = await promise;
      setSession(s);
      if (mode === "invite") {
        onInvitationAccepted?.({
          session: s,
          code: codeRef.current.trim(),
          benefit: benefitRef.current,
          shared: sharedRef.current,
          via: via ?? "email",
        });
      }
      onAuthenticated?.(s);
      track(event);
      if (mode === "invite") setStep("handle");
      if (mode === "signup") {
        const affiliate = rememberedAffiliate();
        if (affiliate) {
          // Arrived through a creator's link: the plans, with the creator's discount applied at checkout.
          await syncSiteSession(s);
          router.replace(affiliate.discount?.scope === "lifetime" ? "/pricing?plan=lifetime" : "/pricing");
        } else if (rememberedCheckoutPromotion()) {
          // Arrived with the launch offer: the lifetime plan, with the discount applied at checkout.
          await syncSiteSession(s);
          router.replace("/pricing?plan=lifetime");
        } else if (s.user.handle) {
          // Google or Apple may have signed in an existing account, which already has its handle.
          router.replace("/welcome");
        } else setStep("handle");
      }
      const returnPath = mode === "signin" ? signInReturnPath(window.location.search) : null;
      if (returnPath) {
        // The guide checks the server-side cookie: set it before going back.
        await syncSiteSession(s);
        router.replace(returnPath);
      }
    } catch (e) {
      setError(friendlyError(e, via));
      // The code can expire or run out between the check and the signup.
      if (mode === "invite" && e instanceof ApiError && e.code === "invalid_invitation") {
        setPreview(null);
        setBenefit(null);
        setStep("code");
      }
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  async function verifyCode(value: string): Promise<void> {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await checkInvitation(value.trim());
      // Pin the verified code so a later state reset (or a double-run effect) cannot drop it.
      setCode(value.trim());
      setPreview(result);
      const offered = normalizeBenefit(result);
      setBenefit(offered.kind === "none" ? null : offered);
      setStep("account");
      track("auth-invitation-checked");
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  function changeCode() {
    setPreview(null);
    setBenefit(null);
    setError(null);
    setStep("code");
  }

  async function submitHandle(e: FormEvent) {
    e.preventDefault();
    if (busyRef.current || !session) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const updated = await claimHandle(session, handle);
      setSession(updated);
      track("auth-handle-claimed");
      router.replace("/welcome");
    } catch (err) {
      if (err instanceof ApiError && err.code === "already_exists") setError(t("errHandleTaken"));
      else if (err instanceof ApiError && err.code === "invalid_input") setError(t("errHandleInvalid"));
      else setError(friendlyError(err));
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  function signInWithApple(credential: { idToken: string; name: string }) {
    if (busyRef.current) return;
    // The invite flow carries the verified code so a new Apple identity can
    // register while public signup is closed; existing accounts ignore it.
    const invitationCode = mode === "invite" ? codeRef.current.trim() : undefined;
    void finish(
      loginApple(credential.idToken, credential.name, invitationCode),
      mode === "invite" ? "auth-invitation-apple" : "auth-apple",
      "apple",
    );
  }

  const isLaunchCode = Boolean(preview?.shared && /product\s*hunt/i.test(preview.label));
  // A code bought on AppSumo (`APPSUMO-…`): a text badge and a welcome, no logo.
  const isAppSumoCode = mode === "invite" && step === "account" && preview !== null && codeCampaign(code) === "appsumo";

  // Public sign-up: an address typed on the home page arrives in the fragment (`#email=`).
  useEffect(() => {
    if (mode !== "signup") return;
    const prefill = new URLSearchParams(window.location.hash.slice(1)).get("email");
    if (!prefill) return;
    setEmail(prefill.slice(0, 254));
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [mode]);

  async function handleSignOut() {
    const token = session?.token;
    setSession(null);
    setError(null);
    if (token) await logout(token); // clears localStorage even if the POST fails
  }

  /** Public sign-up, step 1: email the code, then ask for it. */
  async function sendSignupCode(again = false) {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);
    setResent(false);
    try {
      await requestEmailSignupCode(email.trim());
      setEmailCode("");
      setStep("verify");
      setResent(again);
      track(again ? "auth-signup-code-resent" : "auth-signup-code-requested");
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busyRef.current) return;
    if (mode === "invite" && step === "code") {
      await verifyCode(code);
      return;
    }
    // The server enforces password bounds in BYTES (bcrypt's 72-byte limit),
    // so measure UTF-8 bytes, not UTF-16 units. maxLength stays as a soft cap.
    const passwordBytes = new TextEncoder().encode(password).length;
    if (mode === "invite" && (passwordBytes < 8 || passwordBytes > 72)) {
      setError(t("errPasswordLength"));
      return;
    }
    if (mode === "signup" && (passwordBytes < 8 || passwordBytes > 72)) {
      setError(t("errPasswordLength"));
      return;
    }
    if (mode === "signup" && step === "account") {
      await sendSignupCode();
      return;
    }
    if (mode === "signup") {
      await finish(verifyEmailSignup(email.trim(), emailCode.trim(), password, ""), "auth-signup-email");
      return;
    }
    if (mode === "invite") {
      await finish(
        signupInvitation(email, password, "", code),
        "auth-invitation-redeemed",
      );
    } else {
      await finish(loginEmail(email, password), "auth-signin-email");
    }
  }

  useEffect(() => {
    if (mode !== "invite") return;
    const invitation = new URLSearchParams(window.location.hash.slice(1));
    // A code the hosting page already holds comes first; the fragment is the invite link's.
    const linkedCode = initialCode?.trim() || invitation.get("code") || "";
    if (linkedCode) setCode(linkedCode);
    if (invitation.get("email")) setEmail(invitation.get("email") || "");
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    // A link that carries the code skips straight to the account form when it is valid.
    if (linkedCode) void verifyCode(linkedCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Consume a persisted session: a returning signed-in visitor sees the
  // success panel instead of a blank form. loadSession() drops expired ones.
  useEffect(() => {
    const s = loadSession();
    if (s) {
      setSession(s);
      onAuthenticated?.(s);
    }
  }, [onAuthenticated]);

  // Google Identity Services — on the sign-in page, and on the invite page once the code is valid.
  const googleVisible = mode === "signin" || step === "account";
  useEffect(() => {
    if (!googleVisible || !GOOGLE_CLIENT_ID) return;

    let cancelled = false;
    let renderTimeout: number | undefined;

    const unavailable = () => {
      if (!cancelled) setGoogleButtonState("unavailable");
    };

    if (isUnsupportedIOSWebView()) {
      unavailable();
      return () => {
        cancelled = true;
      };
    }

    setGoogleButtonState("loading");
    renderTimeout = window.setTimeout(unavailable, GSI_RENDER_TIMEOUT_MS);

    const init = () => {
      const gsi = window.google?.accounts?.id;
      const parent = googleRef.current;
      if (cancelled || !gsi || !parent) return;
      try {
        gsi.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (busyRef.current) return;
            const invitationCode = mode === "invite" ? codeRef.current.trim() : undefined;
            void finish(
              loginGoogle(response.credential, invitationCode),
              mode === "invite" ? "auth-invitation-google" : "auth-google",
              "google",
            );
          },
        });
        parent.innerHTML = "";
        gsi.renderButton(parent, {
          theme: "filled_black",
          size: "large",
          shape: "rectangular",
          text: "signin_with",
          logo_alignment: "left",
          // Without this Google follows the browser's language, not the page's.
          locale,
          width: Math.min(356, Math.max(200, parent.clientWidth || 356)),
        });

        if (parent.childElementCount > 0) {
          window.clearTimeout(renderTimeout);
          setGoogleButtonState("ready");
        } else {
          unavailable();
        }
      } catch {
        unavailable();
      }
    };

    if (window.google?.accounts?.id) {
      init();
      return () => {
        cancelled = true;
        window.clearTimeout(renderTimeout);
      };
    }

    let script = document.getElementById(GSI_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = GSI_SCRIPT_ID;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", init);
    script.addEventListener("error", unavailable);
    return () => {
      cancelled = true;
      window.clearTimeout(renderTimeout);
      script?.removeEventListener("load", init);
      script?.removeEventListener("error", unavailable);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, googleVisible, locale]);

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: AUTH_PAGE_CSS,
        }}
      />

      <main className="auth-page">
        {contained ? (
          <span aria-label="Toone" className="auth-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/brand/toone-mark.svg" alt="" />
            <span className="wm">toone</span>
          </span>
        ) : (
          <Link href="/" aria-label="Toone" className="auth-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/brand/toone-mark.svg" alt="" />
            <span className="wm">toone</span>
          </Link>
        )}

        {mode === "invite" && !session && (isLaunchCode ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="auth-kitty" src="/assets/launch/ph-kitty.png" alt="" width={84} height={84} />
        ) : <AccessAvatar />)}
        {isAppSumoCode && <p className="auth-campaign">{t("appsumoBadge")}</p>}
        <h1 className="auth-title">
          {mode === "invite"
            ? step === "code"
              ? t("inviteCodeTitle")
              : step === "handle"
                ? t("handleTitle")
                : isLaunchCode
                  ? t("launchAccountTitle")
                  : isAppSumoCode
                    ? t("appsumoAccountTitle")
                    : t("inviteAccountTitle")
            : mode === "signup"
              ? step === "handle" ? t("handleTitle") : step === "verify" ? t("signupVerifyTitle") : t("signupTitle")
              : heading?.title ?? t("signinTitle")}
        </h1>
        <p className="auth-sub">
          {mode === "invite"
            ? step === "code"
              ? t("inviteCodeSub")
              : step === "handle"
                ? t("handleSub")
                : isLaunchCode
                  ? t("launchAccountSub")
                  : isAppSumoCode && benefit?.kind === "pro_lifetime"
                    ? t("appsumoAccountSub")
                    : preview?.shared && preview.label
                    ? t("inviteAccountSubLabel", { label: preview.label })
                    : t("inviteAccountSub")
            : mode === "signup"
              ? step === "handle" ? t("handleSub") : step === "verify" ? t("signupVerifySub", { email: email.trim() }) : t("signupOpenSub")
              : heading?.sub ?? t("signinSub")}
        </p>
        {mode === "invite" && step === "account" && benefit && (() => {
          const copy = benefitCopy(benefit);
          const name = "values" in copy ? accountCopy(`redeem.${copy.key}`, copy.values) : accountCopy(`redeem.${copy.key}`);
          // A shared code's benefit waits for a confirmed address after an email and password signup.
          const key = preview?.shared ? "invite.benefitShared" : "invite.benefit";
          return <p className="auth-benefit" data-benefit={benefit.kind}>{accountCopy(key, { benefit: name })}</p>;
        })()}

        <div className="auth-card">
          {creating && step === "handle" && session ? (
            <>
              <form onSubmit={submitHandle} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <label className="auth-handle">
                  <span className="at" aria-hidden="true">@</span>
                  <input
                    type="text"
                    aria-label={t("handleTitle")}
                    placeholder={t("handlePh")}
                    value={handle}
                    onChange={(event) => setHandle(event.target.value.replace(/^@/, ""))}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={21}
                    required
                    autoFocus
                  />
                </label>
                <button className="auth-submit" type="submit" disabled={loading}>
                  {loading ? "…" : t("handleBtn")}
                </button>
              </form>
              {error && <p className="auth-error">{error}</p>}
              <div style={{ textAlign: "center" }}>
                <Link className="auth-signout" href="/downloads" style={{ marginTop: 4, textDecoration: "none" }}>
                  {t("handleSkip")}
                </Link>
              </div>
            </>
          ) : session ? (
            <div className="auth-success">
              <p className="who">
                {t("successTitle", { email: session.user.email })}
              </p>
              <p className="note">{t("successNote")}</p>
              <Link
                className="auth-dl"
                href="/downloads"
                data-umami-event="open-download-chooser"
                data-umami-event-placement="auth-success"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                </svg>
                {t("downloadMac")}
              </Link>
              <div>
                <WindowsBetaLink className="auth-windows" placement="auth-success">
                  {landingCopy("alsoWindows")}
                </WindowsBetaLink>
              </div>
              <div>
                <Link className="auth-signout" href="/account">{accountCopy("links.account")}</Link>
              </div>
              <div>
                <InvitationAdminLink token={session.token} className="auth-signout" />
              </div>
              <div>
                <button
                  className="auth-signout"
                  type="button"
                  onClick={() => void handleSignOut()}
                >
                  {t("signOut")}
                </button>
              </div>
            </div>
          ) : (
            <>
              {googleVisible && <>
              {GOOGLE_CLIENT_ID ? (
                <>
                  <div
                    className="auth-gsi"
                    ref={googleRef}
                    hidden={googleButtonState === "unavailable"}
                    aria-busy={googleButtonState === "loading"}
                    aria-label={
                      googleButtonState === "loading"
                        ? t("googleLoading")
                        : undefined
                    }
                  />
                  {googleButtonState === "unavailable" && (
                    <p className="auth-google-unavailable" role="status">
                      {t("googleBrowserRequired")}
                    </p>
                  )}
                </>
              ) : contained ? null : (
                <button
                  className="auth-google-soon"
                  type="button"
                  aria-disabled="true"
                >
                  <svg viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  {t("googleBtn")}
                  <span className="soon">{t("soon")}</span>
                </button>
              )}

              <AppleSignInButton
                config={appleConfig}
                locale={locale}
                label={creating ? t("appleContinue") : t("appleSignIn")}
                unavailableLabel={t("appleUnavailable")}
                disabled={loading}
                onCredential={signInWithApple}
                onFailure={() => setError(t("appleFailed"))}
              />

              {/* Contained, with neither provider live, there is nothing to put "or" between. */}
              {(!contained || GOOGLE_CLIENT_ID || appleConfig) && <div className="auth-or">{t("or")}</div>}

              </>}
              <form
                onSubmit={handleSubmit}
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                {mode === "invite" && step === "code" && <input className="auth-input" type="text"
                  aria-label={t("inviteCode")} placeholder={t("inviteCode")}
                  value={code} onChange={(event) => setCode(event.target.value)}
                  autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={80} required autoFocus />}
                {mode === "signup" && step === "verify" && <input className="auth-input" type="text"
                  inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code"
                  aria-label={t("signupCodeLabel")} placeholder={t("signupCodeLabel")}
                  value={emailCode} onChange={(event) => setEmailCode(event.target.value)}
                  maxLength={6} required autoFocus />}
                {step === "account" && <input
                  className="auth-input"
                  type="email"
                  aria-label={t("emailPh")}
                  autoComplete="email"
                  placeholder={t("emailPh")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />}
                {step === "account" && <input
                  className="auth-input"
                  type={showPassword ? "text" : "password"}
                  aria-label={t("passwordPh")}
                  autoComplete={
                    creating ? "new-password" : "current-password"
                  }
                  placeholder={t("passwordPh")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={creating ? 8 : undefined}
                  maxLength={72}
                />}
                {step === "account" && (
                  <button className="auth-signout" type="button" onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? t("reset.hide") : t("reset.show")}
                  </button>
                )}
                <button className="auth-submit" type="submit" disabled={loading}>
                  {loading
                    ? "…"
                    : mode === "invite"
                      ? step === "code" ? t("inviteCodeContinue") : t("signupBtn")
                      : mode === "signup"
                        ? step === "verify" ? t("signupCreateBtn") : t("inviteCodeContinue")
                        : t("signinBtn")}
                </button>
              </form>

              {error && <p className="auth-error">{error}</p>}
              {!creating && step === "account" && !contained && (
                <p style={{ textAlign: "center", margin: "6px 0 0" }}>
                  <Link className="auth-signout" href={`/reset-password${email ? `#email=${encodeURIComponent(email)}` : ""}`}>
                    {t("forgotPassword")}
                  </Link>
                </p>
              )}
              {mode === "signup" && step === "verify" && (
                <div style={{ textAlign: "center" }}>
                  {resent && <p className="auth-sub" role="status" style={{ margin: "4px 0" }}>{t("signupResent")}</p>}
                  <button className="auth-signout" type="button" disabled={loading} onClick={() => void sendSignupCode(true)} style={{ marginTop: 4 }}>
                    {t("signupResend")}
                  </button>
                  {" · "}
                  <button className="auth-signout" type="button" disabled={loading}
                    onClick={() => { setError(null); setResent(false); setStep("account"); }} style={{ marginTop: 4 }}>
                    {t("signupChangeEmail")}
                  </button>
                </div>
              )}
              {mode === "invite" && step === "account" && (
                <div style={{ textAlign: "center" }}>
                  <button className="auth-signout" type="button" onClick={changeCode} style={{ marginTop: 4 }}>
                    {t("inviteChangeCode")}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {!session && !contained && (
          <p className="auth-switch">
            {onSwitchMode ? (
              mode === "invite" ? (
                <>
                  {t("haveAccount")}{" "}
                  <button type="button" onClick={onSwitchMode}>{t("signinLink")}</button>
                </>
              ) : (
                <>
                  {t("redeemNoAccount")}{" "}
                  <button type="button" onClick={onSwitchMode}>{t("redeemCreateAccount")}</button>
                </>
              )
            ) : mode === "invite" ? (
              <>
                {step === "code" && (
                  <>
                    {t("noCode")}{" "}
                    <Link
                      href="/create-account"
                      data-umami-event="create-account"
                      data-umami-event-placement="invite"
                    >
                      {t("createAccountLink")}
                    </Link>
                    <br />
                  </>
                )}
                {t("haveAccount")} <Link href="/signin">{t("signinLink")}</Link>
              </>
            ) : mode === "signup" ? (
              <>
                {t("haveAccount")} <Link href="/signin">{t("signinLink")}</Link>
              </>
            ) : (
              <>
                {t("newHere")} <Link href="/create-account">{t("createAccountLink")}</Link>
              </>
            )}
          </p>
        )}
      </main>
    </>
  );
}

/** Shared by the sign-in family of pages (AuthPage, ResetPasswordPage). */
export const AUTH_PAGE_CSS = `
            .auth-page {
              min-height: 100svh; background: #141413;
              display: flex; flex-direction: column; align-items: center;
              justify-content: center; padding: 48px 20px 64px;
            }
            .auth-brand {
              display: inline-flex; align-items: center; gap: 10px;
              text-decoration: none; margin-bottom: 34px;
            }
            .auth-brand img { width: 30px; height: 30px; display: block; }
            .auth-brand .wm {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; letter-spacing: -0.03em; text-transform: lowercase;
              color: rgba(255,255,255,0.92); font-size: 20px;
            }
            .auth-title {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; letter-spacing: -0.02em; line-height: 1.1;
              color: rgba(255,255,255,0.95); font-size: 27px;
              margin-bottom: 8px; text-align: center; text-wrap: balance;
            }
            .auth-sub {
              color: rgba(255,255,255,0.55); font-size: 15px;
              margin-bottom: 26px; text-align: center; max-width: 34ch;
            }
            .auth-kitty { width: 84px; height: 84px; border-radius: 22px; margin-bottom: 18px; display: block; }
            .auth-campaign {
              margin: 0 0 12px; padding: 3px 10px; border-radius: 999px;
              border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.05);
              color: rgba(255,255,255,0.86); font-size: 11px; font-weight: 600;
              letter-spacing: 0.08em; text-transform: uppercase;
            }
            .auth-benefit {
              margin: -12px 0 22px; padding: 8px 14px; border-radius: 999px;
              border: 1px solid rgba(201,193,238,0.28); background: rgba(201,193,238,0.08);
              color: rgba(226,221,250,0.92); font-size: 13.5px; text-align: center; max-width: 40ch;
            }
            .auth-card {
              width: 100%; max-width: 400px;
              border: 1px solid rgba(255,255,255,0.11); border-radius: 16px;
              background: rgba(255,255,255,0.03);
              padding: 22px; display: flex; flex-direction: column; gap: 12px;
            }
            .auth-gsi { display: flex; justify-content: center; min-height: 40px; }
            /* Google draws its own button (an iframe); we can only round it to the card's radius. */
            .auth-gsi > div { color-scheme: light; border-radius: 10px; overflow: hidden; }
            .auth-gsi[aria-busy="true"]::after {
              content: ""; width: 18px; height: 18px; margin: auto;
              border: 2px solid rgba(255,255,255,0.2);
              border-top-color: rgba(255,255,255,0.72); border-radius: 50%;
              animation: auth-spin 0.8s linear infinite;
            }
            @keyframes auth-spin { to { transform: rotate(360deg); } }
            .auth-google-unavailable {
              min-height: 40px; padding: 11px 14px; border-radius: 10px;
              border: 1px solid rgba(255,255,255,0.13);
              background: rgba(255,255,255,0.04); color: rgba(255,255,255,0.72);
              font-size: 12.5px; line-height: 1.45; text-align: center;
            }
            .auth-google-soon {
              display: flex; align-items: center; justify-content: center; gap: 10px;
              width: 100%; padding: 12px; border-radius: 10px;
              border: 1px solid rgba(255,255,255,0.15); background: transparent;
              color: rgba(255,255,255,0.85); font-size: 14px; font-weight: 500;
              cursor: default; position: relative;
            }
            .auth-google-soon svg { width: 17px; height: 17px; }
            .auth-google-soon .soon {
              position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
              font-size: 9px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase;
              color: rgba(255,255,255,0.45); border: 1px solid rgba(255,255,255,0.16);
              border-radius: 999px; padding: 2px 8px;
            }
            /* Our own Sign in with Apple face, in the card's language: the
               inputs' radius and hairline, Apple logo + title. */
            .auth-apple {
              display: flex; align-items: center; justify-content: center; gap: 9px;
              width: 100%; min-height: 44px; padding: 11px 14px; border-radius: 10px;
              border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.05);
              color: rgba(255,255,255,0.92); cursor: pointer;
              font-size: 14.5px; font-weight: 500; letter-spacing: -0.005em;
              transition: background-color 0.15s ease, border-color 0.15s ease;
            }
            .auth-apple svg { width: 16px; height: 16px; margin-top: -2px; flex: none; }
            .auth-apple:hover:not(:disabled) { background: rgba(255,255,255,0.09); border-color: rgba(255,255,255,0.26); }
            .auth-apple:focus-visible { outline: 2px solid rgba(255,255,255,0.8); outline-offset: 2px; }
            .auth-apple:disabled { opacity: 0.6; cursor: default; }
            .auth-apple[aria-busy="true"] { cursor: progress; }
            .auth-or {
              text-align: center; color: rgba(255,255,255,0.65);
              font-size: 10.5px; letter-spacing: 0.14em; text-transform: uppercase;
            }
            .auth-input {
              width: 100%; padding: 12px 14px; border-radius: 10px;
              border: 1px solid rgba(255,255,255,0.13);
              background: rgba(255,255,255,0.05); color: rgba(255,255,255,0.92);
              font-size: 14px; outline: none;
            }
            .auth-input::placeholder { color: rgba(255,255,255,0.62); }
            .auth-input:focus { border-color: rgba(255,255,255,0.35); }
            .auth-submit {
              width: 100%; padding: 12px; border-radius: 10px; border: none;
              background: #f0ede6; color: #1d1c19; cursor: pointer;
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; font-size: 14.5px; letter-spacing: -0.01em;
              transition: transform 0.15s ease;
            }
            .auth-submit:hover { transform: scale(1.015); }
            .auth-submit:disabled { opacity: 0.6; transform: none; cursor: default; }
            .auth-error {
              color: rgba(255,138,122,0.95); font-size: 12.5px;
              text-align: center; margin: 0;
            }
            .auth-switch {
              color: rgba(255,255,255,0.65); font-size: 13.5px;
              text-align: center; margin-top: 20px;
            }
            .auth-switch a { color: rgba(255,255,255,0.88); text-decoration: none; }
            .auth-switch a:hover { text-decoration: underline; }
            .auth-switch button {
              background: none; border: none; padding: 0; cursor: pointer;
              font: inherit; color: rgba(255,255,255,0.88);
            }
            .auth-switch button:hover { text-decoration: underline; }

            .auth-success { text-align: center; padding: 10px 0 4px; }
            .auth-success .who {
              color: rgba(255,255,255,0.9); font-size: 15px; line-height: 1.5;
              margin-bottom: 6px; overflow-wrap: anywhere;
            }
            .auth-success .note {
              color: rgba(255,255,255,0.65); font-size: 13px; margin-bottom: 18px;
            }
            .auth-dl {
              display: inline-flex; align-items: center; justify-content: center; gap: 9px;
              width: 100%; padding: 12px; border-radius: 10px; border: none;
              background: #f0ede6; color: #1d1c19; text-decoration: none;
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; font-size: 14.5px; letter-spacing: -0.01em;
              transition: transform 0.15s ease;
            }
            .auth-dl:hover { transform: scale(1.015); }
            .auth-dl svg { width: 17px; height: 17px; fill: currentColor; }
            .auth-windows {
              display: inline-flex; align-items: center; gap: 6px; margin-top: 12px;
              color: rgba(255,255,255,0.72); font-size: 12.5px; text-underline-offset: 3px;
            }
            .auth-windows:hover { color: #fff; }
            .auth-windows svg { width: 11px; height: 11px; }
            .auth-windows[data-windows-visitor] { color: rgba(255,255,255,0.94); font-weight: 600; }
            .auth-signout {
              display: inline-block; margin-top: 16px;
              background: none; border: none; padding: 0; cursor: pointer;
              color: rgba(255,255,255,0.65); font-size: 12.5px;
            }
            .auth-signout:hover { color: rgba(255,255,255,0.75); text-decoration: underline; }

            .auth-handle {
              display: flex; align-items: center; gap: 2px;
              padding: 6px 16px; border-radius: 12px;
              border: 1px solid rgba(255,255,255,0.13); background: rgba(255,255,255,0.05);
            }
            .auth-handle:focus-within { border-color: rgba(255,255,255,0.35); }
            .auth-handle .at {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; font-size: 26px; letter-spacing: -0.02em;
              color: rgba(255,255,255,0.55);
            }
            .auth-handle input {
              flex: 1; min-width: 0; padding: 8px 4px; border: none; background: transparent; outline: none;
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-weight: 600; font-size: 26px; letter-spacing: -0.02em; color: rgba(255,255,255,0.95);
            }
            .auth-handle input::placeholder { color: rgba(255,255,255,0.32); font-weight: 500; }
          `;
