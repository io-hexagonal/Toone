import type {
  RoutineCatalogEntry,
  BundleCatalogEntry,
  RoutinePublicDetail,
  BundlePublicDetail,
  ListingProfilePublic,
} from "./types";
import { openGraphLocale } from "@/i18n/open-graph";
import { localeRobots, localeVersions } from "@/i18n/indexing";
import { exploreRecordsIndexed } from "@/lib/page-indexing";

import { topicPagePath } from "./topicPages";
export type CatalogQuery = {
  type: "all" | "routines" | "bundles";
  query: string;
  tag: string;
  page: number;
  category?: string;
  topics?: string[];
  usefulFor?: string[];
};
export type CatalogItem =
  | { type: "routine"; entry: RoutineCatalogEntry }
  | { type: "bundle"; entry: BundleCatalogEntry };
export const SITE = "https://trytoone.com";
/** How-to guides for Explore. The how-to section is English-only, so every
    locale links to the /en pages directly instead of through a redirect. */
export const EXPLORE_GUIDES = {
  explore: "/en/how-to/features/explore",
  setup: "/en/how-to/getting-started/import-a-routine-from-explore",
  share: "/en/how-to/getting-started/share-a-routine-on-explore",
  routines: "/en/how-to/features/routines",
  routineGuide: "/en/ai-agent-routines",
} as const;
export function parseCatalogQuery(
  raw: Record<string, string | string[] | undefined>,
): CatalogQuery {
  const one = (key: string) =>
    typeof raw[key] === "string" ? (raw[key] as string) : "";
  const page = Number(one("page"));
  const type = one("type");
  const tag = one("tag");
  const many = (key: string) => [...new Set((Array.isArray(raw[key]) ? raw[key] : raw[key] ? [raw[key]] : []) as string[])];
  const category = Array.isArray(raw.category) ? [...new Set(raw.category)].join(",") : one("category");
  const topics = many("topic");
  const usefulFor = many("useful_for");
  return {
    type: type === "routines" || type === "bundles" ? type : "all",
    query: one("q").trim().slice(0, 128),
    tag: /^[a-z0-9-]{1,32}$/.test(tag) ? tag : "",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    ...(category ? { category } : {}),
    ...(topics.length ? { topics } : {}),
    ...(usefulFor.length ? { usefulFor } : {}),
  };
}
/**
 * A record's page. Records and bundles are English text, so every locale's
 * copy is one permanent redirect to `/en` (proxy.ts, A6), and links from any
 * locale point straight at the English URL (TECH-020).
 */
export function recordHref(type: "routine" | "bundle", slug: string): string {
  return `/en/explore/${type}s/${slug}`;
}
export function catalogHref(locale: string, query: CatalogQuery): string {
  const params = new URLSearchParams();
  if (query.type !== "all") params.set("type", query.type);
  if (query.query) params.set("q", query.query);
  if (query.tag) params.set("tag", query.tag);
  if (query.category) params.set("category", query.category);
  for (const topic of query.topics ?? []) params.append("topic", topic);
  for (const role of query.usefulFor ?? []) params.append("useful_for", role);
  if (query.page > 1) params.set("page", String(query.page));
  return `/${locale}/explore${params.size ? `?${params}` : ""}`;
}
export function deepLink(
  type: "routine" | "bundle",
  id: string,
  revision?: string,
): string | null {
  if (
    !(
      type === "routine" ? /^wfl_[a-z0-9]{8,32}$/ : /^wfb_[a-z0-9]{8,32}$/
    ).test(id)
  )
    return null;
  if (
    revision &&
    !(
      type === "routine" ? /^wfr_[a-z0-9]{8,32}$/ : /^wbr_[a-z0-9]{8,32}$/
    ).test(revision)
  )
    return null;
  return `toone://explore/${type}s/${id}${revision ? `?revision=${revision}` : ""}`;
}
type OpenEnvironment = {
  listen: (event: string, fn: () => void) => () => void;
  later: (fn: () => void, ms: number) => () => void;
  visible: () => boolean;
  navigate: (url: string) => void;
};
/** Losing focus/visibility is evidence of handoff. Never redirect on return. */
export function createOpenAttempt(
  env: OpenEnvironment,
  url: string,
  fallback: string,
): () => void {
  let finished = false;
  const cleanups: Array<() => void> = [];
  const cancel = () => {
    if (finished) return;
    finished = true;
    cleanups.forEach((fn) => fn());
  };
  cleanups.push(
    env.listen("visibilitychange", () => {
      if (!env.visible()) cancel();
    }),
    env.listen("pagehide", cancel),
    env.listen("blur", cancel),
  );
  cleanups.push(
    env.later(() => {
      if (finished) return;
      const visible = env.visible();
      cancel();
      if (visible) env.navigate(fallback);
    }, 1500),
  );
  try {
    env.navigate(url);
  } catch {
    cancel();
    env.navigate(fallback);
  }
  return cancel;
}
/**
 * Attribution carried from Explore to the access request: `from=explore` and
 * the record (`routine:wfl_…` / `bundle:wfb_…`). Anything else is dropped.
 */
const ATTRIBUTION_ITEM = /^(routine:wfl|bundle:wfb)_[a-z0-9]{8,32}$/;
export function accessAttribution(from: unknown, item: unknown): { from?: string; item?: string } {
  if (from !== "explore") return {};
  return typeof item === "string" && ATTRIBUTION_ITEM.test(item) ? { from, item } : { from };
}
export function requestAccessHref(locale: string, item?: string): string {
  const params = new URLSearchParams(accessAttribution("explore", item));
  return `/${locale}/create-account?${params}`;
}
export function safeMarkdownUrl(value: string): string {
  if (/^(https?:\/\/|mailto:)/i.test(value)) return value;
  if (/^(#[^\s]*|\/(?!\/)[^\\]*)$/.test(value)) return value;
  return "";
}
/**
 * Search snippets cut near 160 characters. Keep whole sentences that fit,
 * otherwise cut at a word boundary; the full summary stays on the page.
 */
export function metaDescription(text: string, limit = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
  let out = "";
  for (const sentence of sentences) {
    if ((out + sentence).trim().length > limit) break;
    out += sentence;
  }
  if (out.trim()) return out.trim();
  const cut = clean.slice(0, limit - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:\s]+$/, "")}…`;
}
/** Shared schema.org fields for approved Explore records. */
export function recordSchemaFields(detail: {
  author_name: string;
  author_official?: boolean;
  approved_at: string;
  updated_at?: string | null;
}) {
  // Toone-published records are authored by the organization node itself.
  const author: Record<string, string> | undefined = detail.author_official
    ? { "@id": `${SITE}/#organization` }
    : detail.author_name
      ? { "@type": "Person", name: detail.author_name }
      : undefined;
  // dateModified is the same date /sitemap-explore.xml gives the record as
  // lastmod (`updated_at`, falling back to `approved_at`), so the two never
  // disagree; datePublished is when the record was approved.
  const updated = detail.updated_at && Number.isFinite(Date.parse(detail.updated_at)) ? detail.updated_at : null;
  return {
    datePublished: detail.approved_at,
    dateModified: updated ?? detail.approved_at,
    ...(author ? { author } : {}),
    publisher: { "@id": `${SITE}/#organization` },
    isPartOf: { "@id": `${SITE}/#website` },
  };
}
export function exploreMetadata(
  locale: string,
  path: string,
  title: string,
  description: string,
  cover: string | null,
  options: { imageAlt?: string; indexable?: boolean } = {},
) {
  // TECH-021: every copy is its own canonical. A non-English copy is
  // `noindex, follow`; a canonical pointing at the English record as well
  // would send two conflicting signals. No hreflang: English is the only
  // indexed locale.
  const canonical = `${SITE}/${locale}${path}`;
  // Scrapers need a fetchable URL for og:image; the inline data-URL cover the
  // pre-contract server sends would only bloat the head (~250 KB twice).
  const url = cover && /^https?:\/\//.test(cover) ? cover : null;
  const image = url && options.imageAlt ? { url, alt: options.imageAlt } : url;
  description = metaDescription(description);
  return {
    title,
    description,
    alternates: { canonical },
    robots: localeRobots(locale, options.indexable !== false),
    // Explore content is English; the language links offer the English copy.
    other: localeVersions(path, ["en"]),
    openGraph: {
      type: "website" as const,
      url: canonical,
      title,
      description,
      siteName: "Toone",
      ...openGraphLocale(locale, []),
      images: image ? [image] : [`${SITE}/assets/og/toone-og.png`],
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
      images: image ? [image] : [`${SITE}/assets/og/toone-og.png`],
    },
  };
}
/**
 * CONTENT-022 (v1.7.0): an approved public record is indexable unless a
 * reviewer set `noindex`. The server applies that rule and sends the result as
 * `indexable`; a missing listing profile no longer blocks indexing. While
 * `exploreRecordsIndexed` is off, no record is.
 */
export function isExploreIndexable(detail: { indexable?: boolean }): boolean {
  return exploreRecordsIndexed() && detail.indexable !== false;
}
export function routineSchema(detail: RoutinePublicDetail) {
  const root = detail.package.members.find(
    (member) => member.key === detail.package.root_key,
  );
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: detail.title,
    description: detail.summary,
    inLanguage: "en",
    url: `${SITE}/en/explore/routines/${detail.slug || detail.workflow_id}`,
    ...recordSchemaFields(detail),
    step: (root?.payload.steps ?? []).map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.title,
      // Step instructions stay out of the public page and its markup; the
      // title is the public description of a step.
      text: step.title,
      url: `${SITE}/en/explore/routines/${detail.slug || detail.workflow_id}#step-${index + 1}`,
    })),
  };
}
/**
 * Home → Explore → [category] → record. Pass `category` only while its topic
 * page is indexable (`isCategoryTopicIndexable`, lib/explore/api.ts): a
 * breadcrumb on an indexable page never points at a `noindex` URL (TECH-025,
 * A7), so without it the level is left out rather than linked.
 */
export function breadcrumbSchema(
  title: string,
  path: string,
  category?: { id: string; label: string } | null,
) {
  const categoryPath = category ? categoryHref("en", category.id) : null;
  const levels = [
    { name: "Toone", item: `${SITE}/en` },
    { name: "Explore", item: `${SITE}/en/explore` },
    ...(category && categoryPath ? [{ name: category.label, item: `${SITE}${categoryPath}` }] : []),
    { name: title, item: `${SITE}/en${path}` },
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: levels.map((level, index) => ({
      "@type": "ListItem",
      position: index + 1,
      ...level,
    })),
  };
}
/**
 * The category's topic page (the breadcrumb's middle level), or null for an
 * id with no topic page. Never the `?category=` filter view: that view is
 * `noindex` (TECH-007), so the breadcrumb leaves the level out instead.
 */
export function categoryHref(locale: string, categoryId: string): string | null {
  const path = topicPagePath({ id: categoryId, kind: "category" });
  return path ? `/${locale}${path}` : null;
}

/* ---------- listing profile (contract §13) ---------- */

/**
 * `HowTo` for a record with a listing profile: the plain-language job, the
 * answer and the human summary of the steps, with the sites it works with as
 * tools and what you provide as supplies. The builder-level steps stay in the
 * page's collapsed definition, not in the markup.
 */
export function profileSchema(
  detail: RoutinePublicDetail | BundlePublicDetail,
  profile: ListingProfilePublic,
  path: string,
) {
  const url = `${SITE}/en${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: profile.search.display_title,
    description: profile.answer,
    inLanguage: "en",
    url,
    ...recordSchemaFields(detail),
    step: profile.how_it_works.map((text, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      text,
      url: `${url}#how-it-works-${index + 1}`,
    })),
    ...(profile.third_parties.length
      ? { tool: profile.third_parties.map((site) => ({ "@type": "HowToTool", name: site.name })) }
      : {}),
    ...(profile.you_provide.length
      ? { supply: profile.you_provide.map((input) => ({ "@type": "HowToSupply", name: input.label })) }
      : {}),
  };
}

/**
 * `FAQPage` for the questions shown on a record's page, word for word, so
 * search engines and AI assistants can tell which searches the page answers.
 * Null without questions: empty markup would describe nothing on the page.
 */
export function faqSchema(profile: Pick<ListingProfilePublic, "faq">, path: string) {
  if (!profile.faq.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: "en",
    url: `${SITE}/en${path}#faq`,
    mainEntity: profile.faq.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

/** Title and summary a card shows: the profile's plain wording when present. */
export function cardText(entry: {
  title: string;
  summary: string;
  display_title?: string | null;
  card_summary?: string | null;
}): { title: string; summary: string } {
  return {
    title: entry.display_title || entry.title,
    summary: entry.card_summary || entry.summary,
  };
}

/**
 * The carousel shows a bundle through its first routine's image: the bundle
 * cover carries its title, which the slide's filter and its own text cover.
 * Falls back to the item's own cover.
 */
export function featuredCover(
  item: CatalogItem,
  resolve: (entry: { cover_url?: string | null; cover_image_data_url?: string | null }) => string | null,
): string | null {
  if (item.type === "bundle") {
    const first = [...(item.entry.members ?? [])]
      .sort((a, b) => a.position - b.position)
      .find((member) => resolve(member));
    if (first) return resolve(first);
  }
  return resolve(item.entry);
}

/**
 * The Featured carousel: up to `limit` bundles that have a cover, newest
 * approval first; routines never appear in it. Chosen from the unfiltered
 * first page only; a server-side "featured" flag can replace this rule
 * without touching the UI.
 */
export function featuredItems(
  items: CatalogItem[],
  hasCover: (item: CatalogItem) => boolean,
  limit = 5,
): CatalogItem[] {
  return items
    .filter((item) => item.type === "bundle" && hasCover(item))
    .sort((a, b) => Date.parse(b.entry.approved_at) - Date.parse(a.entry.approved_at))
    .slice(0, limit);
}
