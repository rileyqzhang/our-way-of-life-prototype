import { cache } from "react";
import { draftMode } from "next/headers";
import { homeDefaults, type HomeContent } from "@/lib/content/home-defaults";
import { localeHomeTitle, type LocalizedHomeTitle } from "@/lib/content/home-title";
import type { LocalizedText } from "@/lib/timeline/types";
import { client, previewClient } from "@/lib/sanity/client";
import { isSanityConfigured } from "@/lib/sanity/env";
import { sanityImageUrl } from "@/lib/sanity/image";
import { homePageQuery } from "@/lib/sanity/queries";

type LocaleValue = Partial<LocalizedText> | null | undefined;
type SanityDoc = Record<string, unknown> & {
  photo?: { asset?: { _ref?: string }; alt?: LocaleValue; dimensions?: { width?: number; height?: number } | null } | null;
  accessibility?: Record<string, unknown> | null;
  heroTitle?: unknown;
};

const emptyTitle: LocalizedHomeTitle = { en: [], es: [], zh: [] };

function locale(value: unknown, fallback: LocalizedText): LocalizedText {
  if (!value || typeof value !== "object") return fallback;
  const item = value as LocaleValue;
  return {
    en: item?.en?.trim() || fallback.en,
    es: item?.es?.trim() || fallback.es,
    zh: item?.zh?.trim() || fallback.zh,
  };
}

function list<F>(
  value: unknown,
  fallback: F[],
  map: (item: Record<string, unknown>, index: number) => F,
): F[] {
  if (!Array.isArray(value)) return fallback;
  return value
    .filter((item) => item && typeof item === "object")
    .map((item, index) => map(item as Record<string, unknown>, index));
}

const empty: LocalizedText = { en: "", es: "", zh: "" };

function mapHome(doc: SanityDoc | null): HomeContent {
  if (!doc) return homeDefaults;
  const d = homeDefaults;
  const a = doc.accessibility || {};
  const field = (key: keyof HomeContent) => locale(doc[key], d[key] as LocalizedText);
  const access = (key: keyof HomeContent["accessibility"]) => locale(a[key], d.accessibility[key] as LocalizedText);
  const photoSrc = sanityImageUrl(doc.photo?.asset?._ref ? doc.photo : null, 1400);
  const dimensions = doc.photo?.dimensions;

  return {
    accessibility: {
      skipLink: access("skipLink"),
      textSize: access("textSize"),
      decreaseText: access("decreaseText"),
      increaseText: access("increaseText"),
      highContrast: access("highContrast"),
      guideButton: access("guideButton"),
      guideTitle: access("guideTitle"),
      guideIntro: access("guideIntro"),
      guideCards: (() => {
        const mapped = list(a.guideCards, d.accessibility.guideCards, (item, index) => {
          const fallback = d.accessibility.guideCards[index];
          return {
            title: locale(item?.title, fallback?.title || empty),
            body: locale(item?.body, fallback?.body || empty),
            linkLabel: locale(item?.linkLabel, fallback?.linkLabel || empty),
            url: typeof item?.url === "string" && item.url ? item.url : fallback?.url || "",
          };
        }).filter((item) => item.url);
        return mapped.length ? mapped : d.accessibility.guideCards;
      })(),
      guideLinkNote: access("guideLinkNote"),
      guideClose: access("guideClose"),
    },
    heroEyebrow: field("heroEyebrow"),
    // Title comes only from Sanity heroTitle — no legacy fields or defaults merge.
    heroTitle: localeHomeTitle(doc.heroTitle, emptyTitle),
    exploreLabel: field("exploreLabel"),
    shareLabel: field("shareLabel"),
    photo: photoSrc && dimensions?.width && dimensions.height
      ? { src: photoSrc, width: dimensions.width, height: dimensions.height, alt: locale(doc.photo?.alt, d.photo.alt) }
      : d.photo,
    photoCaptionLabel: field("photoCaptionLabel"),
    photoCaption: field("photoCaption"),
    volumesEyebrow: field("volumesEyebrow"),
    volumesTitle: field("volumesTitle"),
    timelineEyebrow: field("timelineEyebrow"),
    timelineTitle: field("timelineTitle"),
    timelineParagraphs: list(doc.timelineParagraphs, d.timelineParagraphs, (item, index) =>
      locale(item, d.timelineParagraphs[index] || empty),
    ),
    timelineLinkLabel: field("timelineLinkLabel"),
    timelinePreviewEyebrow: field("timelinePreviewEyebrow"),
    historyEvents: list(doc.historyEvents, d.historyEvents, (item, index) => {
      const fallback = d.historyEvents[index];
      return {
        period: locale(item.period, fallback?.period || empty),
        title: locale(item.title, fallback?.title || empty),
        description: locale(item.description, fallback?.description || empty),
      };
    }),
    contributeEyebrow: field("contributeEyebrow"),
    contributeTitle: field("contributeTitle"),
    contributeBody: field("contributeBody"),
    contributeButton: field("contributeButton"),
    researchEyebrow: field("researchEyebrow"),
    researchTitle: field("researchTitle"),
    researchBody: field("researchBody"),
    resources: list(doc.resources, d.resources, (item, index) => ({
      title: locale(item.title, d.resources[index]?.title || empty),
      path: typeof item.path === "string" ? item.path : d.resources[index]?.path || "",
    })).filter((item) => item.path),
  };
}

async function previewEnabled() {
  try {
    const draft = await draftMode();
    return draft.isEnabled;
  } catch {
    return false;
  }
}

export const getHome = cache(async (): Promise<HomeContent> => {
  if (!client || !isSanityConfigured()) return homeDefaults;
  try {
    const active = (await previewEnabled()) ? previewClient() : client;
    if (!active) return homeDefaults;
    return mapHome(await active.fetch<SanityDoc | null>(homePageQuery));
  } catch (error) {
    console.error("Home page could not be loaded from Sanity.", error);
    return homeDefaults;
  }
});
