import { legacyCollections, localCollectionPage, type ArchiveCollection, type CollectionPageCopy } from "@/lib/content/collections";
import { localPages, localSettings, type PageDocument, type SiteSettings } from "@/lib/content/copy";
import type { ArchiveStory, PreparedTimelineEvent } from "@/lib/content/derive";

export type ArchiveContent = {
  source: "sanity" | "local";
  timeline: PreparedTimelineEvent[];
  stories: ArchiveStory[];
  collections: ArchiveCollection[];
  collectionPage: CollectionPageCopy;
  pages: PageDocument[];
  settings: SiteSettings;
};

/** Offline / fallback archive. Timeline content lives in Sanity only. */
export function localArchive(): ArchiveContent {
  return {
    source: "local",
    timeline: [],
    stories: [],
    collections: legacyCollections,
    collectionPage: localCollectionPage,
    pages: localPages,
    settings: localSettings,
  };
}
