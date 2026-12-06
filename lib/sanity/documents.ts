import { createHash } from "node:crypto";
import type { ArchiveContent } from "@/lib/content/local";
import { localArchive } from "@/lib/content/local";
import { structuredDocumentFor } from "@/lib/migration/timeline-structured";
import type { LocalizedText } from "@/lib/timeline/types";

function keyFor(value: string) {
  return createHash("sha1").update(value).digest("hex").slice(0, 12);
}

function localeString(value: LocalizedText) {
  return { _type: "localeString", en: value.en, es: value.es, zh: value.zh };
}

function localeText(value: LocalizedText) {
  return { _type: "localeText", en: value.en, es: value.es, zh: value.zh };
}

export function sanityDocuments(archive: ArchiveContent = localArchive()) {
  const storyId = new Map(archive.stories.map((story) => [story.slug, `story-${story.slug}`] as const));
  const eventId = new Map(archive.timeline.map((event) => [event.id, `timeline-${event.id}`] as const));

  const stories = archive.stories.map((story) => ({
    _id: `story-${story.slug}`,
    _type: "story",
    participantCode: story.participantCode,
    slug: { _type: "slug", current: story.slug },
    title: localeString(story.title),
    headline: localeText(
      story.headline ||
        story.quotations.find((quotation) => quotation.text.en || quotation.text.es || quotation.text.zh)?.text || {
          en: "",
          es: "",
          zh: "",
        },
    ),
    photographs: story.photographs.map((photo, index) => ({
      _key: keyFor(`${story.slug}-photo-${index}-${photo.src}`),
      _type: "photograph",
      legacySrc: photo.src,
      alt: localeString(photo.alt),
      credit: photo.credit ? localeString(photo.credit) : undefined,
      creditUrl: photo.creditUrl,
      licenseUrl: photo.licenseUrl,
      caption: photo.caption ? localeText(photo.caption) : undefined,
      source: photo.source,
      usagePermission: photo.usagePermission,
    })),
    relatedEvents: story.relatedEvents
      .filter((event) => eventId.has(event.id))
      .map((event) => ({
        _key: keyFor(`${story.slug}-event-${event.id}`),
        _type: "reference",
        _ref: eventId.get(event.id) as string,
      })),
    externalHref: story.externalHref,
    published: story.published,
  }));

  const events = archive.timeline.map((event) => structuredDocumentFor(event, storyId));

  const pages = archive.pages.map((page) => ({
    _id: `page-${page.slug}`,
    _type: "page",
    slug: { _type: "slug", current: page.slug },
    title: localeString(page.title),
    summary: localeText(page.summary),
    body: page.body ? localeText(page.body) : undefined,
  }));

  const settings = {
    _id: "siteSettings",
    _type: "siteSettings",
    siteName: localeString(archive.settings.siteName),
    navigation: archive.settings.navigation.map((item) => ({
      _key: keyFor(`nav-${item.path}`),
      label: localeString(item.label),
      path: item.path,
    })),
  };

  return [...stories, ...events, ...pages, settings];
}
