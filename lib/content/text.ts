import { isLocale, locales, type Locale } from "@/lib/i18n";

/** Accepts LocalizedText and looser Sanity/story locale maps (optional/null slots). */
export type LocaleStringMap = {
  en?: string | null;
  es?: string | null;
  zh?: string | null;
} | null | undefined;

/** Prefer page lang, then story original, then English, then any filled locale. */
export function localePreference(lang: Locale, original?: Locale | string | null): Locale[] {
  const order: Locale[] = [];
  const push = (value: Locale | string | null | undefined) => {
    if (!value || !isLocale(value) || order.includes(value)) return;
    order.push(value);
  };
  push(lang);
  push(original);
  push("en");
  for (const locale of locales) push(locale);
  return order;
}

export function pick(value: LocaleStringMap, lang: Locale, original?: Locale | string | null) {
  if (!value) return "";
  for (const locale of localePreference(lang, original)) {
    const text = value[locale]?.trim();
    if (text) return text;
  }
  return "";
}

export function pickRich<T>(
  value: { en?: T[] | null; es?: T[] | null; zh?: T[] | null } | null | undefined,
  lang: Locale,
  original?: Locale | string | null,
) {
  if (!value) return [] as T[];
  for (const locale of localePreference(lang, original)) {
    const items = value[locale];
    if (items && items.length) return items;
  }
  return [] as T[];
}

export function resolvePlain(
  value: LocaleStringMap,
  lang: Locale,
  original?: Locale | string | null,
): { text: string; lang: Locale } {
  if (!value) return { text: "", lang };
  for (const locale of localePreference(lang, original)) {
    const text = value[locale]?.trim();
    if (text) return { text, lang: locale };
  }
  return { text: "", lang };
}

const CLOSERS: Record<string, string> = { "“": "”", "«": "»", '"': '"' };

export function openingQuotation(value: LocaleStringMap, lang: Locale, original?: Locale | string | null) {
  const first = pick(value, lang, original)
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .find(Boolean);
  const opener = first?.[0];
  const closer = opener ? CLOSERS[opener] : undefined;
  if (!first || !closer) return "";
  const end = first.indexOf(closer, 1);
  if (end <= 1) return "";
  return first.slice(0, end + 1);
}
