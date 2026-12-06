import { canonicalParticipantSlug, normalizeParticipantCode } from "@/lib/migration/participant-code";
import { migrateTimelineEvents } from "@/lib/migration/timeline-structured";
import type { LocalizedText, TimelineBlock, TimelineEvent, TimelineStructuredEvent } from "@/lib/timeline/types";
// migrateTimelineEvents converts legacy JSON blocks → structured events

export type Photo = {
  src: string;
  alt: LocalizedText;
  credit?: LocalizedText;
  creditUrl?: string;
  licenseUrl?: string;
  caption?: LocalizedText;
  source?: string;
  usagePermission?: string;
  objectPosition?: string;
};

export type StoryQuotation = {
  text: LocalizedText;
  eventId: string;
  eventDate: string;
  eventTitle: LocalizedText;
};

export type RelatedEvent = {
  id: string;
  date: string;
  title: LocalizedText;
};

export type StoryArticleSpan = {
  _key?: string;
  _type?: string;
  text?: string;
  marks?: string[];
};

export type StoryArticleBlock = {
  _key?: string;
  _type?: string;
  style?: string;
  listItem?: string;
  level?: number;
  children?: StoryArticleSpan[];
  markDefs?: { _key?: string; _type?: string; href?: string }[];
};

export type ArchiveStory = {
  slug: string;
  participantCode: string;
  title: LocalizedText;
  overview?: LocalizedText;
  body?: LocalizedText;
  location?: LocalizedText;
  photographs: Photo[];
  headline?: LocalizedText;
  cardIntro?: LocalizedText;
  quotations: StoryQuotation[];
  relatedEvents: RelatedEvent[];
  article?: { en: StoryArticleBlock[]; es: StoryArticleBlock[]; zh: StoryArticleBlock[] };
  externalHref?: string;
  published: boolean;
  hasSegments?: boolean;
  collection?: string;
};

export type PreparedTimelineEvent = TimelineStructuredEvent;

type ParticipantBlock = Extract<TimelineBlock, { type: "participant" }>;

export function portraitAlt(code: string): LocalizedText {
  return {
    en: `Portrait of participant ${code}`,
    es: `Retrato de la persona participante ${code}`,
    zh: `参与者 ${code} 的肖像`,
  };
}

function hasText(value: LocalizedText | undefined) {
  return Boolean(value && (value.en.trim() || value.es.trim() || value.zh.trim()));
}

export function participantSlug(block: ParticipantBlock) {
  const code = block.code.trim();
  if (code) return canonicalParticipantSlug(code);
  const fromTitle = block.title.en.split("|")[0]?.trim();
  if (fromTitle) return canonicalParticipantSlug(fromTitle);
  try {
    const parts = new URL(block.href).pathname.split("/").filter(Boolean);
    return canonicalParticipantSlug(parts.at(-1) || "");
  } catch {
    return "";
  }
}

export function participantCode(block: ParticipantBlock, slug: string) {
  return block.code.trim() || block.title.en.split("|")[0]?.trim() || slug.toUpperCase();
}

export function prepareTimeline(
  events: TimelineEvent[],
  storySlugByCode: Map<string, string> = new Map(),
): PreparedTimelineEvent[] {
  return migrateTimelineEvents(events, { storySlugByCode }).events;
}

export function storiesFromTimeline(events: PreparedTimelineEvent[]): ArchiveStory[] {
  const bySlug = new Map<string, ArchiveStory>();

  for (const event of events) {
    for (const participant of event.participants) {
      const slug = participant.slug || canonicalParticipantSlug(participant.code);
      if (!slug) continue;

      const canonicalCode = normalizeParticipantCode(participant.code) || participant.code;
      let story = bySlug.get(slug);
      if (!story) {
        story = {
          slug,
          participantCode: canonicalCode,
          title: { en: canonicalCode, es: canonicalCode, zh: canonicalCode },
          photographs: [],
          quotations: [],
          relatedEvents: [],
          published: true,
          hasSegments: false,
        };
        bySlug.set(slug, story);
      }

      if (participant.legacyAvatar && !story.photographs.some((photo) => photo.src === participant.legacyAvatar)) {
        story.photographs.push({
          src: participant.legacyAvatar,
          alt: portraitAlt(canonicalCode),
        });
      }

      if (participant.quote && hasText(participant.quote)) {
        story.quotations.push({
          text: participant.quote,
          eventId: event.id,
          eventDate: event.date,
          eventTitle: event.title,
        });
      }

      if (!story.relatedEvents.some((item) => item.id === event.id)) {
        story.relatedEvents.push({ id: event.id, date: event.date, title: event.title });
      }
    }
  }

  return [...bySlug.values()].sort((a, b) => a.participantCode.localeCompare(b.participantCode));
}

/** Keep the archive order. Published Sanity events replace the matching local event. */
export function mergeTimeline(remote: PreparedTimelineEvent[], local: PreparedTimelineEvent[]) {
  if (!remote.length) return local;
  const remoteById = new Map(remote.filter((event) => event.id).map((event) => [event.id, event]));
  const seen = new Set<string>();
  const merged = local.map((event) => {
    seen.add(event.id);
    const published = remoteById.get(event.id);
    return published ? { ...published, displayOrder: event.displayOrder } : event;
  });
  for (const event of remote) {
    if (!event.id || seen.has(event.id)) continue;
    merged.push({ ...event, displayOrder: merged.length });
  }
  const remoteIds = new Set(remote.map((event) => event.id));
  const complete = local.every((event) => remoteIds.has(event.id));
  if (!complete) return merged;
  return [...remote].sort((left, right) => left.displayOrder - right.displayOrder || left.id.localeCompare(right.id));
}
