import type { Locale } from "@/lib/i18n";
import type { LocalizedText } from "@/lib/timeline/types";

export type HomeTitleSpan = {
  _type: "span";
  _key: string;
  text: string;
  marks?: string[];
};

export type HomeTitleBlock = {
  _type: "block";
  _key: string;
  style: "normal";
  markDefs: [];
  children: HomeTitleSpan[];
};

export type LocalizedHomeTitle = {
  en: HomeTitleBlock[];
  es: HomeTitleBlock[];
  zh: HomeTitleBlock[];
};

const LANGS = ["en", "es", "zh"] as const;

function key(prefix: string, part: string) {
  return `${prefix}${part}`;
}

/** Join lead / accent / end the way the home hero used to assemble them. */
export function joinTitleParts(lead: string, accent: string, end: string, lang: Locale) {
  const leadText = lead.trim();
  const accentText = accent.trim();
  const endText = end.trim();
  const mid = lang === "zh" ? `${leadText}${accentText}` : [leadText, accentText].filter(Boolean).join(" ");
  if (!endText) return mid;
  return lang === "zh" ? `${mid}${endText}` : `${mid} ${endText}`;
}

export function titleBlocksFromParts(
  lead: string,
  accent: string,
  end: string,
  lang: Locale,
  keyPrefix = "ht",
): HomeTitleBlock[] {
  const leadText = lead.trim();
  const accentText = accent.trim();
  const endText = end.trim();
  const children: HomeTitleSpan[] = [];

  if (leadText) {
    children.push({
      _type: "span",
      _key: key(keyPrefix, `${lang}l`),
      text: lang === "zh" || !accentText ? leadText : `${leadText} `,
      marks: [],
    });
  }

  if (accentText) {
    children.push({
      _type: "span",
      _key: key(keyPrefix, `${lang}a`),
      text: accentText,
      marks: ["highlight"],
    });
  }

  if (endText) {
    children.push({
      _type: "span",
      _key: key(keyPrefix, `${lang}e`),
      text: lang === "zh" ? endText : ` ${endText}`,
      marks: [],
    });
  }

  if (!children.length) return [];

  return [
    {
      _type: "block",
      _key: key(keyPrefix, `${lang}b`),
      style: "normal",
      markDefs: [],
      children,
    },
  ];
}

export function localeTitleFromParts(
  lead: LocalizedText,
  accent: LocalizedText,
  end: LocalizedText,
  keyPrefix = "ht",
): LocalizedHomeTitle {
  return {
    en: titleBlocksFromParts(lead.en, accent.en, end.en, "en", keyPrefix),
    es: titleBlocksFromParts(lead.es, accent.es, end.es, "es", keyPrefix),
    zh: titleBlocksFromParts(lead.zh, accent.zh, end.zh, "zh", keyPrefix),
  };
}

export function plainTitle(blocks: unknown[] | null | undefined) {
  if (!Array.isArray(blocks)) return "";
  const parts: string[] = [];
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const children = (block as { children?: unknown }).children;
    if (!Array.isArray(children)) continue;
    for (const child of children) {
      if (!child || typeof child !== "object") continue;
      const text = (child as { text?: unknown }).text;
      if (typeof text === "string") parts.push(text);
    }
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}

export function highlightedPhrases(blocks: unknown[] | null | undefined) {
  if (!Array.isArray(blocks)) return [] as string[];
  const phrases: string[] = [];
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const children = (block as { children?: unknown }).children;
    if (!Array.isArray(children)) continue;
    for (const child of children) {
      if (!child || typeof child !== "object") continue;
      const text = (child as { text?: unknown }).text;
      const marks = (child as { marks?: unknown }).marks;
      if (typeof text !== "string" || !text) continue;
      if (Array.isArray(marks) && marks.includes("highlight")) phrases.push(text.trim());
    }
  }
  return phrases;
}

export function hasTitleBlocks(value: { en?: unknown; es?: unknown; zh?: unknown } | null | undefined) {
  if (!value || typeof value !== "object") return false;
  return LANGS.some((lang) => Array.isArray(value[lang]) && value[lang]!.length > 0);
}

export function localeHomeTitle(
  value: unknown,
  fallback: LocalizedHomeTitle,
): LocalizedHomeTitle {
  if (!value || typeof value !== "object") return fallback;
  const item = value as { en?: unknown; es?: unknown; zh?: unknown };
  return {
    en: Array.isArray(item.en) && item.en.length ? (item.en as HomeTitleBlock[]) : fallback.en,
    es: Array.isArray(item.es) && item.es.length ? (item.es as HomeTitleBlock[]) : fallback.es,
    zh: Array.isArray(item.zh) && item.zh.length ? (item.zh as HomeTitleBlock[]) : fallback.zh,
  };
}
