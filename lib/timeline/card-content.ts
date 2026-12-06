import { pick } from "@/lib/content/text";
import type { Locale } from "@/lib/i18n";
import { canonicalParticipantSlug, normalizeParticipantCode } from "@/lib/migration/participant-code";
import type { TimelineStructuredEvent } from "@/lib/timeline/types";

export type StoryRef = {
  slug: string;
  participantCode: string;
  /** First story photograph; used as the timeline portrait. */
  avatar?: string;
};

export type CardStory = {
  code: string;
  quote: string;
  body: string[];
  href: string | null;
};

export type CardVideo = { src: string; title: string };

export type CardMedia =
  | ({ kind: "video" } & CardVideo)
  | { kind: "photo"; src: string; alt: string };

export type CardContent = {
  yearLabel: string;
  hero: string;
  kicker: string;
  eventIntro: string[];
  media: CardMedia[];
  omittedVideos: CardVideo[];
  captions: string[];
  stories: CardStory[];
  elderAdvice: { title: string; body: string } | null;
  links: { href: string; title: string; description: string }[];
};

const OPEN_QUOTE = "\u201c";
const CLOSE_QUOTE = "\u201d";
const quoteOpen = /^["\u201c\u00ab]/;

export function isQuotation(value: string) {
  return quoteOpen.test(value.trim());
}

export function formatQuote(value: string) {
  let opening = true;
  const curled = value
    .trim()
    .replace(/[\u00ab\u00bb]/g, (mark) => (mark === "\u00ab" ? OPEN_QUOTE : CLOSE_QUOTE))
    .replace(/"/g, () => {
      const quote = opening ? OPEN_QUOTE : CLOSE_QUOTE;
      opening = !opening;
      return quote;
    });
  if (!curled || curled.startsWith(OPEN_QUOTE) || curled.startsWith(CLOSE_QUOTE)) return curled;
  return `${OPEN_QUOTE}${curled}${CLOSE_QUOTE}`;
}

export function titleWithoutRepeatedYear(date: string, title: string) {
  const label = date.trim();
  const text = title.trim();
  if (!label || !text) return text;
  const leadingYear = label.match(/^\d{3,4}s?/i)?.[0] ?? "";
  const candidates = leadingYear && leadingYear.toLowerCase() !== label.toLowerCase() ? [label, leadingYear] : [label];
  for (const candidate of candidates.sort((left, right) => right.length - left.length)) {
    const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`^${escaped}(?=$|[\\s\u2022\u00b7:|\u2013\u2014-])`, "i").test(text)) continue;
    const next = text.slice(candidate.length).replace(/^[\s\u2022\u00b7:|\u2013\u2014-]+/, "").trim();
    if (next) return next;
  }
  return text;
}

export function storyPath(stories: readonly StoryRef[], code: string, lang: Locale) {
  const key = canonicalParticipantSlug(code);
  if (!key) return null;
  const matches = stories.filter((story) => story.slug && canonicalParticipantSlug(story.participantCode || story.slug) === key);
  if (!matches.length) return null;
  const match = matches.find((story) => story.slug === key) ?? matches[0];
  return `/${lang}/stories/${match.slug}`;
}

const OLD_STORY_HOST = /(?:^https?:\/\/)?(?:www\.)?(?:ourwayoflifearchive\.com|wjxqmv\.top)(?:\/|$)/i;
const OLD_STORY_PATH = /(?:^https?:\/\/)?(?:www\.)?(?:ourwayoflifearchive\.com|wjxqmv\.top)\/(?:s\/)?stories\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/i;

/** True when a URL points at the retired archive / embed hosts. */
export function isOldArchiveHref(href: string) {
  return OLD_STORY_HOST.test(href.trim());
}

/**
 * Resolve a rich-text / participant href for the current site.
 * Old participant story URLs become `/{lang}/stories/{slug}` via Sanity story lookup.
 * Unmatched old-host URLs return null (caller should drop the link).
 * Other URLs pass through unchanged.
 */
export function resolveTimelineHref(href: string, stories: readonly StoryRef[], lang: Locale) {
  const value = href.trim();
  if (!value) return null;
  const oldStory = value.match(OLD_STORY_PATH);
  if (oldStory) return storyPath(stories, oldStory[1], lang);
  if (isOldArchiveHref(value)) return null;
  return value;
}

function isElderAdvice(value: string) {
  const title = value.trim().split("\n")[0] ?? "";
  if (!/^\[[^\]]+\]$/.test(title)) return false;
  const label = title.slice(1, -1).toLowerCase();
  return label.includes("advice") || label.includes("consejo") || label.includes("\u5efa\u8bae");
}

function readElderAdvice(value: string) {
  const [titleLine, ...rest] = value.trim().split("\n");
  return {
    title: titleLine.replace(/^\[|\]$/g, ""),
    body: rest.join("\n").trim(),
  };
}

function youtubeEmbed(src: string) {
  try {
    const url = new URL(src);
    if (url.protocol === "https:" && url.hostname === "www.youtube.com" && url.pathname.startsWith("/embed/")) {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function usableImage(src: string) {
  if (!src) return false;
  return !/images\.unsplash\.com/i.test(src);
}

export function cardContent(event: TimelineStructuredEvent, lang: Locale, stories: readonly StoryRef[] = []): CardContent {
  const introText = event.intro ? pick(event.intro, lang) : "";
  const preface = introText ? introText.split(/\n\n+/).filter(Boolean) : [];
  const people: CardStory[] = event.participants.map((participant) => {
    const code = normalizeParticipantCode(participant.code) || participant.code.trim();
    const narrative = participant.narrative ? pick(participant.narrative, lang) : "";
    return {
      code,
      quote: participant.quote ? pick(participant.quote, lang) : "",
      body: narrative ? narrative.split(/\n\n+/).filter(Boolean) : [],
      href: storyPath(stories, participant.code, lang),
    };
  });
  const videos: CardVideo[] = [];
  const photos: { src: string; alt: string }[] = [];
  for (const item of event.media) {
    if (item.type === "video") {
      const src = youtubeEmbed(item.src);
      if (src) videos.push({ src, title: item.title });
      continue;
    }
    if (usableImage(item.src)) photos.push({ src: item.src, alt: pick(item.alt, lang) });
  }
  const links = event.sources
    .filter((source) => source.href)
    .map((source) => ({
      href: source.href,
      title: pick(source.title, lang),
      description: source.description ? pick(source.description, lang) : "",
    }));

  let elderAdvice: CardContent["elderAdvice"] = null;
  const eventIntro: string[] = [];
  for (const paragraph of preface) {
    if (!elderAdvice && isElderAdvice(paragraph)) {
      elderAdvice = readElderAdvice(paragraph);
      continue;
    }
    eventIntro.push(paragraph);
  }

  const yearLabel = event.date.trim();
  const title = titleWithoutRepeatedYear(yearLabel, pick(event.title, lang));

  return {
    yearLabel,
    hero: "",
    kicker: title ? `${yearLabel} \u2022 ${title}` : yearLabel,
    eventIntro,
    media: videos.length
      ? [{ kind: "video", ...videos[0] }]
      : photos[0]
        ? [{ kind: "photo", ...photos[0] }]
        : [],
    omittedVideos: videos.slice(1),
    captions: [],
    stories: people,
    elderAdvice,
    links,
  };
}
