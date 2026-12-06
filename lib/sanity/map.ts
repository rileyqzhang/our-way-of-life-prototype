import { mergeCollectionPage, storyCollectionSlug, type ArchiveCollection, type CollectionPageCopy } from "@/lib/content/collections";
import type { PageDocument, SiteSettings } from "@/lib/content/copy";
import { localPages, localSettings } from "@/lib/content/copy";
import type { ArchiveStory, Photo, PreparedTimelineEvent, StoryArticleBlock } from "@/lib/content/derive";
import { portraitAlt } from "@/lib/content/derive";
import { structuredFromBlocks } from "@/lib/timeline/from-blocks";
import type {
  LocalizedText,
  TimelineBlock,
  TimelineEvent,
  TimelineMedia,
  TimelineParticipantEntry,
  TimelineSource,
  TimelineStructuredEvent,
} from "@/lib/timeline/types";
import { hotspotObjectPosition, sanityImageUrl } from "@/lib/sanity/image";

type LocaleValue = Partial<LocalizedText> | null | undefined;

type SanityImage = {
  asset?: { _ref?: string } | null;
  hotspot?: { x?: number; y?: number; height?: number; width?: number } | null;
  crop?: { top?: number; bottom?: number; left?: number; right?: number } | null;
} | null;

type SanityBlock = {
  _type?: string;
  text?: LocaleValue;
  emphasis?: "caption";
  participantCode?: string;
  externalHref?: string;
  legacySrc?: string;
  image?: SanityImage;
  imageAlt?: LocaleValue;
  caption?: LocaleValue;
  title?: LocaleValue;
  storySlug?: string;
  description?: LocaleValue;
  domain?: string;
  linkImage?: SanityImage;
  src?: string;
  videoTitle?: string;
};

type SanityMedia = {
  _type?: string;
  src?: string;
  videoTitle?: string;
  image?: SanityImage;
  legacySrc?: string;
  alt?: LocaleValue;
  caption?: LocaleValue;
};

type SanitySource = {
  externalHref?: string;
  title?: LocaleValue;
  description?: LocaleValue;
  domain?: string;
  linkImage?: SanityImage;
  legacySrc?: string;
  imageAlt?: LocaleValue;
};

type SanityParticipant = {
  code?: string;
  participantCode?: string;
  storySlug?: string;
  quote?: LocaleValue;
  narrative?: LocaleValue;
};

type SanityEvent = {
  id?: string;
  date?: string;
  title?: LocaleValue;
  displayOrder?: number;
  intro?: LocaleValue;
  media?: SanityMedia[] | null;
  sources?: SanitySource[] | null;
  participants?: SanityParticipant[] | null;
  blocks?: SanityBlock[] | null;
};

type SanityPhoto = {
  image?: SanityImage;
  legacySrc?: string;
  alt?: LocaleValue;
  credit?: LocaleValue;
  creditUrl?: string;
  licenseUrl?: string;
  caption?: LocaleValue;
  source?: string;
  usagePermission?: string;
};

type SanityCollection = {
  slug?: string;
  name?: LocaleValue;
  description?: LocaleValue;
  displayOrder?: number;
  cover?: { asset?: { _ref?: string }; alt?: LocaleValue } | null;
};

type SanityCollectionPage = { backLabel?: LocaleValue; eyebrow?: LocaleValue; titleSuffix?: LocaleValue };

type SanityStory = {
  slug?: string;
  participantCode?: string;
  collection?: string;
  communitySlug?: string;
  title?: LocaleValue;
  overview?: { en?: StoryArticleBlock[] | null; es?: StoryArticleBlock[] | null; zh?: StoryArticleBlock[] | null } | null;
  body?: LocaleValue;
  article?: { en?: StoryArticleBlock[] | null; es?: StoryArticleBlock[] | null; zh?: StoryArticleBlock[] | null } | null;
  location?: LocaleValue;
  externalHref?: string;
  published?: boolean;
  photographs?: SanityPhoto[] | null;
  headline?: LocaleValue;
  cardIntro?: LocaleValue;
  hasSegments?: boolean;
  quotations?: { text?: LocaleValue; eventId?: string; eventDate?: string; eventTitle?: LocaleValue }[] | null;
  relatedEvents?: { id?: string; date?: string; title?: LocaleValue }[] | null;
};

type SanityPage = { slug?: string; title?: LocaleValue; summary?: LocaleValue; body?: LocaleValue };

export type SanitySettings = {
  siteName?: LocaleValue;
  contactEmail?: string;
  accessibilityUrl?: string;
  navigation?: { label?: LocaleValue; path?: string }[] | null;
};

export type SanityArchive = {
  collections?: SanityCollection[] | null;
  collectionPage?: SanityCollectionPage | null;
  timeline?: SanityEvent[] | null;
  stories?: SanityStory[] | null;
  pages?: SanityPage[] | null;
  settings?: SanitySettings | null;
};

function locale(value: LocaleValue): LocalizedText {
  return { en: value?.en || "", es: value?.es || "", zh: value?.zh || "" };
}

function photoSrc(
  image: SanityImage | undefined,
  legacySrc: string | undefined,
  width: number,
  height?: number,
) {
  return sanityImageUrl(image, height ? { width, height } : { width }) || legacySrc || "";
}

function mapPhoto(photo: SanityPhoto, code: string): Photo | null {
  // Card media is landscape (~10:7). Crop with hotspot so portrait stand-ins keep the street subject.
  const src = photoSrc(photo.image, photo.legacySrc, 1280, 896);
  if (!src) return null;
  const alt = locale(photo.alt);
  return {
    src,
    alt: alt.en || alt.es || alt.zh ? alt : portraitAlt(code),
    credit: photo.credit ? locale(photo.credit) : undefined,
    creditUrl: photo.creditUrl || undefined,
    licenseUrl: photo.licenseUrl || undefined,
    caption: photo.caption ? locale(photo.caption) : undefined,
    source: photo.source || undefined,
    usagePermission: photo.usagePermission || undefined,
    objectPosition: hotspotObjectPosition(photo.image?.hotspot),
  };
}

function mapBlock(block: SanityBlock): TimelineBlock | null {
  if (block._type === "timelineParagraph") {
    return { type: "paragraph", text: locale(block.text), emphasis: block.emphasis };
  }

  if (block._type === "timelineParticipant") {
    const code = block.participantCode || "";
    const slug = block.storySlug || code.toLowerCase();
    return {
      type: "participant",
      code,
      // Story links are resolved at render time from Sanity story slugs — never ship old-archive URLs.
      href: "",
      avatar: photoSrc(block.image, block.legacySrc, 240),
      title: locale(block.title),
      slug,
      imageAlt: block.imageAlt ? locale(block.imageAlt) : portraitAlt(code),
      caption: block.caption ? locale(block.caption) : undefined,
    };
  }

  if (block._type === "timelineVideo" && block.src) {
    return { type: "video", src: block.src, title: block.videoTitle || "Video" };
  }

  if (block._type === "timelineLink" && block.externalHref) {
    return {
      type: "link",
      href: block.externalHref,
      image: photoSrc(block.linkImage, block.legacySrc, 800),
      imageAlt: locale(block.imageAlt).en || locale(block.title).en,
      title: locale(block.title),
      description: locale(block.description),
      domain: block.domain || "",
    };
  }

  return null;
}

function mapMedia(item: SanityMedia): TimelineMedia | null {
  const caption = item.caption ? locale(item.caption) : undefined;
  if (item._type === "timelineMediaVideo" || item.src) {
    if (!item.src) return null;
    return { type: "video", src: item.src, title: item.videoTitle || "Video", caption };
  }
  const src = photoSrc(item.image, item.legacySrc, 1200);
  if (!src) return null;
  return { type: "image", src, alt: locale(item.alt), caption };
}

function mapSource(item: SanitySource): TimelineSource | null {
  if (!item.externalHref) return null;
  return {
    href: item.externalHref,
    title: locale(item.title),
    description: item.description ? locale(item.description) : undefined,
    domain: item.domain || undefined,
    image: photoSrc(item.linkImage, item.legacySrc, 800) || undefined,
    imageAlt: item.imageAlt ? locale(item.imageAlt).en : undefined,
  };
}

function mapParticipant(item: SanityParticipant): TimelineParticipantEntry | null {
  const code = (item.code || item.participantCode || "").trim();
  if (!code && !item.storySlug) return null;
  return {
    code: code || (item.storySlug || "").toUpperCase(),
    slug: item.storySlug || undefined,
    quote: item.quote ? locale(item.quote) : undefined,
    narrative: item.narrative ? locale(item.narrative) : undefined,
  };
}

function isStructuredEvent(event: SanityEvent) {
  return Boolean(event.intro || event.media?.length || event.sources?.length || event.participants?.length);
}

export function mapTimeline(events: SanityEvent[] | null | undefined): PreparedTimelineEvent[] {
  return (events || [])
    .filter((event) => event.id && event.title)
    .map((event, index) => {
      const displayOrder = event.displayOrder ?? index;
      if (isStructuredEvent(event)) {
        const structured: TimelineStructuredEvent = {
          id: event.id as string,
          date: event.date || "",
          title: locale(event.title),
          displayOrder,
          intro: event.intro ? locale(event.intro) : undefined,
          media: (event.media || []).map(mapMedia).filter((item): item is TimelineMedia => Boolean(item)),
          sources: (event.sources || []).map(mapSource).filter((item): item is TimelineSource => Boolean(item)),
          participants: (event.participants || [])
            .map(mapParticipant)
            .filter((item): item is TimelineParticipantEntry => Boolean(item)),
        };
        return structured;
      }

      const legacy: TimelineEvent = {
        id: event.id as string,
        date: event.date || "",
        title: locale(event.title),
        blocks: (event.blocks || []).map(mapBlock).filter((block): block is TimelineBlock => Boolean(block)),
      };
      return structuredFromBlocks(legacy, displayOrder).structured;
    });
}

function plainBlocks(blocks: StoryArticleBlock[] | null | undefined) {
  return (blocks || [])
    .map((block) => (block.children || []).map((child) => child.text || "").join("").trim())
    .filter(Boolean)
    .join("\n\n");
}

function mapOverview(overview: SanityStory["overview"]): LocalizedText | undefined {
  const text = {
    en: plainBlocks(overview?.en),
    es: plainBlocks(overview?.es),
    zh: plainBlocks(overview?.zh),
  };
  return text.en || text.es || text.zh ? text : undefined;
}

function mapArticle(article: SanityStory["article"]): ArchiveStory["article"] {
  const en = article?.en || [];
  const es = article?.es || [];
  const zh = article?.zh || [];
  if (!en.length && !es.length && !zh.length) return undefined;
  return { en, es, zh };
}

export function mapCollections(collections: SanityCollection[] | null | undefined): ArchiveCollection[] {
  return (collections || [])
    .filter((collection) => collection.slug && (collection.name?.en || collection.name?.es || collection.name?.zh))
    .map((collection) => {
      const alt = locale(collection.cover?.alt);
      return {
        slug: collection.slug as string,
        name: locale(collection.name),
        description: locale(collection.description),
        label: { en: "", es: "", zh: "" },
        image: sanityImageUrl(collection.cover, 1200) || undefined,
        imageAlt: alt,
        displayOrder: collection.displayOrder ?? 0,
      };
    });
}

export function mapCollectionPage(page: SanityCollectionPage | null | undefined): CollectionPageCopy {
  return mergeCollectionPage(
    page ? { backLabel: locale(page.backLabel), eyebrow: locale(page.eyebrow), titleSuffix: locale(page.titleSuffix) } : null,
  );
}

export function mapStories(stories: SanityStory[] | null | undefined): ArchiveStory[] {
  return (stories || [])
    .filter((story) => story.slug && story.participantCode)
    .map((story) => {
      const code = story.participantCode as string;
      return {
        slug: story.slug as string,
        participantCode: code,
        title: { en: code, es: code, zh: code },
        overview: mapOverview(story.overview),
        body: story.body && (story.body.en || story.body.es || story.body.zh) ? locale(story.body) : undefined,
        article: mapArticle(story.article),
        location: story.location && (story.location.en || story.location.es || story.location.zh) ? locale(story.location) : undefined,
        photographs: (story.photographs || []).map((photo) => mapPhoto(photo, code)).filter((photo): photo is Photo => Boolean(photo)),
        headline: story.headline && (story.headline.en || story.headline.es || story.headline.zh) ? locale(story.headline) : undefined,
        cardIntro: story.cardIntro && (story.cardIntro.en || story.cardIntro.es || story.cardIntro.zh) ? locale(story.cardIntro) : undefined,
        quotations: (story.quotations || [])
          .filter((quotation) => quotation.text && (quotation.text.en || quotation.text.es || quotation.text.zh))
          .map((quotation) => ({
            text: locale(quotation.text),
            eventId: quotation.eventId || "",
            eventDate: quotation.eventDate || "",
            eventTitle: locale(quotation.eventTitle),
          })),
        relatedEvents: (story.relatedEvents || [])
          .filter((event) => event.id)
          .map((event) => ({ id: event.id as string, date: event.date || "", title: locale(event.title) })),
        externalHref: story.externalHref || undefined,
        published: story.published !== false,
        hasSegments: story.hasSegments === true,
        collection: storyCollectionSlug(story.communitySlug),
      };
    });
}

export function mapPages(pages: SanityPage[] | null | undefined): PageDocument[] {
  const remote = (pages || [])
    .filter((page) => page.slug && page.title)
    .map((page) => ({
      slug: page.slug as string,
      title: locale(page.title),
      summary: locale(page.summary),
      body: page.body ? locale(page.body) : undefined,
    }));
  if (!remote.length) return localPages;
  const bySlug = new Map(localPages.map((page) => [page.slug, page]));
  for (const page of remote) bySlug.set(page.slug, page);
  return [...bySlug.values()];
}

export function mapSettings(settings: SanitySettings | null | undefined): SiteSettings {
  if (!settings?.navigation?.length) return localSettings;
  return {
    siteName: settings.siteName ? locale(settings.siteName) : localSettings.siteName,
    navigation: settings.navigation
      .filter((item) => item.path && item.label)
      .map((item) => ({ path: item.path as string, label: locale(item.label) })),
    contactEmail: settings.contactEmail || undefined,
    accessibilityUrl: settings.accessibilityUrl || localSettings.accessibilityUrl,
  };
}
