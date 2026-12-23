import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { exploreOutage } from "@/lib/explore/outage";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { getBundle, findBundleByIdTail, resolveSlug, resolveCoverUrl, getExploreTaxonomy, isCategoryTopicIndexable } from "@/lib/explore/api";
import {
  exploreMetadata,
  breadcrumbSchema,
  faqSchema,
  cardText,
  profileSchema,
  isExploreIndexable,
  SITE,
  recordHref,
} from "@/lib/explore/presentation";
import { termLabel } from "@/lib/explore/taxonomy";
import type { BundlePublicDetail } from "@/lib/explore/types";
import { ProfileBody, ProfileHero } from "@/components/explore/ProfileView";
import FeaturedInJournal from "@/components/journal/FeaturedInJournal";
import {
  ExploreShell,
  DetailHero,
  DetailsCard,
  FeatureGuides,
  formatDate,
  Cover,
  Counts,
  Tags,
  JsonLd,
  getExploreCopy,
  capitalize,
  type ExploreCopy,
} from "@/components/explore/ExploreView";

type Props = { params: Promise<{ locale: string; slug: string }> };

// TE-01: rendered on the first request, then served from cache. The data
// cache window matches, and the signed webhook expires both on approval.
export const revalidate = 600;
// Rendered per request (the CSP nonce, lib/csp.ts); `revalidate` still sets
// the default data-cache lifetime of this page's fetches.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  try {
    const detail = await getBundle(slug);
    if (!detail) return { robots: { index: false } };
    const path = `/explore/bundles/${resolveSlug(detail)}`;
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
    exploreOutage("bundle metadata", error, { record: true });
  }
}
export default async function BundlePage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const ui = await getExploreCopy(locale);
  let detail;
  try {
    detail = await getBundle(slug);
  } catch (error) {
    exploreOutage("bundle", error, { record: true });
  }
  if (!detail) {
    const moved = await findBundleByIdTail(slug).catch(() => null);
    if (moved)
      permanentRedirect(`/${locale}/explore/bundles/${resolveSlug(moved)}`);
    notFound();
  }
  const canonical = resolveSlug(detail);
  if (canonical !== slug)
    permanentRedirect(`/${locale}/explore/bundles/${canonical}`);
  const members = [...detail.members].sort((a, b) => a.position - b.position);
  // The grants bundle cover has a printed title. Use the funding routine's artwork behind the page heading.
  const heroCover = detail.bundle_id === "wfb_mq35pytutf7lj72j"
    ? members.find((member) => member.workflow_id === "wfl_xmzuqsazhn64ep4n" && resolveCoverUrl(member))
    : undefined;
  const profile = detail.listing_profile;
  if (profile) {
    const path = `/explore/bundles/${canonical}`;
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
    const view = { detail, profile, type: "bundle" as const, locale, ui, taxonomy, categoryLinked };
    return (
      <ExploreShell>
        <JsonLd value={profileSchema(detail, profile, path)} />
        {faq && <JsonLd value={faq} />}
        <JsonLd
          value={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: profile.search.display_title,
            url: `${SITE}/en${path}`,
            numberOfItems: members.length,
            itemListElement: members.map((member, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: cardText(member).title,
              url: `${SITE}/en/explore/routines/${resolveSlug(member)}`,
            })),
          }}
        />
        <JsonLd value={breadcrumbSchema(profile.search.display_title, path, category)} />
        <ProfileHero {...view} coverEntry={heroCover} />
        <main>
          <ProfileBody
            {...view}
            routinesInside={<RoutinesInside members={members} ui={ui} />}
          />
        </main>
        <FeaturedInJournal exploreSlug={canonical} />
      </ExploreShell>
    );
  }
  return (
    <ExploreShell>
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: detail.title,
          description: detail.summary,
          url: `${SITE}/en/explore/bundles/${canonical}`,
          numberOfItems: members.length,
          itemListElement: members.map((member, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: member.title,
            url: `${SITE}/en/explore/routines/${resolveSlug(member)}`,
          })),
        }}
      />
      <JsonLd
        value={breadcrumbSchema(detail.title, `/explore/bundles/${canonical}`)}
      />
      <DetailHero detail={detail} type="bundle" locale={locale} ui={ui} coverEntry={heroCover} />
      <main className="explore-detail-body explore-width">
        <div className="explore-body">
          <section className="explore-section" id="routines">
            <h2>{ui.includedRoutines}</h2>
            <p className="explore-lede explore-muted">{ui.bundleDescription}</p>
            <ul className="explore-bundle-members">
              {members.map((member) => (
                <li className="explore-bundle-member" key={member.workflow_id}>
                  <a
                    className="explore-bundle-member-art"
                    href={recordHref("routine", resolveSlug(member))}
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <Cover entry={member} />
                  </a>
                  <div className="explore-bundle-member-copy">
                    <h3>
                      <a
                        href={recordHref("routine", resolveSlug(member))}
                      >
                        {member.title}
                      </a>
                    </h3>
                    <p>{member.summary}</p>
                    <Counts entry={member} ui={ui} />
                    <Tags tags={member.tags} ui={ui} />
                    <div className="explore-bundle-member-foot">
                      <time
                        className="explore-muted"
                        dateTime={member.approved_at}
                      >
                        {formatDate(locale, member.approved_at, "medium")}
                      </time>
                      {member.newer_revision_available && (
                        <span className="explore-newer">{ui.newer}</span>
                      )}
                      <a
                        href={recordHref("routine", resolveSlug(member))}
                      >
                        {ui.viewRoutine} →
                      </a>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <FeatureGuides detail={detail} ui={ui} />
        </div>
        <aside className="explore-rail">
          <DetailsCard detail={detail} ui={ui} locale={locale} />
          <a className="explore-back" href={`/${locale}/explore`}>
            ← {ui.back}
          </a>
        </aside>
      </main>
      <FeaturedInJournal exploreSlug={canonical} />
    </ExploreShell>
  );
}

/** "The routines inside": each member in its plain wording, linked. */
function RoutinesInside({
  members,
  ui,
}: {
  members: BundlePublicDetail["members"];
  ui: ExploreCopy;
}): ReactNode {
  return (
    <>
      <p className="explore-lede explore-muted">{ui.bundleDescription}</p>
      <ul className="explore-bundle-members">
        {members.map((member) => {
          const href = recordHref("routine", resolveSlug(member));
          const text = cardText(member);
          return (
            <li className="explore-bundle-member" key={member.workflow_id}>
              <a className="explore-bundle-member-art" href={href} tabIndex={-1} aria-hidden="true">
                <Cover entry={member} />
              </a>
              <div className="explore-bundle-member-copy">
                <h3>
                  <a href={href}>{text.title}</a>
                </h3>
                <p>{text.summary}</p>
                <div className="explore-bundle-member-foot">
                  {!!member.results_count && (
                    <span className="explore-muted">{ui.count("results", member.results_count)}</span>
                  )}
                  {member.newer_revision_available && (
                    <span className="explore-newer">{ui.newer}</span>
                  )}
                  <a href={href}>{ui.viewRoutine} →</a>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
