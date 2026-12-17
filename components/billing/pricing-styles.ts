/** Styles of the plan cards, shared by the pricing page and the paid-entry download page. */
export const PRICING_CSS = `
            .pricing-page {
              min-height: 100vh; max-width: 1040px; margin: 0 auto;
              padding: var(--site-hero-top) 24px 120px; color: rgba(255,255,255,0.94);
            }
            .pricing-head { text-align: center; margin: 0 auto 48px; max-width: 700px; }
            .pricing-eyebrow {
              color: rgba(255,255,255,0.34); font-size: 11px; font-weight: 650;
              letter-spacing: 0.18em; text-transform: uppercase; margin-bottom: 16px;
            }
            .pricing-head h1, .pricing-page h2#creator-ideas {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-size: clamp(36px, 5vw, 56px); line-height: 1.04;
              letter-spacing: -0.035em; margin: 0 0 16px; text-wrap: balance;
            }
            .pricing-head-outline {
              -webkit-text-stroke: 1px #f0ede6;
              -webkit-text-fill-color: transparent;
            }
            @media (forced-colors: active) {
              .pricing-head-outline { -webkit-text-fill-color: currentColor; -webkit-text-stroke: 0; }
            }
            .pricing-includes {
              display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 22px;
              list-style: none; padding: 0; margin: 0 auto 40px; max-width: 820px;
              color: rgba(255,255,255,0.7); font-size: 14px;
            }
            .pricing-includes li::before { content: "✓"; margin-right: 8px; color: rgba(174,219,255,0.9); }
            .pricing-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
            .pricing-card {
              position: relative; display: flex; flex-direction: column; min-height: 280px;
              border: 1px solid rgba(255,255,255,0.1); border-radius: 24px;
              background: rgba(255,255,255,0.035); padding: 30px;
            }
            .pricing-card.selected {
              border-color: rgba(174,219,255,0.36);
              background:
                radial-gradient(circle at 75% 5%, rgba(124,190,255,0.16), transparent 45%),
                rgba(255,255,255,0.045);
            }
            .pricing-badge {
              position: absolute; top: 18px; right: 18px; border-radius: 999px; padding: 5px 10px;
              background: rgba(206,232,255,0.14); color: rgba(206,232,255,0.92);
              font-size: 10px; font-weight: 650; letter-spacing: 0.11em; text-transform: uppercase;
            }
            /* The running offer: a cream pill in the site's own palette, with Product Hunt's mark as
               the only colour. It sits centred on the card's top edge so it never covers the plan name. */
            .pricing-badge--offer {
              top: 0; right: auto; left: 50%; transform: translate(-50%, -50%);
              display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
              background: #f0ede6; color: #1d1c19;
            }
            .pricing-badge--offer svg { flex: none; display: block; }
            .pricing-card h2 { font-size: 22px; letter-spacing: -0.02em; margin: 0 0 14px; }
            .pricing-price { margin: 0 0 10px; }
            .pricing-amount {
              font-family: var(--font-wordmark), system-ui, sans-serif;
              font-size: 38px; font-weight: 600; letter-spacing: -0.03em;
            }
            /* Always on its own line under the price, so no card wraps differently from its neighbour. */
            .pricing-per { display: block; margin-top: 4px; color: rgba(255,255,255,0.5); font-size: 14px; white-space: nowrap; }
            /* The price before the offer sits right beside the new one, on its baseline. */
            .pricing-before {
              color: rgba(255,255,255,0.5); margin-right: 1px;
              font-size: 19px; font-weight: 600; letter-spacing: -0.02em;
              text-decoration-thickness: 2px;
            }
            /* How much the price is under its struck-through reference: a small cream pill on the price's line. */
            .pricing-off {
              display: inline-block; vertical-align: 8px; padding: 4px 6px; border-radius: 999px;
              background: #f0ede6; color: #1d1c19; white-space: nowrap;
              font-size: 11px; font-weight: 700; letter-spacing: 0.02em;
            }
            /* The struck-through price, the price and the badge stay on one line in every card. */
            .pricing-price { white-space: nowrap; }
            /* When the offer ends: quiet, on the line the other cards use for "per month". */
            .pricing-was { margin: -4px 0 10px; color: rgba(255,255,255,0.5); font-size: 14px; }
            .pricing-desc { color: rgba(255,255,255,0.56); font-size: 15px; line-height: 1.55; margin: 0 0 26px; }
            .pricing-button {
              margin-top: auto; display: flex; justify-content: center; align-items: center; text-align: center;
              border-radius: 12px; padding: 14px 18px; border: 0;
              background: #f0ede6; color: #1d1c19; text-decoration: none;
              font: inherit; font-weight: 650; cursor: pointer; transition: transform 0.16s ease;
            }
            .pricing-button:hover { transform: translateY(-2px); }
            .pricing-button:disabled { cursor: default; opacity: .6; transform: none; }
            /* Blank while the session is read: as tall as one line of label plus the
               padding (14px top and bottom), so the card does not jump. 50px for
               browsers without the lh unit. */
            .pricing-button--pending { box-sizing: border-box; min-height: 50px; min-height: calc(28px + 1lh); }
            .pricing-owned {
              margin: auto 0 0; padding: 13px 16px; border-radius: 12px; text-align: center;
              border: 1px solid rgba(255,255,255,0.12); color: rgba(255,255,255,0.62); font-size: 14px;
            }
            .pricing-account, .pricing-notice, .pricing-soon, .pricing-error {
              max-width: 640px; margin: 28px auto 0; text-align: center; font-size: 14px; line-height: 1.6;
            }
            .pricing-account p { margin: 0 0 6px; color: rgba(255,255,255,0.8); }
            .pricing-notice {
              margin: 0 auto 28px; padding: 12px 16px; border-radius: 12px;
              background: rgba(255,255,255,0.06); color: rgba(255,255,255,0.82);
            }
            .pricing-soon {
              margin: 0 auto 32px; padding: 26px; border-radius: 20px;
              border: 1px solid rgba(255,255,255,.11); background: rgba(255,255,255,.035);
            }
            .pricing-soon h2 { margin: 0 0 8px; font-size: 22px; }
            .pricing-soon p { margin: 0; color: rgba(255,255,255,.56); }
            .pricing-error { color: rgba(255,138,122,.95); }
            .pricing-muted, .pricing-account .pricing-muted { color: rgba(255,255,255,0.5); }
            .pricing-link {
              background: none; border: 0; padding: 0; font: inherit; cursor: pointer;
              color: rgba(255,255,255,0.9); text-decoration: underline; text-underline-offset: 3px;
            }
            .pricing-terms {
              list-style: none; padding: 0; margin: 40px auto 0; max-width: 680px; text-align: center;
              color: rgba(255,255,255,0.48); font-size: 12.5px; line-height: 1.7;
            }
            .pricing-terms a { color: rgba(255,255,255,0.8); text-underline-offset: 3px; }
            /* Three narrow cards side by side: a smaller price keeps the struck-through price and the badge on its line. */
            @media (min-width: 861px) and (max-width: 1100px) {
              .pricing-grid:not(.pricing-grid--entry) .pricing-card { padding: 24px 20px; }
              .pricing-grid:not(.pricing-grid--entry) .pricing-amount { font-size: 28px; }
              .pricing-grid:not(.pricing-grid--entry) .pricing-before { font-size: 16px; }
            }
            @media (max-width: 860px) {
              .pricing-grid { grid-template-columns: 1fr; }
              .pricing-card { min-height: 0; }
            }

            /* Paid entry: the Free plan is shown, closed, beside the paid ones. */
            .pricing-grid--entry { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
            .pricing-card--free { position: relative; border-style: dashed; background: rgba(255,255,255,0.015); }
            /* sits on the dashed bottom edge, centred under the button */
            .pricing-free-tag {
              position: absolute; left: 50%; bottom: 0; transform: translate(-50%, 50%);
              padding: 5px 12px; border-radius: 999px; white-space: nowrap;
              background: #1c1c1c; border: 1px dashed rgba(255,255,255,0.22);
              color: rgba(255,255,255,0.66); font-size: 10.5px; font-weight: 650;
              letter-spacing: 0.12em; text-transform: uppercase;
            }
            .pricing-card--free h2, .pricing-card--free .pricing-desc { color: rgba(255,255,255,0.62); }
            .pricing-card--free .pricing-button { background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.6); }
            .download-wall .download-head h1 { text-wrap: balance; }
            .download-wall-sub { text-wrap: balance; }
            .download-wall-sub strong { color: rgba(255,255,255,0.92); font-weight: 600; }
            .pricing-fineprint {
              margin: var(--pricing-section-gap) auto 0; max-width: 760px; text-align: center;
              color: rgba(255,255,255,0.5); font-size: 12.5px; line-height: 1.7;
            }
            .pricing-plans { --pricing-section-gap: 36px; }
            .pricing-page .pricing-plans { --ideas-spacing: var(--pricing-section-gap); }
            .pricing-fineprint + .pricing-fineprint { margin-top: 0; }
            .pricing-fineprint p { margin: 0; text-wrap: balance; }
            .pricing-fineprint .pricing-stripe {
              display: inline-flex; align-items: center; gap: 7px; margin: 0 0 12px; padding: 5px 12px 5px 8px;
              border-radius: 999px; border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.04);
              color: rgba(255,255,255,0.78); font-size: 12.5px; font-weight: 550;
            }
            .pricing-page .pricing-fineprint .pricing-stripe { margin-bottom: 0; }
            .pricing-stripe img { display: block; border-radius: 4px; background: #fff; padding: 2px; box-sizing: border-box; }
            .pricing-fineprint a { color: rgba(255,255,255,0.82); text-underline-offset: 3px; }
            .pricing-fineprint .pricing-contract { margin-top: 6px; }
            .pricing-fineprint summary {
              display: inline-block; margin-top: 8px; cursor: pointer; list-style: none;
              color: rgba(255,255,255,0.72); text-decoration: underline; text-underline-offset: 3px;
            }
            .pricing-fineprint summary::-webkit-details-marker { display: none; }
            .pricing-fineprint summary:hover { color: #fff; }
            .pricing-fineprint .pricing-terms { margin-top: 14px; }
            .pricing-redeem { margin: 26px 0 0; text-align: center; color: rgba(255,255,255,0.62); font-size: 14px; }
            .pricing-redeem a { color: rgba(255,255,255,0.92); text-underline-offset: 3px; }
            /* Four cards side by side: the same smaller price, for the same reason. */
            @media (min-width: 1041px) {
              .pricing-grid--entry .pricing-card { padding: 24px 18px; }
              .pricing-grid--entry .pricing-amount { font-size: 24px; }
              .pricing-grid--entry .pricing-before { font-size: 14px; }
              .pricing-grid--entry .pricing-off { vertical-align: 4px; }
            }
            @media (max-width: 1040px) { .pricing-grid--entry { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
            @media (max-width: 860px) { .pricing-grid--entry { grid-template-columns: 1fr; } }
          `;
