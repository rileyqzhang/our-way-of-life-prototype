import type { LocaleCode, LocaleKind, LocaleValue } from "@/lib/translate/types";

export const TRANSLATABLE_TYPES = [
  "story",
  "homePage",
  "aboutPage",
  "storyPage",
  "collectionPage",
  "collection",
  "teamMember",
  "publication",
  "timelineEvent",
  "survey",
  "siteSettings",
  "researchAccessPage",
  "researchMethodologyPage",
  "researchPublicationsPage",
  "page",
] as const;

export type TranslatableType = (typeof TRANSLATABLE_TYPES)[number];

const LOCALE_TYPES = new Set([
  "localeString",
  "localeText",
  "localeBlock",
  "localeHighlightTitle",
  "storySectionText",
]);

export function isTranslatableType(type: string): type is TranslatableType {
  return (TRANSLATABLE_TYPES as readonly string[]).includes(type);
}

/** Legacy home title split fields. The site reads only heroTitle. */
export const LEGACY_HOME_TITLE_FIELDS = [
  "heroTitleLead",
  "heroTitleAccent",
  "heroTitleEnd",
  "heroTitleStart",
  "heroTitleHighlight",
] as const;

function isLegacyHomeTitlePath(path: string) {
  return (LEGACY_HOME_TITLE_FIELDS as readonly string[]).includes(path);
}

export function sourceLanguageFor(doc: { _type?: string; originalLanguage?: string }): LocaleCode {
  if (doc._type === "story") {
    const value = doc.originalLanguage?.trim();
    if (value === "en" || value === "es" || value === "zh") return value;
    return "en";
  }
  return "en";
}

export function kindFromType(type: string | undefined, sample: unknown): LocaleKind {
  if (type === "localeString") return "string";
  if (type === "localeText") return "text";
  if (type === "localeBlock") return "block";
  if (type === "localeHighlightTitle") return "highlightTitle";
  if (type === "storySectionText") return "sectionText";
  if (typeof sample === "string") return "string";
  if (Array.isArray(sample)) {
    const hasImage = sample.some((block) => block && typeof block === "object" && (block as { _type?: string })._type === "storyImage");
    return hasImage ? "sectionText" : "block";
  }
  return "text";
}

export function isLocaleObject(value: unknown): value is LocaleValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as LocaleValue;
  if (row._type && LOCALE_TYPES.has(row._type)) return true;
  const hasLang = "en" in row || "es" in row || "zh" in row;
  if (!hasLang) return false;
  const sample = row.en ?? row.es ?? row.zh;
  return typeof sample === "string" || Array.isArray(sample) || sample == null;
}

export type FoundLocaleField = {
  path: string;
  kind: LocaleKind;
  locale: LocaleValue;
};

/**
 * Walk a Sanity document and collect locale_* objects.
 * Array paths prefer `_key` when present: segments[_key=="abc"].quote
 */
export function collectLocaleFields(doc: Record<string, unknown>, basePath = ""): FoundLocaleField[] {
  const found: FoundLocaleField[] = [];

  const visit = (value: unknown, path: string) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (!item || typeof item !== "object") return;
        const key = (item as { _key?: string })._key;
        const segment = key ? `${path}[_key=="${key}"]` : `${path}[${index}]`;
        visit(item, segment);
      });
      return;
    }
    if (isLocaleObject(value)) {
      if (isLegacyHomeTitlePath(path)) return;
      const sample = value.en ?? value.es ?? value.zh;
      found.push({
        path,
        kind: kindFromType(value._type, sample),
        locale: value,
      });
      return;
    }
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith("_")) continue;
      if (key === "i18n") continue;
      const next = path ? `${path}.${key}` : key;
      visit(nested, next);
    }
  };

  visit(doc, basePath);
  // Root visit with empty path yields ".field" — fix by visiting keys of doc directly
  return found.filter((item) => item.path !== "");
}

/** Collect from a full document object (skips _id/_type etc. automatically via walk). */
export function collectFromDocument(doc: Record<string, unknown>): FoundLocaleField[] {
  const found: FoundLocaleField[] = [];
  for (const [key, value] of Object.entries(doc)) {
    if (key.startsWith("_")) continue;
    const walk = (node: unknown, path: string) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        node.forEach((item, index) => {
          if (!item || typeof item !== "object") return;
          const itemKey = (item as { _key?: string })._key;
          const segment = itemKey ? `${path}[_key=="${itemKey}"]` : `${path}[${index}]`;
          walk(item, segment);
        });
        return;
      }
      if (isLocaleObject(node)) {
        if (isLegacyHomeTitlePath(path)) return;
        const sample = node.en ?? node.es ?? node.zh;
        found.push({ path, kind: kindFromType(node._type, sample), locale: node });
        return;
      }
      for (const [childKey, child] of Object.entries(node as Record<string, unknown>)) {
        if (childKey.startsWith("_") || childKey === "i18n") continue;
        walk(child, `${path}.${childKey}`);
      }
    };
    walk(value, key);
  }
  return found;
}
