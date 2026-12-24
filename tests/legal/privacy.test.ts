import { renderHtml, renderText } from "./render";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { createElement } from "react";
import {
  ANALYTICS_CHOICE_STORAGE_KEY,
  PRIVACY_CONTRACT_REQUEST_YEARS,
  PRIVACY_PAYMENT_RECORD_YEARS,
  PRIVACY_PURPOSES,
  PRIVACY_RECIPIENTS,
  PRIVACY_UPDATED_DATE,
  SESSION_STORAGE_KEY,
  privacyRecipients,
  privacyRetention,
} from "../../lib/legal/privacy";
import { TOONE_PRO_SELLERS, type TooneProSeller } from "../../lib/legal/seller";
import { SITE_SESSION_COOKIE } from "../../lib/site-session";
import { LOCALE_CHOICE_COOKIE } from "../../i18n/routing";
import { LOCALE_DISMISSED_KEY } from "../../lib/locale-preference";
import { TRADER_DETAILS_COMPLETE } from "../../lib/legal/trader";
import PrivacyContent from "../../app/[locale]/privacy/PrivacyContent";

const read = (path: string) => fs.readFileSync(path, "utf8");
const page = read("app/[locale]/privacy/page.tsx");
/** Renders as published (Legal notice live) unless `traderDetails` is false. */
const privacy = (seller: TooneProSeller | null, traderDetails = true) => renderText(createElement(PrivacyContent, { seller, traderDetails }));
const privacyHtml = (seller: TooneProSeller | null, traderDetails = true) => renderHtml(createElement(PrivacyContent, { seller, traderDetails }));
/** Who sells new purchases, as the API may say: either seller, or nothing (unreachable). */
const RENDERINGS: readonly (TooneProSeller | null)[] = [...TOONE_PRO_SELLERS, null];

test("Privacy page renders the seller model and the bumped date", () => {
  assert.match(page, /<PrivacyContent seller=\{seller\} \/>/);
  assert.match(page, /updated=\{PRIVACY_UPDATED_DATE\}/);
  assert.equal(PRIVACY_UPDATED_DATE, "December 24, 2026");
  for (const seller of RENDERINGS) {
    assert.doesNotMatch(privacy(seller), /Toone Pro \(Mac App Store\)\s*$/m, "Pro is no longer described as Store-only");
  }
});

test("every AI service of the Mac app is named, and where the Chinese ones are", () => {
  for (const seller of RENDERINGS) {
    const text = privacy(seller);
    assert.match(text, /Anthropic Claude, OpenAI Codex, Google Gemini and Pi/);
    assert.match(text, /DeepSeek, Moonshot \(Kimi\) or OpenRouter/);
    assert.match(text, /DeepSeek and Moonshot, the maker of Kimi, are\s+companies in China/);
  }
});

test("cookie and storage names match the code that sets them", () => {
  assert.equal(SITE_SESSION_COOKIE, "toone_site_session");
  assert.equal(LOCALE_CHOICE_COOKIE, "toone_locale");
  assert.equal(LOCALE_DISMISSED_KEY, "toone.locale.dismissed");
  assert.match(read("lib/privacy-choices.ts"), new RegExp(`STORAGE_KEY = "${ANALYTICS_CHOICE_STORAGE_KEY}"`));
  assert.ok(read("lib/api.ts").includes(`const SESSION_KEY = "${SESSION_STORAGE_KEY}"`));
  for (const seller of RENDERINGS) {
    const text = privacy(seller);
    for (const name of [
      "toone_site_session", "toone_locale", "toone.session", "toone-web-analytics-choice-v1", "toone.locale.dismissed",
      "toone.pro.order:", "toone.pro.checkout:", "toone.pro.checkout", "toone.pro.from", "toone.redeem.pending",
      "toone.connect.answered.", "__Host-toone_consent",
    ]) {
      assert.ok(text.includes(name), `${seller}: ${name}`);
    }
    assert.match(text, /Cookie, httpOnly/);
    assert.match(text, /at most 30 days/);
    assert.match(text, /trytoone\.com sets no Stripe cookies and loads no Stripe script/);
    assert.match(text, /checkout\.stripe\.com/);
    assert.match(text, /allowing it adds no cookie/);
    assert.match(text, /up to five items in your browser's local storage and up to four in its session storage/);
  }
});

test("purchase records in local storage are forgotten on sign-out", async () => {
  const { forgetPurchaseRecords, ORDER_REF_KEY_PREFIX, CHECKOUT_KEY_PREFIX } = await import("../../lib/billing/purchase-storage");
  assert.equal(ORDER_REF_KEY_PREFIX, "toone.pro.order:");
  assert.equal(CHECKOUT_KEY_PREFIX, "toone.pro.checkout:");
  const items = new Map([
    ["toone.pro.order:usr_1", "TOONE-ABCDEFGH"], ["toone.pro.checkout:usr_1", "cs_test_1"],
    ["toone.pro.order:usr_2", "TOONE-IJKLMNOP"], ["toone.session", "{}"], ["toone.locale.dismissed", "1"],
  ]);
  const store = {
    get length() { return items.size; },
    key: (i: number) => [...items.keys()][i] ?? null,
    removeItem: (key: string) => void items.delete(key),
  };
  forgetPurchaseRecords(store);
  assert.deepEqual([...items.keys()], ["toone.session", "toone.locale.dismissed"]);
  assert.match(read("lib/api.ts"), /export function clearSession\(\): void \{[\s\S]*?forgetPurchaseRecords\(\);[\s\S]*?\n\}/);
});

const LINK_PRIVACY = [
  /Purchases sold through Link These are sold through Stripe's Managed Payments service/,
  /the seller of the transaction is Sold through Link, LLC/,
  /never receives your full card number/,
  /billing country and address/,
  /IP address and country as evidence/,
  /subscription, checkout and invoice identifiers/,
  /Stripe processes this data for Toone as a service provider/,
  /independent controllers for their own purposes/,
  /Link sends your receipts and invoices/,
  /Link Privacy Policy/,
  /For a purchase sold through Link, Sold through Link, LLC is the seller of the transaction and decides, for its own purposes, how it uses your payment data/,
  /\(and, for a purchase sold through Link, under Link's policy\)/,
  /For a purchase sold through Link, Link keeps its own records of the transaction/,
  /For data that Stripe holds as an independent controller, and Link for a purchase sold through Link, you can also contact them directly/,
];
const TOONE_PRIVACY = [
  /Purchases sold by Toone For these, the seller is the trader named in the Legal notice, who is also the controller of the purchase data/,
  /Payments are processed by Stripe Payments Europe, Limited/,
  /Stripe Tax, Stripe's tax service/,
  /checked in VIES/,
  /For every accepted payment, Toone issues a Portuguese legal invoice, and a credit note for every refund of one/,
  /A payment refused because Toone Pro can't be sold yet to its billing country is refunded in full and gets neither/,
  /communicated to the Portuguese tax authority/,
  /Stripe processes payment data for Toone as a processor/,
  /For a purchase sold by Toone, the same trader is the seller and the controller of your purchase data/,
];

test("whoever sells new purchases, the policy describes both sellers and which purchases each concerns", () => {
  // Review #15: after a switch, Link stays disclosed for the purchases it sold, and the reverse.
  for (const seller of RENDERINGS) {
    const text = privacy(seller);
    for (const phrase of [...LINK_PRIVACY, ...TOONE_PRIVACY]) assert.match(text, phrase, `${seller}: ${phrase}`);
    const html = privacyHtml(seller);
    assert.ok(html.includes("https://stripe.com/privacy"), `${seller}`);
    assert.ok(html.includes("https://link.com/privacy"), `${seller}`);
    for (const id of ["seller-of-your-purchase", "sold-through-link", "sold-by-toone"]) assert.ok(html.includes(`id="${id}"`), `${seller}: #${id}`);
  }
  assert.match(privacy("managed_payments"), /What follows under each heading applies only to purchases sold that way\. New purchases are currently sold through Link\./);
  assert.match(privacy("direct"), /New purchases are currently sold by Toone\./);
  assert.doesNotMatch(privacy(null), /currently sold/);
  const source = read("app/[locale]/privacy/PrivacyContent.tsx");
  assert.doesNotMatch(source, /isManagedPayments|\bmanaged\b/, "no seller-dependent branch left in the policy");
});

test("recipients: every processor with its role and country; seller-specific ones say which purchases", () => {
  const rows = privacyRecipients();
  const ids = rows.map((row) => row.id);
  for (const id of ["vercel", "api-hosting", "stripe", "resend", "openai", "discord", "umami", "apple", "google", "github", "link", "tax-authority", "vies", "accountant"]) {
    assert.ok(ids.includes(id), id);
  }
  const purpose = (id: string) => rows.find((row) => row.id === id)?.purpose ?? "";
  assert.match(purpose("link"), /^For purchases sold through Link: sells Toone Pro on trytoone\.com/);
  for (const id of ["tax-authority", "vies", "accountant"]) assert.match(purpose(id), /^For purchases sold by Toone: [a-z]/, id);
  assert.doesNotMatch(purpose("stripe"), /^For purchases/);
  for (const row of PRIVACY_RECIPIENTS) {
    assert.ok(row.role.trim() && row.where.trim() && row.purpose.trim(), row.id);
  }
  for (const seller of RENDERINGS) {
    const text = privacy(seller);
    for (const phrase of [
      /Vercel Inc\. Processor/,
      /Stripe Payments Europe, Limited \(Stripe\) Processor for Toone's payments; independent controller/,
      /Sold through Link, LLC \(Link\) Seller of the transaction \(merchant of record\) and independent controller For purchases sold through Link/,
      /Autoridade Tributária e Aduaneira \(AT\), the Portuguese tax authority Public authority \(independent controller\) For purchases sold by Toone/,
      /Resend, Inc\. Processor/,
      /Umami analytics, self-hosted/,
      /Toone's server hosting provider Processor .* virtual private server[^|]*European Union/,
      /Google Independent controller Sign in with Google/,
      /Apple Independent controller Sign in with Apple/,
    ]) {
      assert.match(text, phrase, `${seller}: ${phrase}`);
    }
  }
});

test("purposes and legal bases table", () => {
  const bases = PRIVACY_PURPOSES.map((row) => row.basis).join(" ");
  for (const basis of ["6(1)(a)", "6(1)(b)", "6(1)(c)", "6(1)(f)"]) assert.ok(bases.includes(basis), basis);
  for (const seller of RENDERINGS) {
    const text = privacy(seller);
    assert.match(text, /Why we use your data, and on what legal basis/);
    assert.match(text, /Count visits and clicks on trytoone\.com Consent \(art\. 6\(1\)\(a\)\)/);
    assert.match(text, /Legal obligation \(art\. 6\(1\)\(c\)\): tax, accounting and consumer law/);
  }
});

test("retention table covers payments, invoices, consent, contract requests, codes and bonuses", () => {
  assert.equal(PRIVACY_PAYMENT_RECORD_YEARS, 10);
  assert.equal(PRIVACY_CONTRACT_REQUEST_YEARS, 3);
  for (const seller of RENDERINGS) {
    const rows = privacyRetention();
    const ids = rows.map((row) => row.id);
    for (const id of ["account", "payments", "invoices", "link-invoices", "consent", "contract-requests", "code-redemptions", "code-hash", "creation-bonuses"]) {
      assert.ok(ids.includes(id), `${seller}: ${id}`);
    }
    assert.equal(new Set(ids).size, ids.length, "unique ids");
    // Periods counsel or the accountant must confirm carry a flag, never shown on the page.
    for (const id of ["payments", "consent", "contract-requests", "code-hash"]) {
      assert.equal(rows.find((row) => row.id === id)?.confirm, true, `${seller}: ${id} is marked for confirmation`);
    }
    const text = privacy(seller);
    assert.match(text, /How long we keep data/);
    assert.match(text, /10 years after the end of the year of the payment/);
    assert.match(text, /Withdrawal and cancellation requests: .* 3 years after the request/);
    assert.match(text, /keyed hash of the email address that redeemed a code, without the address itself As long as the code exists, including after you delete your account\. So the same person cannot redeem the same code again with a new account/);
    assert.match(text, /Extra routine creations a code or Toone gave your account While your account exists\. Deleted with it/);
    assert.match(text, /which version of the text you saw As long as the payment record it belongs to/);
    assert.doesNotMatch(text, /\bconfirm: |to confirm|\bTODO\b/i);
  }
  for (const seller of RENDERINGS) {
    assert.match(privacy(seller), /Legal invoices and credit notes of purchases sold by Toone 10 years after the end of the year they were issued in/, `${seller}`);
    assert.match(privacy(seller), /Receipts and invoices of purchases sold through Link Link issues and keeps them/, `${seller}`);
  }
});

test("withdrawal and cancellation requests, codes and account deletion", () => {
  for (const seller of RENDERINGS) {
    const text = privacy(seller);
    for (const phrase of [
      /which version of that text you saw/,
      /Cancel contract here or Withdraw from contract here/,
      /for a cancellation, the type of termination, the reason you give for an extraordinary one and the end date you ask for/,
      /compared with your Toone account's address and with the one entered at checkout for that order/,
      /If they match a purchase, the request takes effect when it is received/,
      /keyed hash of the email address, never the address itself/,
      /When you check or redeem a code/,
      /keyed hash of the email address that redeemed it, without the address itself/,
      /deleting your account cancels it at Stripe straight away/,
      /If you paid for it less than 14 days before, it is refunded as for a withdrawal/,
      /Invoices and the records of your purchases and refunds are kept for as long as tax and accounting law requires\. They stay under your former account's ID, but your name and email address are erased from the account itself\. The Stripe customer record they point to, with the name, email address and billing address you gave at checkout, and its invoices stay at Stripe/,
      /Deleting your account does not cancel an Apple subscription/,
    ]) {
      assert.match(text, phrase, `${seller}: ${phrase}`);
    }
    // Deletion keeps payment rows under the former account's ID; the checkout email is never prefilled.
    assert.doesNotMatch(text, /no longer linked to your Toone account|confirmation link that works|filled in for you/, String(seller));
    assert.match(text, /stay under your former account's ID, without your name or email address/, `${seller}: retention table`);
  }
});

test("controller, transfers, rights, automated decisions, security, children, Store edition, changes", () => {
  for (const seller of RENDERINGS) {
    const html = privacyHtml(seller);
    const text = privacy(seller);
    for (const id of ["controller", "third-parties", "purposes", "transfers", "retention", "automated-decisions", "security", "children", "your-rights", "changes", "cookies", "toone-pro", "toone-pro-app-store"]) {
      assert.ok(html.includes(`id="${id}"`), `${seller}: #${id}`);
    }
    for (const phrase of [
      /Matheus Paranhos/,
      /hello@trytoone\.com/,
      /data protection officer/,
      /EU-U\.S\. Data Privacy Framework/,
      /Standard Contractual Clauses/,
      /Stripe screens every payment for fraud automatically/,
      /Toone itself makes no decision about you based solely on automated processing that has legal or similarly significant effects/,
      /Checkout and the billing portal are hosted by Stripe, so Toone never sees or stores your card number/,
      /Toone is not for anyone under 16/,
      /Toone \(Mac App Store\) has no Stripe checkout and no web purchase/,
      /Apple's standard End User License Agreement/,
      /Comissão Nacional de Proteção de Dados \(CNPD/,
      /announces it on this page and in the release notes before it applies/,
      /Sign in with Google/,
    ]) {
      assert.match(text, phrase, `${seller}: ${phrase}`);
    }
    assert.ok(html.includes("https://www.cnpd.pt"));
    assert.ok(html.includes('href="/en/legal-notice"'));
  }
});

test("Privacy follows TRADER_DETAILS_COMPLETE unless told otherwise", () => {
  for (const seller of RENDERINGS) {
    assert.equal(
      renderHtml(createElement(PrivacyContent, { seller })),
      privacyHtml(seller, TRADER_DETAILS_COMPLETE),
      String(seller),
    );
  }
});

test("while the trader details are incomplete the Privacy Policy never links or points to the Legal notice", () => {
  for (const seller of RENDERINGS) {
    const html = privacyHtml(seller, false);
    const text = privacy(seller, false);
    assert.ok(!html.includes("/legal-notice"), `${seller}: links the Legal notice`);
    assert.doesNotMatch(text, /Legal notice/, String(seller));
    assert.match(text, /can be reached at hello@trytoone\.com\. His address and tax number are available on request at the same email address\. Toone has not appointed/);
    assert.match(text, /Toone is published by Matheus Paranhos \(Hexagonal\.io\), Portugal\./);
  }
  for (const seller of RENDERINGS) {
    assert.match(
      privacy(seller, false),
      /For these, the seller is Toone's publisher, named under Who is responsible for your data, who is also the controller of the purchase data/,
      `${seller}`,
    );
    assert.ok(privacyHtml(seller, false).includes('href="#controller"'), `${seller}`);
    assert.match(privacy(seller, false), /the seller of the transaction is Sold through Link, LLC/, `${seller}`);
  }
});

test("Privacy: guest months from a web purchase wait out its withdrawal period plus a day", () => {
  for (const seller of RENDERINGS) {
    const text = privacy(seller);
    assert.match(text, /If you have bought Toone Pro, you can give someone a guest month/);
    assert.match(text, /For a purchase on the web, this becomes possible 15 days after the purchase, once its withdrawal period has passed, and not while a withdrawal from it is pending or after it has been withdrawn/);
  }
});
