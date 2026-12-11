import Link from "next/link";
import { ArchiveImage } from "@/components/media/ArchiveImage";
import { PortraitPlaceholder } from "@/components/PortraitPlaceholder";
import type { ArchiveStory } from "@/lib/content/derive";
import { stripEmphasisMarkers } from "@/lib/content/segment-title";
import { browseText } from "@/lib/content/story-segments";
import { pick, resolvePlain } from "@/lib/content/text";
import { localizeHref, type Locale } from "@/lib/i18n";

function stripQuotes(text: string) {
  return stripEmphasisMarkers(text.trim().replace(/^["“«]+|["”»]+$/g, "").trim());
}

export function ParticipantCard({
  story,
  lang,
  readStory,
  comingSoon,
  fromCollection,
}: {
  story: ArchiveStory;
  lang: Locale;
  readStory: string;
  comingSoon: string;
  fromCollection?: string;
}) {
  const original = story.originalLanguage;
  const photo = story.photographs[0];
  const headline = stripQuotes(pick(story.headline, lang, original));
  const overviewLead = pick(story.overview, lang, original)
    .split(/(?<=[.!?。！？])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(" ");
  const quote = headline || overviewLead;
  const intro = browseText(story.cardIntro, lang, original);
  const location = pick(story.location, lang, original);
  const photoAlt = pick(photo?.alt, lang, original);
  const hasStory = story.hasSegments === true;
  const path = localizeHref(lang, `/stories/${story.slug}`);
  const href = fromCollection ? `${path}?from=${encodeURIComponent(fromCollection)}` : path;
  const quoteLang = headline
    ? resolvePlain(story.headline, lang, original).lang
    : resolvePlain(story.overview, lang, original).lang;

  const body = (
    <>
      <div className="participantCardMedia">
        {photo ? (
          <ArchiveImage
            alt={photoAlt}
            className="participantCardPhoto"
            height={448}
            sizes="(max-width: 640px) calc(100vw - 48px), (max-width: 1100px) 46vw, 300px"
            src={photo.src}
            style={photo.objectPosition ? { objectPosition: photo.objectPosition } : undefined}
            width={640}
          />
        ) : (
          <PortraitPlaceholder code={story.participantCode} />
        )}
        <div className="participantCardShade" />
        <span className="participantCardCode">{story.participantCode}</span>
      </div>
      <div className="participantCardBody">
        <div>
          {intro.text ? (
            <p className="participantCardIntro" lang={intro.lang}>
              {intro.text}
            </p>
          ) : quote ? (
            <>
              <span className="participantCardMark" aria-hidden="true">
                "
              </span>
              <p className="participantCardQuote" lang={quoteLang}>
                {quote}
              </p>
            </>
          ) : null}
        </div>
        <div className="participantCardFoot">
          <span className="participantCardLocation">{location}</span>
          {hasStory ? (
            <span className="participantCardRead">
              {readStory} <span aria-hidden="true">→</span>
            </span>
          ) : (
            <span className="participantCardSoon">{comingSoon}</span>
          )}
        </div>
      </div>
    </>
  );

  if (!hasStory) return <article className="participantCard">{body}</article>;

  return (
    <Link className="participantCard" href={href}>
      {body}
    </Link>
  );
}
