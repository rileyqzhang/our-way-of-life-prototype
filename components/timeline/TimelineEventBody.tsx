"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { isOptimizableImage } from "@/components/media/ArchiveImage";
import { pick } from "@/lib/content/text";
import type { Locale } from "@/lib/i18n";
import { canonicalParticipantSlug, normalizeParticipantCode } from "@/lib/migration/participant-code";
import {
  formatQuote,
  resolveTimelineHref,
  storyPath,
  storyRefFor,
  titleWithoutRepeatedYear,
  type StoryRef,
} from "@/lib/timeline/card-content";
import { ensureStructuredEvent } from "@/lib/timeline/from-blocks";
import type {
  TimelineEvent,
  TimelineMedia,
  TimelineParticipantEntry,
  TimelineSource,
  TimelineStructuredEvent,
} from "@/lib/timeline/types";
import { parseYoutubeUrl } from "@/lib/timeline/youtube";

const richToken = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g;

const readLabel = {
  en: (code: string) => `Read ${code}'s full story`,
  es: (code: string) => `Leer la historia completa de ${code}`,
  zh: (code: string) => `\u9605\u8bfb ${code} \u7684\u5b8c\u6574\u6545\u4e8b`,
} as const;

function RichText({
  value,
  lang,
  stories,
}: {
  value: string;
  lang: Locale;
  stories: readonly StoryRef[];
}) {
  return value.split("\n").map((line, lineIndex) => (
    <Fragment key={lineIndex}>
      {lineIndex > 0 ? <br /> : null}
      {line.split(richToken).map((part, partIndex) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={partIndex}>{part.slice(2, -2)}</strong>;
        }
        const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
        if (link) {
          const href = resolveTimelineHref(link[2], stories, lang);
          if (!href) return <Fragment key={partIndex}>{link[1]}</Fragment>;
          if (href.startsWith("/")) {
            return (
              <Link key={partIndex} href={href}>
                {link[1]}
              </Link>
            );
          }
          return (
            <a key={partIndex} href={href} rel="noopener noreferrer" target="_blank">
              {link[1]}
            </a>
          );
        }
        return <Fragment key={partIndex}>{part}</Fragment>;
      })}
    </Fragment>
  ));
}

function storyAvatar(stories: readonly StoryRef[], code: string, legacy?: string) {
  const key = canonicalParticipantSlug(code);
  const match = stories.find((story) => canonicalParticipantSlug(story.participantCode || story.slug) === key);
  return match?.avatar || legacy || "";
}

function ParticipantHeading({
  participant,
  lang,
  stories,
}: {
  participant: TimelineParticipantEntry;
  lang: Locale;
  stories: readonly StoryRef[];
}) {
  const code = normalizeParticipantCode(participant.code) || participant.code.trim();
  const href = storyPath(stories, participant.code || participant.slug || "", lang);
  const avatar = storyAvatar(stories, code, participant.legacyAvatar);
  const inner = (
    <>
      {avatar ? (
        isOptimizableImage(avatar) ? (
          <Image alt="" aria-hidden="true" className="itlAvatar" height={60} src={avatar} width={60} />
        ) : (
          <img alt="" aria-hidden="true" className="itlAvatar" loading="lazy" src={avatar} />
        )
      ) : (
        <span className="itlAvatarFallback" aria-hidden="true">
          {code.slice(0, 2)}
        </span>
      )}
      <span>{code}</span>
    </>
  );

  return (
    <h4>
      {href ? (
        <Link aria-label={readLabel[lang](code)} className="itlParticipant" href={href}>
          {inner}
        </Link>
      ) : (
        <span className="itlParticipant">{inner}</span>
      )}
    </h4>
  );
}

function SourceLink({
  source,
  lang,
  stories,
}: {
  source: TimelineSource;
  lang: Locale;
  stories: readonly StoryRef[];
}) {
  const href = resolveTimelineHref(source.href, stories, lang);
  if (!href) return null;
  const external = /^https?:\/\//i.test(href);
  const title = pick(source.title, lang) || href;
  const description = source.description ? pick(source.description, lang) : "";
  if (!source.image) {
    if (!external) {
      return (
        <p>
          <Link href={href}>{title}</Link>
        </p>
      );
    }
    return (
      <p>
        <a href={href} rel="noopener noreferrer" target="_blank">
          {title}
        </a>
      </p>
    );
  }
  const inner = (
    <>
      {isOptimizableImage(source.image) ? (
        <Image alt={source.imageAlt || title} height={240} src={source.image} width={480} />
      ) : (
        <img alt={source.imageAlt || title} src={source.image} />
      )}
      <span className="itlLinkText">
        <span className="itlLinkTitle">{title}</span>
        {description ? <span className="itlLinkDesc">{description}</span> : null}
        {source.domain ? <span className="itlLinkDomain">{source.domain}</span> : null}
      </span>
    </>
  );
  if (!external) {
    return (
      <Link className="itlLink" href={href}>
        {inner}
      </Link>
    );
  }
  return (
    <a className="itlLink" href={href} rel="noopener noreferrer" target="_blank">
      {inner}
    </a>
  );
}

function MediaItem({ item, lang, stories }: { item: TimelineMedia; lang: Locale; stories: readonly StoryRef[] }) {
  const caption = item.caption ? pick(item.caption, lang) : "";
  if (item.type === "video") {
    const parsed = parseYoutubeUrl(item.src);
    if (!parsed) return null;
    // Prefer caption under the video; fall back to the video title so migrated labels still show.
    const under = caption || (item.title && item.title !== "Video" ? item.title : "");
    return (
      <div className="itlMediaBlock">
        <div className={parsed.isShort ? "itlVideo isShort" : "itlVideo"}>
          <iframe
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
            src={parsed.embedUrl}
            title={item.title || "YouTube video"}
          />
        </div>
        {under ? (
          <p className="itlCaption">
            {caption ? <RichText lang={lang} stories={stories} value={caption} /> : under}
          </p>
        ) : null}
      </div>
    );
  }
  if (!item.src) return null;
  const alt = pick(item.alt, lang) || pick(item.alt, "en");
  return (
    <div className="itlMediaBlock">
      {isOptimizableImage(item.src) ? (
        <Image
          alt={alt}
          className="itlPhoto"
          height={1200}
          sizes="(max-width: 700px) 100vw, 640px"
          src={item.src}
          style={{ width: "100%", height: "auto" }}
          width={1600}
        />
      ) : (
        <img alt={alt} className="itlPhoto" loading="lazy" src={item.src} />
      )}
      {caption ? (
        <p className="itlCaption">
          <RichText lang={lang} stories={stories} value={caption} />
        </p>
      ) : null}
    </div>
  );
}

export function TimelineEventBody({
  event,
  lang,
  stories = [],
  showKicker = false,
  surface = "paper",
}: {
  event: TimelineStructuredEvent | (TimelineEvent & { displayOrder?: number });
  lang: Locale;
  stories?: readonly StoryRef[];
  showKicker?: boolean;
  surface?: "paper" | "dark";
}) {
  const structured = ensureStructuredEvent(event);
  const yearLabel = structured.date.trim();
  const title = titleWithoutRepeatedYear(yearLabel, pick(structured.title, lang));
  const kicker = title ? `${yearLabel} \u2022 ${title}` : yearLabel;
  const intro = structured.intro ? pick(structured.intro, lang) : "";
  const media = structured.media || [];
  const sources = structured.sources || [];
  const people = structured.participants || [];

  return (
    <div className={surface === "dark" ? "timelineEventBody isDark" : "timelineEventBody isPaper"}>
      {showKicker ? <p className="timelineEventKicker">{kicker}</p> : null}
      {intro
        ? intro.split(/\n\n+/).map((paragraph, index) => (
            <p key={`intro-${index}`}>
              <RichText lang={lang} stories={stories} value={paragraph} />
            </p>
          ))
        : null}
      {media.map((item, index) => (
        <MediaItem item={item} key={`media-${index}`} lang={lang} stories={stories} />
      ))}
      {sources.map((source, index) => (
        <SourceLink key={`source-${index}`} lang={lang} source={source} stories={stories} />
      ))}
      {people.map((participant, index) => {
        const original = storyRefFor(stories, participant.code)?.originalLanguage;
        const quote = participant.quote ? pick(participant.quote, lang, original) : "";
        const narrative = participant.narrative ? pick(participant.narrative, lang, original) : "";
        return (
          <Fragment key={`participant-${participant.code}-${index}`}>
            <ParticipantHeading lang={lang} participant={participant} stories={stories} />
            {quote ? <blockquote className="timelineEventQuote">{formatQuote(quote)}</blockquote> : null}
            {narrative
              ? narrative.split(/\n\n+/).map((paragraph, paragraphIndex) => (
                  <p key={`narrative-${index}-${paragraphIndex}`}>
                    <RichText lang={lang} stories={stories} value={paragraph} />
                  </p>
                ))
              : null}
          </Fragment>
        );
      })}
    </div>
  );
}
