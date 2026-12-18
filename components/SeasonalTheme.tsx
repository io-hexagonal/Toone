import { Link } from "@/lib/navigation";
import { checkoutPromotionEnds } from "@/lib/billing/checkout-promo";
import { activeSeasonalTheme, type SeasonalTheme as Theme } from "@/lib/seasonal/themes";

/**
 * The landing's seasonal dress (lib/seasonal/themes.ts): a strip in the
 * audience bar's slot whose text scrolls from right to left, the theme's
 * colours on the page's dark fills, and its effect (snow) over the page.
 * Server-rendered, CSS-only animation. Renders nothing when no theme is on.
 *
 * The strip's track holds two identical halves and moves by -50%, so the
 * loop has no seam. Hover pauses it; reduced motion shows it still and
 * drops the effect.
 *
 * The colours are custom properties on <html>, read with the plain ink as
 * fallback (`var(--season-ink, #1d1c19)`) by the landing's own styles, so the
 * page is unchanged without a theme.
 *
 * The page is built ahead of time, so an inline script checks the clock
 * before paint: once the theme has ended it marks <html class="season-over">,
 * which hides the strip and the effect, drops the colours and brings the
 * Personal / Business bar back. No rebuild needed when the theme ends.
 */

/** Strip height; the site header moves down to sit right under it. */
const BAR_HEIGHT = 46;
/** The light hero's colour, for the browser toolbar once the strip is gone. */
const PLAIN_THEME_COLOR = "#f9f8f5";

/** When the theme retires, in epoch milliseconds; 0 for a theme with no end. */
function themeEnds(theme: Theme): number {
  const ends = theme.promotion ? checkoutPromotionEnds(theme.promotion) : theme.ends ? new Date(theme.ends) : null;
  return ends?.getTime() ?? 0;
}

function Half({ theme, hidden }: { theme: Theme; hidden?: boolean }) {
  // Repeat the item set so one half is wider than a large screen.
  const run = [...theme.strip, ...theme.strip, ...theme.strip];
  return (
    <div className="season-half" aria-hidden={hidden ? "true" : undefined}>
      {run.map((item, i) => (
        <span className="season-item" key={i}>
          <span className={item.hot ? "season-text season-hot" : "season-text"}>{item.text}</span>
          <span className="season-sep" aria-hidden="true">✦</span>
        </span>
      ))}
    </div>
  );
}

/** A small fixed pseudo-random sequence: the same flakes on the server and in every build. */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const FLAKES = 26;

/** Light snowfall over the whole viewport; it never takes a click. */
function Snow() {
  const next = sequence(20261225);
  const flakes = Array.from({ length: FLAKES }, (_, i) => {
    const size = 3 + next() * 4.5;
    const duration = 12 + next() * 13;
    return {
      key: i,
      style: {
        left: `${(next() * 100).toFixed(2)}%`,
        width: `${size.toFixed(1)}px`,
        height: `${size.toFixed(1)}px`,
        opacity: Number((0.55 + next() * 0.4).toFixed(2)),
        animationDuration: `${duration.toFixed(1)}s`,
        // Negative: the fall is already under way when the page opens.
        animationDelay: `${(-next() * duration).toFixed(1)}s`,
        "--season-drift": `${((next() - 0.5) * 90).toFixed(0)}px`,
      } as React.CSSProperties,
    };
  });
  return (
    <div className="season-snow" aria-hidden="true">
      {flakes.map((flake) => (
        <span className="season-flake" key={flake.key} style={flake.style} />
      ))}
    </div>
  );
}

export default function SeasonalTheme() {
  const theme = activeSeasonalTheme();
  if (!theme) return null;
  const { palette } = theme;
  const [edgeDark, edgeMid, edgeLight] = palette.buttonEdge;
  const endsAt = themeEnds(theme);

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            html:not(.season-over) {
              --hl-above: ${BAR_HEIGHT}px;
              --season-ink: ${palette.ink};
              --season-surface: ${palette.surface};
              --season-on-ink: ${palette.onInk};
              --holo-base: ${palette.button};
              --holo-edge: linear-gradient(100deg, ${edgeDark} 0%, ${edgeMid} 50%, ${edgeLight} 62%, ${edgeMid} 82%, ${edgeDark} 100%);
            }
            html:not(.season-over) .landing-audience-bar { display: none; }
            html.season-over .season-bar, html.season-over .season-snow { display: none; }
            .season-bar {
              position: relative; z-index: 51; display: block;
              height: ${BAR_HEIGHT}px; overflow: hidden;
              background: ${palette.ink}; color: ${palette.onInk}; text-decoration: none;
            }
            .season-track {
              display: flex; width: max-content; height: 100%;
              animation: season-scroll 60s linear infinite;
            }
            .season-bar:hover .season-track, .season-bar:focus-visible .season-track { animation-play-state: paused; }
            .season-bar:focus-visible { outline: 2px solid ${palette.onInk}; outline-offset: -2px; }
            .season-half { display: flex; align-items: center; height: 100%; }
            .season-item { display: inline-flex; align-items: center; white-space: nowrap; }
            .season-text {
              font-size: 12.5px; font-weight: 600; letter-spacing: 0.14em;
              text-transform: uppercase; line-height: 1;
            }
            .season-hot {
              display: inline-flex; align-items: center;
              padding: 7px 14px; border-radius: 999px;
              background: ${palette.onInk}; color: ${palette.ink};
              font-size: 14px; font-weight: 800; letter-spacing: 0.1em;
            }
            .season-sep { margin: 0 22px; font-size: 9px; opacity: 0.55; }
            /* The header is fixed at top: 36px for the old 36px bar; sit it under this taller strip. */
            html:not(.season-over) .hdr2:not([data-scrolled="true"]) { top: ${BAR_HEIGHT}px; }
            @keyframes season-scroll {
              from { transform: translateX(0); }
              to { transform: translateX(-50%); }
            }

            /* Snow: white flakes with a faint edge, so they read on the cream page as well as on the red. */
            .season-snow {
              position: fixed; inset: 0; z-index: 60; overflow: hidden; pointer-events: none;
            }
            .season-flake {
              position: absolute; top: -12px; border-radius: 50%; background: #fff;
              box-shadow: 0 0 0 0.5px rgba(29,28,25,0.1), 0 1px 3px rgba(29,28,25,0.22);
              animation: season-fall linear infinite; will-change: transform;
            }
            @keyframes season-fall {
              0% { transform: translate3d(0, -4vh, 0); }
              50% { transform: translate3d(var(--season-drift, 0px), 52vh, 0); }
              100% { transform: translate3d(calc(var(--season-drift, 0px) * -0.4), 108vh, 0); }
            }
            @media (prefers-reduced-motion: reduce) {
              .season-track { animation: none; }
              .season-snow { display: none; }
            }
          `,
        }}
      />
      {endsAt > 0 && (
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(Date.now()>${endsAt}){document.documentElement.classList.add("season-over");document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content","${PLAIN_THEME_COLOR}")})}}catch(e){}`,
          }}
        />
      )}
      <Link href={theme.href} className="season-bar" data-season={theme.id} aria-label={`${theme.label}, see pricing`}>
        <div className="season-track">
          <Half theme={theme} />
          <Half theme={theme} hidden />
        </div>
      </Link>
      {theme.effect === "snow" && <Snow />}
    </>
  );
}

/** The browser toolbar's colour for the landing: the active theme's, else the light hero's. */
export function seasonalThemeColor(): string {
  return activeSeasonalTheme()?.palette.themeColor ?? PLAIN_THEME_COLOR;
}
