import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProtectLiteral } from "@/components/story/ProtectLiteral";
import { PageBackRow } from "@/components/PageBackLink";
import { StoryBackLink } from "@/components/story/StoryBackLink";
import { StoryFade } from "@/components/story/StoryFade";
import { StoryHeroHeadline } from "@/components/story/StoryHeroHeadline";
import { StoryPhotoCredit } from "@/components/story/StoryPhotoCredit";
import { StoryPortable } from "@/components/story/StoryPortable";
import { StoryTimeline } from "@/components/story/StoryTimeline";
import { ui } from "@/lib/content/copy";
import { portraitAlt } from "@/lib/content/derive";
import { stripEmphasisMarkers } from "@/lib/content/segment-title";
import {
  browseText,
  groupStorySegments,
  localizedPlain,
  portablePlain,
  resolveLocalizedBlocks,
  type StorySegmentSource,
} from "@/lib/content/story-segments";
import { pick } from "@/lib/content/text";
import { isLocale, locales, localizeHref, type Locale } from "@/lib/i18n";
import { readLang } from "@/lib/i18n/request";
import { hotspotObjectPosition, sanityImageUrl } from "@/lib/sanity/image";
import { getStoryDocument, publishedStorySlugs } from "@/lib/sanity/story-document";

export const dynamicParams = true;
export const revalidate = 60;

export async function generateStaticParams() {
  const slugs = await publishedStorySlugs();
  return locales.flatMap((lang) => slugs.map((slug) => ({ lang, slug })));
}

function firstSegmentExcerpt(segments: StorySegmentSource[] | null | undefined, lang: Locale, original?: string | null) {
  for (const segment of segments || []) {
    const text = portablePlain(resolveLocalizedBlocks(segment.body, lang, original).blocks).replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (text.length <= 160) return text;
    const cut = text.slice(0, 157);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 120))}…`;
  }
  return "";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lang = await readLang(params);
  const story = await getStoryDocument(slug);
  if (!story) return { title: ui[lang].stories.title };
  const original = story.originalLanguage;
  const headline = stripEmphasisMarkers(browseText(story.headline, lang, original).text);
  const cardIntro = browseText(story.cardIntro, lang, original).text;
  const overviewLead = portablePlain(resolveLocalizedBlocks(story.overview, lang, original).blocks)
    .split(/\n\s*\n/)
    .find(Boolean);
  const description = cardIntro || headline || overviewLead || firstSegmentExcerpt(story.segments, lang, original);
  return {
    title: story.participantCode || ui[lang].stories.title,
    ...(description ? { description } : {}),
  };
}

export default async function StoryPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { slug } = await params;
  const lang = await readLang(params);
  const story = await getStoryDocument(slug);
  if (!story?.participantCode) notFound();

  const copy = ui[lang];
  const code = story.participantCode;
  const original = story.originalLanguage;
  const originalLang = isLocale(original) ? original : undefined;
  const location = browseText(story.location, lang, original);
  const headline = browseText(story.headline, lang, original);
  const overviewResolved = resolveLocalizedBlocks(story.overview, lang, original);
  const overview = overviewResolved.blocks.filter((block) => (block.children || []).some((child) => child.text?.trim()));
  const stages = groupStorySegments(story.segments, lang, original);
  const photo = story.photographs?.[0];
  const photoSrc = sanityImageUrl(photo?.image, { width: 2400, height: 1350 }) || photo?.legacySrc?.trim() || "";
  const photoAlt = localizedPlain(photo?.alt, lang, original) || pick(portraitAlt(code), lang);
  const photoCredit = localizedPlain(photo?.credit, lang, original).trim();
  const photoObjectPosition = hotspotObjectPosition(photo?.image?.hotspot);
  const initial = code.trim().charAt(0).toUpperCase();
  const badge = location.text ? `${code} · ${location.text}` : code;
  const collectionName = localizedPlain(story.collectionName, lang, original);
  const backToCollection =
    story.collectionSlug && collectionName
      ? {
          slug: story.collectionSlug,
          href: localizeHref(lang, `/stories/collections/${story.collectionSlug}`),
          label: `${copy.story.backTo}${lang === "zh" ? "" : " "}${collectionName}`,
        }
      : undefined;

  const displayedLang =
    overview.length > 0
      ? overviewResolved.lang
      : stages.flatMap((stage) => stage.segments).find((segment) => segment.body.length)?.bodyLang || lang;
  const showTranslatedNote = Boolean(originalLang && displayedLang !== originalLang);
  const originalHref = originalLang ? localizeHref(originalLang, `/stories/${slug}`) : "";

  return (
    <article className="storyPage">
      <PageBackRow className="storyReturn">
        <StoryBackLink
          fallback={{ href: localizeHref(lang, "/stories"), label: copy.story.backParticipants }}
          collection={backToCollection}
        />
      </PageBackRow>
      <section
        className={["storyHero", "notranslate", photoSrc ? "" : "isFallback", headline.text ? "" : "isQuiet"].filter(Boolean).join(" ")}
        translate="no"
      >
        {photoSrc ? (
          <Image
            className="storyHeroImage"
            src={photoSrc}
            alt={photoAlt}
            fill
            priority
            sizes="100vw"
            style={photoObjectPosition ? { objectPosition: photoObjectPosition } : undefined}
          />
        ) : (
          <p className="storyHeroInitial" aria-hidden="true">
            {initial}
          </p>
        )}
        <div className="storyHeroShade" />
        <div className="storyHeroCopy">
          <p className="storyBadge" lang={location.text ? location.lang : undefined}>
            <ProtectLiteral code={code} text={badge} />
          </p>
          {headline.text ? (
            <blockquote className="storyHeroQuote" lang={headline.lang}>
              <StoryHeroHeadline code={code} text={headline.text} />
            </blockquote>
          ) : null}
        </div>
      </section>
      {photoSrc && photoCredit ? (
        <div className="notranslate" translate="no">
          <StoryPhotoCredit
            credit={photoCredit}
            creditUrl={photo?.creditUrl}
            label={copy.story.illustrativeImage}
            licenseUrl={photo?.licenseUrl}
          />
        </div>
      ) : null}

      <div className="storyColumns">
        <StoryTimeline
          label={copy.story.timeline}
          protectCode={code}
          stages={stages.map((stage) => ({
            id: stage.id,
            title: stage.title,
            empty: stage.empty,
            segments: stage.segments.map((segment) => ({ id: segment.id, label: segment.timelineTitle, lang: segment.timelineLang })),
          }))}
        />
        <header className="storyOverview">
          <h1 className="notranslate" translate="no">
            {code}
          </h1>
          {location.text ? (
            <p className="storyOverviewPlace" lang={location.lang}>
              <ProtectLiteral code={code} text={location.text} />
            </p>
          ) : null}
          {showTranslatedNote && originalLang ? (
            <p className="storyTranslatedNote">
              {copy.story.translatedFrom.replace("{language}", copy.story.originalLanguageName[originalLang])}{" "}
              <Link className="storyTranslatedNoteLink" href={originalHref}>
                {copy.story.readOriginal}
              </Link>
            </p>
          ) : null}
          {overview.length ? (
            <div className="storyOverviewText storyTranslateRoot" lang={overviewResolved.lang}>
              <StoryPortable protectCode={code} value={overview} />
            </div>
          ) : null}
        </header>
        <div className="storyStages storyTranslateRoot" lang={lang}>
          {stages
            .filter((stage) => !stage.empty)
            .map((stage) => (
              <StoryFade key={stage.id}>
                <section className="storyStageCard" aria-labelledby={`story-heading-${stage.id}`}>
                  <div className="storyCardHead">
                    <h2 id={`story-heading-${stage.id}`}>
                      <ProtectLiteral code={code} text={stage.title} />
                    </h2>
                  </div>
                  <div className="storyCardBody">
                    {stage.segments.map((segment) => (
                      <article key={segment.id} id={segment.id} className="storySegment" data-story-segment={segment.id} data-story-stage={stage.id}>
                        {segment.title ? (
                          <h3 className="storyCardQuote" lang={segment.titleLang} tabIndex={-1}>
                            <span aria-hidden="true" className="storyCardQuoteMark notranslate" translate="no">
                              "
                            </span>
                            <ProtectLiteral code={code} text={segment.title} />
                          </h3>
                        ) : null}
                        {segment.title && segment.body.length ? <div className="storyCardRule" /> : null}
                        {segment.body.length ? (
                          <div lang={segment.bodyLang}>
                            <StoryPortable
                              imageAlt={copy.story.imageSharedBy.replace("{code}", code)}
                              protectCode={code}
                              value={segment.body}
                            />
                          </div>
                        ) : null}
                      </article>
                    ))}
                  </div>
                </section>
              </StoryFade>
            ))}
        </div>
      </div>
    </article>
  );
}
