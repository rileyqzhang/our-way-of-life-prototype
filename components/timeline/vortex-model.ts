import { pick } from "@/lib/content/text";
import type { Locale } from "@/lib/i18n";
import { canonicalParticipantSlug } from "@/lib/migration/participant-code";
import { storyPath, storyRefFor, type StoryRef } from "@/lib/timeline/card-content";
import type { TimelineStructuredEvent } from "@/lib/timeline/types";

export const VORTEX_MAX_Z = 1350;
export const VORTEX_CAMERA_TRAVEL = 1100;

export type VortexQuote = {
  code: string;
  tag: string;
  quote: string;
  href: string;
  external: boolean;
  avatar: string;
  alt: string;
};

export type VortexLink = {
  href: string;
  image: string;
  imageAlt: string;
  title: string;
  description: string;
  domain: string;
};

export type VortexNode = {
  id: string;
  date: string;
  label: string;
  headline: string;
  excerpt: string;
  paragraphs: { text: string; caption: boolean }[];
  quotes: VortexQuote[];
  photoUrl: string;
  photoAlt: string;
  links: VortexLink[];
  videos: { src: string; title: string }[];
  spiralParam: number;
  isCore: boolean;
  isTerminal: boolean;
  isOngoing: boolean;
};

export function plainText(value: string) {
  return value
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function excerpt(value: string, limit = 180) {
  const text = plainText(value);
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).trimEnd()}…`;
}

export function scrollProgressFor(spiralParam: number) {
  const target = (1 - spiralParam) * VORTEX_MAX_Z - 180;
  return Math.max(0, Math.min(1, target / VORTEX_CAMERA_TRAVEL));
}

function storyAvatar(stories: readonly StoryRef[], code: string, legacy?: string) {
  const key = canonicalParticipantSlug(code);
  const match = stories.find((story) => canonicalParticipantSlug(story.participantCode || story.slug) === key);
  return match?.avatar || legacy || "";
}

export function toVortexNodes(events: TimelineStructuredEvent[], lang: Locale, stories: readonly StoryRef[] = []): VortexNode[] {
  const last = Math.max(events.length - 1, 1);
  return events.map((event, index) => {
    const headline = pick(event.title, lang);
    const intro = event.intro ? pick(event.intro, lang) : "";
    const paragraphs: VortexNode["paragraphs"] = intro
      ? intro.split(/\n\n+/).map((text) => ({ text, caption: false }))
      : [];
    const media = event.media || [];
    const sources = event.sources || [];
    const people = event.participants || [];
    const quotes: VortexQuote[] = people.map((participant) => {
      const href = storyPath(stories, participant.code || participant.slug || "", lang) || "";
      const avatar = storyAvatar(stories, participant.code, participant.legacyAvatar);
      const original = storyRefFor(stories, participant.code || participant.slug || "")?.originalLanguage;
      return {
        code: participant.code,
        tag: participant.code,
        quote: participant.quote ? plainText(pick(participant.quote, lang, original)) : "",
        href,
        external: false,
        avatar,
        alt: `Portrait of participant ${participant.code}`,
      };
    });
    const links: VortexLink[] = sources.map((source) => ({
      href: source.href,
      image: source.image || "",
      imageAlt: source.imageAlt || pick(source.title, lang),
      title: pick(source.title, lang),
      description: source.description ? pick(source.description, lang) : "",
      domain: source.domain || "",
    }));
    const videos = media.filter((item) => item.type === "video").map((item) => ({ src: item.src, title: item.title }));
    const photo = media.find((item) => item.type === "image");
    let photoUrl = photo && photo.type === "image" ? photo.src : "";
    let photoAlt = photo && photo.type === "image" ? pick(photo.alt, lang) || headline : headline;
    if (!photoUrl) {
      const withAvatar = quotes.find((quote) => quote.avatar);
      if (withAvatar) {
        photoUrl = withAvatar.avatar;
        photoAlt = withAvatar.alt;
      }
    }

    const lead = quotes.find((quote) => quote.quote)?.quote || paragraphs[0]?.text || headline;
    const ongoing = /^ongoing$/i.test(event.date.trim());

    return {
      id: event.id,
      date: event.date,
      label: ongoing ? event.date.toUpperCase() : event.date,
      headline,
      excerpt: excerpt(lead),
      paragraphs,
      quotes,
      photoUrl,
      photoAlt,
      links,
      videos,
      spiralParam: events.length === 1 ? 0.5 : index / last,
      isCore: index === 0,
      isTerminal: index === events.length - 1,
      isOngoing: ongoing,
    };
  });
}
