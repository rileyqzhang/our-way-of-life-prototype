import { createHash } from "node:crypto";
import { canonicalParticipantSlug } from "@/lib/migration/participant-code";
import {
  structuredFromBlocks,
  type TimelineUncertainty,
} from "@/lib/timeline/from-blocks";
import type {
  LocalizedText,
  TimelineBlock,
  TimelineEvent,
  TimelineStructuredEvent,
} from "@/lib/timeline/types";

export type { TimelineUncertainty } from "@/lib/timeline/from-blocks";
export { structuredFromBlocks } from "@/lib/timeline/from-blocks";

export type StructuredMigrationRow = {
  eventId: string;
  date: string;
  titleEn: string;
  hasIntro: boolean;
  mediaCount: number;
  sourceCount: number;
  participantCodes: string[];
  storyLinks: { code: string; slug: string | null }[];
  uncertainties: TimelineUncertainty[];
};

export type StructuredMigrationResult = {
  events: TimelineStructuredEvent[];
  documents: StructuredTimelineDocument[];
  rows: StructuredMigrationRow[];
  uncertainties: TimelineUncertainty[];
};

export type StructuredTimelineDocument = {
  _id: string;
  _type: "timelineEvent";
  date: string;
  slug: { _type: "slug"; current: string };
  title: { _type: "localeString"; en?: string; es?: string; zh?: string };
  displayOrder: number;
  intro?: { _type: "localeText"; en?: string; es?: string; zh?: string };
  media: Array<Record<string, unknown>>;
  sources: Array<Record<string, unknown>>;
  participants: Array<Record<string, unknown>>;
};

function keyFor(value: string) {
  return createHash("sha1").update(value).digest("hex").slice(0, 12);
}

function hasLocale(value: LocalizedText | undefined) {
  return Boolean(value && (value.en.trim() || value.es.trim() || value.zh.trim()));
}

const emptyLocale = (): LocalizedText => ({ en: "", es: "", zh: "" });

export function structuredDocumentFor(
  event: TimelineStructuredEvent,
  storyIdBySlug: Map<string, string>,
): StructuredTimelineDocument {
  const localeString = (value: LocalizedText) => ({ _type: "localeString" as const, en: value.en, es: value.es, zh: value.zh });
  const localeText = (value: LocalizedText) => ({ _type: "localeText" as const, en: value.en, es: value.es, zh: value.zh });

  return {
    _id: `timeline-${event.id}`,
    _type: "timelineEvent",
    date: event.date,
    slug: { _type: "slug", current: event.id },
    title: localeString(event.title),
    displayOrder: event.displayOrder,
    intro: event.intro && hasLocale(event.intro) ? localeText(event.intro) : undefined,
    media: event.media.map((item, index) => {
      const _key = keyFor(`${event.id}-media-${index}-${item.type}`);
      if (item.type === "video") {
        return {
          _key,
          _type: "timelineMediaVideo",
          src: item.src,
          videoTitle: item.title,
          caption: item.caption && hasLocale(item.caption) ? localeText(item.caption) : undefined,
        };
      }
      return {
        _key,
        _type: "timelineMediaImage",
        legacySrc: item.src,
        alt: localeString(item.alt),
        caption: item.caption && hasLocale(item.caption) ? localeText(item.caption) : undefined,
      };
    }),
    sources: event.sources.map((source, index) => ({
      _key: keyFor(`${event.id}-source-${index}-${source.href}`),
      _type: "timelineSource",
      externalHref: source.href,
      title: localeString(source.title),
      description: source.description && hasLocale(source.description) ? localeText(source.description) : undefined,
      domain: source.domain,
      legacySrc: source.image,
      imageAlt: source.imageAlt ? { _type: "localeString", en: source.imageAlt, es: source.imageAlt, zh: source.imageAlt } : undefined,
    })),
    participants: event.participants.map((participant, index) => {
      const slug = participant.slug || canonicalParticipantSlug(participant.code);
      const storyRef =
        participant.slug && storyIdBySlug.has(participant.slug)
          ? { _type: "reference" as const, _ref: storyIdBySlug.get(participant.slug) as string }
          : slug && storyIdBySlug.has(slug)
            ? { _type: "reference" as const, _ref: storyIdBySlug.get(slug) as string }
            : undefined;
      return {
        _key: keyFor(`${event.id}-participant-${index}-${participant.code}`),
        _type: "timelineParticipant",
        code: participant.code,
        story: storyRef,
        quote: participant.quote && hasLocale(participant.quote) ? localeText(participant.quote) : undefined,
        narrative: participant.narrative && hasLocale(participant.narrative) ? localeText(participant.narrative) : undefined,
      };
    }),
  };
}

export function migrateTimelineEvents(
  events: TimelineEvent[],
  options: {
    storySlugByCode?: Map<string, string>;
    storyIdBySlug?: Map<string, string>;
  } = {},
): StructuredMigrationResult {
  const storySlugByCode = options.storySlugByCode || new Map();
  const storyIdBySlug = options.storyIdBySlug || new Map();
  const structuredEvents: TimelineStructuredEvent[] = [];
  const documents: StructuredTimelineDocument[] = [];
  const rows: StructuredMigrationRow[] = [];
  const uncertainties: TimelineUncertainty[] = [];

  events.forEach((event, index) => {
    const { structured, uncertainties: local } = structuredFromBlocks(event, index, storySlugByCode);
    structuredEvents.push(structured);
    documents.push(structuredDocumentFor(structured, storyIdBySlug));
    uncertainties.push(...local);
    rows.push({
      eventId: structured.id,
      date: structured.date,
      titleEn: structured.title.en,
      hasIntro: Boolean(structured.intro && hasLocale(structured.intro)),
      mediaCount: structured.media.length,
      sourceCount: structured.sources.length,
      participantCodes: structured.participants.map((participant) => participant.code),
      storyLinks: structured.participants.map((participant) => ({
        code: participant.code,
        slug: participant.slug || null,
      })),
      uncertainties: local,
    });
  });

  return { events: structuredEvents, documents, rows, uncertainties };
}

/** Rebuild legacy blocks in the canonical display order for older helpers that still expect blocks. */
export function blocksFromStructured(event: TimelineStructuredEvent): TimelineBlock[] {
  const blocks: TimelineBlock[] = [];
  if (event.intro && hasLocale(event.intro)) {
    blocks.push({ type: "paragraph", text: event.intro });
  }
  for (const item of event.media) {
    if (item.type === "video") blocks.push({ type: "video", src: item.src, title: item.title });
  }
  for (const source of event.sources) {
    blocks.push({
      type: "link",
      href: source.href,
      image: source.image || "",
      imageAlt: source.imageAlt || source.title.en,
      title: source.title,
      description: source.description || emptyLocale(),
      domain: source.domain || "",
    });
  }
  for (const participant of event.participants) {
    blocks.push({
      type: "participant",
      code: participant.code,
      href: "",
      avatar: "",
      title: { en: participant.code, es: participant.code, zh: participant.code },
      slug: participant.slug,
    });
    if (participant.quote && hasLocale(participant.quote)) {
      blocks.push({ type: "paragraph", text: participant.quote });
    }
    if (participant.narrative && hasLocale(participant.narrative)) {
      blocks.push({ type: "paragraph", text: participant.narrative });
    }
  }
  return blocks;
}
