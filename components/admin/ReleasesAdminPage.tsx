"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AuthPage from "@/components/AuthPage";
import { logout, type ToneSession } from "@/lib/api";
import { useStoredSession } from "@/lib/hooks/useStoredSession";
import { Link } from "@/lib/navigation";
import { archiveLink, archiveSize, listArchivedReleases, type ArchivedRelease } from "@/lib/releases";
import AdminNav from "./AdminNav";
import { accessOutcome } from "./access";
import shell from "@/components/InvitationAdminPage.module.css";
import styles from "./ReleasesAdmin.module.css";

const TITLES = { checking: "Account | Toone", authorized: "Releases | Toone", denied: "Page not found | Toone" };

function releaseDay(value: string) {
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

/** Signed-in gate, then the released versions. Strings are English-only, like the rest of the admin. */
export default function ReleasesAdminPage() {
  const { session, ready, setSession, endSession } = useStoredSession();
  if (!ready) return <main className={shell.page}><p role="status">Checking your account…</p></main>;
  if (!session) return <AuthPage mode="signin" onAuthenticated={setSession} />;
  return <Releases key={session.token} session={session} onSessionEnded={endSession} />;
}

function Releases({ session, onSessionEnded }: { session: ToneSession; onSessionEnded: () => void }) {
  const [releases, setReleases] = useState<ArchivedRelease[]>([]);
  const [access, setAccess] = useState<keyof typeof TITLES>("checking");
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const active = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const list = await listArchivedReleases(session.token);
      if (!active.current) return;
      setReleases(list); setAccess("authorized"); setError("");
    } catch (caught) {
      if (!active.current) return;
      const outcome = accessOutcome(caught);
      if (outcome === "session") onSessionEnded();
      else if (outcome === "denied") { setReleases([]); setAccess("denied"); }
      else setError("Could not load the releases. Please try again.");
    }
  }, [session.token, onSessionEnded]);

  useEffect(() => {
    active.current = true;
    void refresh();
    // The links to the archived pages expire: fetch new ones when the tab is used again.
    const again = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", again);
    return () => { active.current = false; document.removeEventListener("visibilitychange", again); };
  }, [refresh]);

  useEffect(() => { document.title = TITLES[access]; }, [access]);

  async function signOut() {
    setSigningOut(true);
    try { await logout(session.token); } catch { /* the session ends here either way */ }
    onSessionEnded();
  }

  if (access === "denied") {
    return (
      <main className={`${shell.page} ${shell.restricted}`}>
        <h1>Page not found</h1><p>This page doesn&apos;t exist, or your account can&apos;t open it.</p><Link href="/">Return to Toone</Link>
      </main>
    );
  }

  return (
    <main className={shell.page}>
      <div className={shell.container}>
        <header className={shell.header}>
          <Link href="/" className={shell.brand} aria-label="Toone">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/brand/toone-mark.svg" alt="" width={26} height={26} />toone
          </Link>
          <div className={shell.account}><span>{session.user.email}</span><button onClick={() => void signOut()} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button></div>
        </header>
        <AdminNav current="releases" />
        <div className={shell.title}><p className={shell.eyebrow}>Admin</p><h1>Releases</h1><p>What people saw of every released version: the pictures, What&apos;s New, the notes, the post and the email.</p></div>
        {error && <div className={shell.error} role="alert">{error} <button onClick={() => void refresh()}>Try again</button></div>}
        {access === "checking" && !error && <p role="status" className={styles.empty}>Loading the releases…</p>}
        {access === "authorized" && !releases.length && <p className={styles.empty}>No release is here yet. A version moves here from the release desk once it is out.</p>}
        <ul className={styles.grid}>
          {releases.map((release) => {
            const cover = archiveLink(release.cover_url);
            return (
              <li key={release.version}>
                <a className={styles.release} href={archiveLink(release.view_url) || undefined} target="_blank" rel="noreferrer">
                  {/* Served by the API behind an expiring link: the image optimizer must not keep a copy. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover ? <img className={styles.cover} src={cover} alt="" /> : <span className={styles.cover} />}
                  <h2>{release.title}</h2>
                  <p>Released {releaseDay(release.released_at)} · {archiveSize(release.byte_count)}</p>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
