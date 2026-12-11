import { lifeStages, lifeStageTitle, type LifeStage } from "@/cms/schemaTypes/lifeStage";
import { formatSegmentTitle, segmentTimelineTitle } from "@/lib/content/segment-title";
import { localePreference, resolvePlain } from "@/lib/content/text";
import type { Locale } from "@/lib/i18n";

export type StoryText = { en?: string | null; es?: string | null; zh?: string | null } | null | undefined;

export type StoryBlock = {
  _key?: string;
  _type?: string;
  style?: string;
  listItem?: string;
  level?: number;
  children?: { _key?: string; _type?: string; text?: string; marks?: string[] }[];
  markDefs?: { _key?: string; _type?: string; href?: string }[];
  src?: string | null;
  width?: number | null;
  height?: number | null;
  alt?: string | null;
};

export type StoryBlocks = { en?: StoryBlock[] | null; es?: StoryBlock[] | null; zh?: StoryBlock[] | null } | null | undefined;

export type StorySegmentSource = {
  _key?: string | null;
  quote?: StoryText;
  isQuote?: boolean | null;
  shortTitle?: StoryText;
  body?: StoryBlocks;
  lifeStage?: string | null;
};

export type StorySegmentView = {
  id: string;
  stage: LifeStage;
  title: string;
  titleLang: Locale;
  isQuote: boolean;
  timelineTitle: string;
  timelineLang: Locale;
  body: StoryBlock[];
  bodyLang: Locale;
};

export type StoryStageView = {
  id: LifeStage;
  title: string;
  empty: boolean;
  segments: StorySegmentView[];
};

export function localizedPlain(value: StoryText, lang: Locale, original?: Locale | string | null) {
  return resolvePlain(value || undefined, lang, original).text;
}

/** Resolve plain story text with lang → originalLanguage → en → any. */
export function browseText(value: StoryText, lang: Locale, original?: Locale | string | null) {
  return resolvePlain(value || undefined, lang, original);
}

export function blockText(blocks: StoryBlock[] | null | undefined) {
  return (blocks || []).reduce(
    (total, block) => total + (block.children || []).reduce((sum, child) => sum + (child.text || "").length, 0),
    0,
  );
}

export function resolveLocalizedBlocks(
  value: StoryBlocks,
  lang: Locale,
  original?: Locale | string | null,
): { blocks: StoryBlock[]; lang: Locale } {
  for (const locale of localePreference(lang, original)) {
    const preferred = value?.[locale] || [];
    if (blockText(preferred) > 0) return { blocks: preferred, lang: locale };
  }
  return { blocks: [], lang };
}

export function localizedBlocks(value: StoryBlocks, lang: Locale, original?: Locale | string | null) {
  return resolveLocalizedBlocks(value, lang, original).blocks;
}

export function portablePlain(blocks: StoryBlock[] | null | undefined) {
  return (blocks || [])
    .map((block) => (block.children || []).map((child) => child.text || "").join("").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function segmentAnchorId(englishQuote: string, key: string) {
  const slug = englishQuote
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return `segment-${slug || key || "section"}`;
}

function stageOf(value: string | null | undefined): LifeStage | null {
  return lifeStages.some((stage) => stage.value === value) ? (value as LifeStage) : null;
}

/**
 * Group segments for the story page.
 * Content fields follow URL lang with originalLanguage fallback; stage chrome labels stay in `lang`.
 */
export function groupStorySegments(
  segments: StorySegmentSource[] | null | undefined,
  lang: Locale,
  original?: Locale | string | null,
): StoryStageView[] {
  const grouped = new Map<LifeStage, StorySegmentView[]>();
  for (const stage of lifeStages) grouped.set(stage.value, []);
  const used = new Set<string>();

  (segments || []).forEach((segment, index) => {
    const stage = stageOf(segment.lifeStage);
    if (!stage) return;
    const key = segment._key?.trim() || `segment-${index + 1}`;
    const title = browseText(segment.quote, lang, original);
    const quote = title.text;
    const englishQuote = segment.quote?.en?.trim() || quote;
    const short = browseText(segment.shortTitle, lang, original);
    const shortTitle = short.text;
    const bodyResolved = resolveLocalizedBlocks(segment.body, lang, original);
    if (!quote && !shortTitle && blockText(bodyResolved.blocks) === 0) return;
    let id = segmentAnchorId(englishQuote, key);
    if (used.has(id)) id = `${id}-${key}`;
    used.add(id);
    grouped.get(stage)?.push({
      id,
      stage,
      title: formatSegmentTitle(quote),
      titleLang: title.lang,
      isQuote: segment.isQuote === true,
      timelineTitle: segmentTimelineTitle(shortTitle, quote),
      timelineLang: shortTitle ? short.lang : title.lang,
      body: bodyResolved.blocks,
      bodyLang: bodyResolved.lang,
    });
  });

  return lifeStages.map((stage) => {
    const items = grouped.get(stage.value) || [];
    return {
      id: stage.value,
      title: lifeStageTitle(stage.value, lang) || stage.title,
      empty: items.length === 0,
      segments: items,
    };
  });
}
