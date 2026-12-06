import { canonicalParticipantSlug } from "@/lib/migration/participant-code";
import { hasWeakReference, referencedIds } from "@/lib/migration/references";
import type { StructuredTimelineDocument } from "@/lib/migration/timeline-structured";
import { sanityDocuments } from "@/lib/sanity/documents";
import type { PreparedTimelineEvent } from "@/lib/content/derive";

export type TimelineDocument = StructuredTimelineDocument;

export function sourceTimelineDocuments() {
  return sanityDocuments().filter((document) => document._type === "timelineEvent") as TimelineDocument[];
}

export function publishedTimelineId(eventId: string) {
  return `timeline-${eventId}`;
}

export function draftTimelineId(eventId: string) {
  return `drafts.${publishedTimelineId(eventId)}`;
}

export function logicalDocumentId(id: string) {
  return id.startsWith("drafts.") ? id.slice("drafts.".length) : id;
}

export function sameTimelineEvent(existingId: string, eventId: string) {
  return logicalDocumentId(existingId) === publishedTimelineId(eventId);
}

export function publishedStoryIdsBySlug(records: { _id: string; slug?: string }[]) {
  const published = new Map<string, string>();
  const draftOnly = new Map<string, string>();
  for (const record of records) {
    if (!record.slug) continue;
    if (record._id.startsWith("drafts.")) {
      if (!draftOnly.has(record.slug)) draftOnly.set(record.slug, record._id);
      continue;
    }
    published.set(record.slug, record._id);
  }
  for (const slug of published.keys()) draftOnly.delete(slug);
  return { published, draftOnly };
}

function storySlug(ref: string) {
  return ref.startsWith("story-") ? ref.slice("story-".length) : "";
}

function remapStoryReferences(source: TimelineDocument, storiesBySlug: Map<string, string>) {
  const omittedStoryIds: string[] = [];
  const participants = source.participants.map((participant) => {
    const ref = participant.story as { _type: "reference"; _ref: string } | undefined;
    if (!ref?._ref) return participant;
    const actual = storiesBySlug.get(storySlug(ref._ref));
    if (!actual) {
      omittedStoryIds.push(ref._ref);
      const next = { ...participant };
      delete next.story;
      return next;
    }
    return { ...participant, story: { ...ref, _ref: actual } };
  });
  return {
    document: { ...source, participants },
    omittedStoryIds: [...new Set(omittedStoryIds)].sort(),
  };
}

export function timelineDocumentForCreate(source: TimelineDocument, storiesBySlug: Map<string, string>) {
  const remapped = remapStoryReferences(source, storiesBySlug);
  const storyIds = new Set(storiesBySlug.values());
  const draft = { ...remapped.document, _id: draftTimelineId(source.slug.current) };
  const omittedStoryIds = remapped.omittedStoryIds;
  const problems: string[] = [];
  if (!source.date?.trim()) problems.push("The date label is empty.");
  if (!source.slug?.current) problems.push("The slug is empty.");
  if (source.slug?.current && source._id !== publishedTimelineId(source.slug.current)) {
    problems.push("The document id does not match the event id.");
  }
  if (!source.title?.en && !source.title?.es && !source.title?.zh) problems.push("The title is empty.");
  if (!Number.isInteger(source.displayOrder) || source.displayOrder < 0) problems.push("The display order is missing.");
  if (hasWeakReference(draft)) problems.push("The document contains a weak reference.");
  const dangling = [...referencedIds(draft)].filter((id) => !storyIds.has(id));
  if (dangling.length) problems.push(`Unresolved references: ${dangling.join(", ")}.`);
  for (const item of source.media) {
    if (item._type === "timelineMediaVideo" && !(item.src as string | undefined)?.trim()) {
      problems.push("A video is missing its URL.");
    }
  }
  for (const item of source.sources) {
    if (!(item.externalHref as string | undefined)?.trim()) problems.push("A source link is missing its URL.");
  }
  return { draft, omittedStoryIds, problems };
}

export function participantSlugs(document: TimelineDocument) {
  return [
    ...new Set(
      document.participants
        .map((participant) => (participant.code as string | undefined) || "")
        .filter(Boolean)
        .map((code) => canonicalParticipantSlug(code)),
    ),
  ];
}

export function missingLocaleFields(value: { en?: string; es?: string; zh?: string } | undefined) {
  return (["en", "es", "zh"] as const).filter((language) => !value?.[language]?.trim());
}

export function timelineShape(event: PreparedTimelineEvent) {
  return {
    id: event.id,
    date: event.date,
    title: { en: event.title.en.length, es: event.title.es.length, zh: event.title.zh.length },
    intro: event.intro
      ? { en: event.intro.en.length, es: event.intro.es.length, zh: event.intro.zh.length }
      : null,
    media: event.media.map((item) =>
      item.type === "video" ? { type: "video", src: item.src } : { type: "image", src: item.src },
    ),
    sources: event.sources.map((source) => source.href),
    participants: event.participants.map((participant) => participant.code),
  };
}

export function documentShape(document: TimelineDocument) {
  return {
    id: document.slug.current,
    date: document.date,
    title: { en: document.title.en?.length || 0, es: document.title.es?.length || 0, zh: document.title.zh?.length || 0 },
    intro: document.intro
      ? {
          en: document.intro.en?.length || 0,
          es: document.intro.es?.length || 0,
          zh: document.intro.zh?.length || 0,
        }
      : null,
    media: document.media.map((item) =>
      item._type === "timelineMediaVideo"
        ? { type: "video", src: (item.src as string) || "" }
        : { type: "image", src: (item.legacySrc as string) || "" },
    ),
    sources: document.sources.map((source) => (source.externalHref as string) || ""),
    participants: document.participants.map((participant) => (participant.code as string) || ""),
  };
}

export function timelineRowIsApproved(row: { action: string; eventId: string }, only: Set<string>) {
  if (row.action !== "Create") return false;
  return only.has(row.eventId) || only.has(publishedTimelineId(row.eventId)) || only.has(draftTimelineId(row.eventId));
}
