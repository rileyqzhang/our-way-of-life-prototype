import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { GoogleStoryTranslate } from "@/components/story/GoogleStoryTranslate";
import { ProtectLiteral } from "@/components/story/ProtectLiteral";
import { StoryBackLink } from "@/components/story/StoryBackLink";
import { StoryFade } from "@/components/story/StoryFade";
import { StoryPhotoCredit } from "@/components/story/StoryPhotoCredit";
import { StoryPortable } from "@/components/story/StoryPortable";
import { StoryTimeline } from "@/components/story/StoryTimeline";
import { StoryTranslateGuideLink } from "@/components/story/StoryTranslateGuideLink";
import { ui } from "@/lib/content/copy";
import { portraitAlt } from "@/lib/content/derive";
import { browseText, groupStorySegments, localizedBlocks, localizedPlain, portablePlain, readingFallback, storyContentLocale, type StorySegmentSource } from "@/lib/content/story-segments";
import { pick } from "@/lib/content/text";
import { locales, localizeHref, type Locale } from "@/lib/i18n";
import { readLang } from "@/lib/i18n/request";
import { hotspotObjectPosition, sanityImageUrl } from "@/lib/sanity/image";
import { getStoryDocument, publishedStorySlugs, type StoryPageWording } from "@/lib/sanity/story-document";

export const dynamicParams = true;
export const revalidate = 60;

export async function generateStaticParams() {
  const slugs = await publishedStorySlugs();
  return locales.flatMap((lang) => slugs.map((slug) => ({ lang, slug })));
}

function firstSegmentExcerpt(segments: StorySegmentSource[] | null | undefined, lang: Locale) {
  for (const segment of segments || []) {
    const text = portablePlain(localizedBlocks(segment.body, lang)).replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (text.length <= 160) return text;
    const cut = text.slice(0, 157);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 120))}…`;
  }
  return "";
}

function languageNote(wording: StoryPageWording | null | undefined, original: Locale, page: Locale, fallback: string) {
  if (original === page) return "";
  const field = original === "en" ? wording?.toldInEnglish : original === "es" ? wording?.toldInSpanish : wording?.toldInChinese;
  return field?.[page]?.trim() || fallback;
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
  const originalLang = storyContentLocale(story, lang);
  const headline = browseText(story.headline, lang, originalLang).text;
  const cardIntro = browseText(story.cardIntro, lang, originalLang).text;
  const overviewLead = portablePlain(localizedBlocks(story.overview, originalLang)).split(/\n\s*\n/).find(Boolean);
  const description = cardIntro || headline || overviewLead || firstSegmentExcerpt(story.segments, originalLang);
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
  const originalLang = storyContentLocale(story, lang);
  const sameLanguage = originalLang === lang;
  const note = languageNote(story.wording, originalLang, lang, copy.story.toldIn[originalLang]);
  const sameLangPrompt =
    story.wording?.translateSameLangPrompt?.[lang]?.trim() || copy.story.translateSameLangPrompt;
  const translateHelp = story.wording?.translateHelp?.[lang]?.trim() || copy.story.translateHelp;
  const bannerText = sameLanguage ? sameLangPrompt : note;
  // Story content stays in the original language; browse fields on cards use the page language elsewhere.
  const location = browseText(story.location, originalLang, originalLang);
  const headline = browseText(story.headline, originalLang, originalLang);
  const overview = localizedBlocks(story.overview, originalLang).filter((block) => (block.children || []).some((child) => child.text?.trim()));
  const stages = groupStorySegments(story.segments, originalLang, originalLang);
  const hasSegments = stages.some((stage) => !stage.empty);
  const fallback = hasSegments ? null : readingFallback(story.article, story.body, originalLang);
  const photo = story.photographs?.[0];
  const photoSrc = sanityImageUrl(photo?.image, { width: 2400, height: 1350 }) || photo?.legacySrc?.trim() || "";
  const photoAlt = localizedPlain(photo?.alt, lang) || pick(portraitAlt(code), lang);
  const photoCredit = localizedPlain(photo?.credit, lang).trim();
  const photoObjectPosition = hotspotObjectPosition(photo?.image?.hotspot);
  const initial = code.trim().charAt(0).toUpperCase();
  const badge = location.text ? `${code} · ${location.text}` : code;
  const collectionName = localizedPlain(story.collectionName, lang);
  const backToCollection =
    story.collectionSlug && collectionName
      ? {
          slug: story.collectionSlug,
          href: localizeHref(lang, `/stories/collections/${story.collectionSlug}`),
          label: `${copy.story.backTo}${lang === "zh" ? "" : " "}${collectionName}`,
        }
      : undefined;

  return (
    <article className="storyPage">
      <div className="storyReturn notranslate" translate="no">
        <StoryBackLink
          fallback={{ href: localizeHref(lang, "/stories"), label: copy.story.backParticipants }}
          collection={backToCollection}
        />
      </div>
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
              <ProtectLiteral code={code} text={headline.text} />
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
      <section
        className={["storyLanguageBanner", "notranslate", sameLanguage ? "isCompact" : ""].filter(Boolean).join(" ")}
        role="status"
        aria-live="polite"
        translate="no"
      >
        <span className="storyLanguageGlobe" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.8 2.7 4.2 5.7 4.2 9s-1.4 6.3-4.2 9c-2.8-2.7-4.2-5.7-4.2-9S9.2 5.7 12 3z" />
          </svg>
        </span>
        <div className="storyLanguageBannerCopy">
          <div className="storyLanguageBannerRow">
            {bannerText ? <p>{bannerText}</p> : null}
            <GoogleStoryTranslate
              ariaLabel={copy.story.translateSelectLabel}
              originalLabel={copy.story.translateOriginal}
              pageLanguage={originalLang}
              storyKey={slug}
              unavailableMessage={copy.story.translateUnavailable}
            />
          </div>
          {translateHelp ? <StoryTranslateGuideLink label={translateHelp} /> : null}
        </div>
      </section>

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
          {overview.length ? (
            <div className="storyOverviewText storyTranslateRoot" lang={originalLang}>
              <StoryPortable protectCode={code} value={overview} />
            </div>
          ) : null}
        </header>
        <div className="storyStages storyTranslateRoot" lang={originalLang}>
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
                          <h3 className={segment.isQuote ? "storyCardQuote" : "storyCardHeading"} lang={segment.titleLang} tabIndex={-1}>
                            {segment.isQuote ? (
                              <span aria-hidden="true" className="notranslate" translate="no">
                                “
                              </span>
                            ) : null}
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
          {fallback ? (
            <div className="storyFallback" lang={originalLang}>
              {fallback.kind === "blocks" ? (
                <StoryPortable protectCode={code} value={fallback.blocks} />
              ) : (
                fallback.paragraphs.map((paragraph, index) => (
                  <p key={`${index}-${paragraph.slice(0, 24)}`}>
                    <ProtectLiteral code={code} text={paragraph} />
                  </p>
                ))
              )}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
