import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { exploreOutage } from "@/lib/explore/outage";
import { setRequestLocale } from "next-intl/server";
import {
  getRoutine,
  findRoutineByIdTail,
  resolveSlug,
  resolveCoverUrl,
  getExploreTaxonomy,
  isCategoryTopicIndexable,
} from "@/lib/explore/api";
import {
  exploreMetadata,
  routineSchema,
  breadcrumbSchema,
  faqSchema,
  profileSchema,
  isExploreIndexable,
} from "@/lib/explore/presentation";
import { termLabel } from "@/lib/explore/taxonomy";
import {
  ExploreShell,
  DetailHero,
  RoutineContent,
  JsonLd,
  getExploreCopy,
  capitalize,
} from "@/components/explore/ExploreView";
import { ProfileBody, ProfileHero } from "@/components/explore/ProfileView";
import FeaturedInJournal from "@/components/journal/FeaturedInJournal";

type Props = { params: Promise<{ locale: string; slug: string }> };
// TE-01: rendered on the first request, then served from cache. The data
// cache window matches, and the signed webhook expires both on approval.
export const revalidate = 600;
// Rendered per request (the CSP nonce, lib/csp.ts); `revalidate` still sets
// the default data-cache lifetime of this page's fetches.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  try {
    const detail = await getRoutine(slug);
    if (!detail) return { robots: { index: false } };
    const path = `/explore/routines/${resolveSlug(detail)}`;
    const profile = detail.listing_profile;
    if (profile)
      return exploreMetadata(
        locale,
        path,
        profile.search.seo_title,
        profile.search.meta_description,
        resolveCoverUrl(detail),
        { imageAlt: profile.cover_alt, indexable: isExploreIndexable(detail) },
      );
    return exploreMetadata(
      locale,
      path,
      detail.title,
      detail.summary,
      resolveCoverUrl(detail),
      { indexable: isExploreIndexable(detail) },
    );
  } catch (error) {
    // Never "200 + noindex" for an outage: a server error, retried later (A8).
    // A record the API refuses (4xx) or cannot render is a 404 (TECH-023).
    exploreOutage("routine metadata", error, { record: true });
  }
}
export default async function RoutinePage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const ui = await getExploreCopy(locale);
  let detail;
  try {
    detail = await getRoutine(slug);
  } catch (error) {
    exploreOutage("routine", error, { record: true });
  }
  if (!detail) {
    const moved = await findRoutineByIdTail(slug).catch(() => null);
    if (moved)
      permanentRedirect(`/${locale}/explore/routines/${resolveSlug(moved)}`);
    notFound();
  }
  const canonical = resolveSlug(detail);
  if (canonical !== slug)
    permanentRedirect(`/${locale}/explore/routines/${canonical}`);
  const path = `/explore/routines/${canonical}`;
  const profile = detail.listing_profile;
  if (!profile)
    return (
      <ExploreShell>
        <JsonLd value={routineSchema(detail)} />
        <JsonLd value={breadcrumbSchema(detail.title, path)} />
        <DetailHero detail={detail} type="routine" locale={locale} ui={ui} />
        <main>
          <RoutineContent detail={detail} ui={ui} locale={locale} />
        </main>
        <FeaturedInJournal exploreSlug={canonical} />
      </ExploreShell>
    );
  const taxonomy = detail.classification
    ? await getExploreTaxonomy().catch(() => null)
    : null;
  const categoryId = detail.classification?.category_id;
  // The breadcrumb's category level only while its topic page is indexable (A7).
  const categoryLinked = !!categoryId && (await isCategoryTopicIndexable(categoryId));
  const category = categoryId && categoryLinked
    ? { id: categoryId, label: capitalize(termLabel(taxonomy, categoryId)) }
    : null;
  const faq = faqSchema(profile, path);
  const view = { detail, profile, type: "routine" as const, locale, ui, taxonomy, categoryLinked };
  return (
    <ExploreShell>
      <JsonLd value={profileSchema(detail, profile, path)} />
      {faq && <JsonLd value={faq} />}
      <JsonLd value={breadcrumbSchema(profile.search.display_title, path, category)} />
      <ProfileHero {...view} />
      <main>
        <ProfileBody {...view} />
      </main>
      <FeaturedInJournal exploreSlug={canonical} />
    </ExploreShell>
  );
}
