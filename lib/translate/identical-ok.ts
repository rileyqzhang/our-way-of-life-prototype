/**
 * Content that may legitimately be identical across locales
 * (years, numbers, acronyms, proper nouns on a whitelist).
 */

/** Exact plain-text phrases that should not be forced through translation when target === source. */
export const IDENTICAL_OK_WHITELIST = [
  "Black Lives Matter",
  "D.A.R.E.",
  "NVDA",
  "Our Way of Life",
] as const;

function plainFromLocaleValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  const parts: string[] = [];
  for (const block of value) {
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

/** Year, year range, or punctuation/number-only (e.g. 1790, 1954–1968, 3.14). */
export function looksLanguageAgnosticPlain(text: string): boolean {
  const value = text.trim();
  if (!value) return false;

  // Single year or year range (hyphen / en-dash / em-dash).
  if (/^\d{4}$/.test(value)) return true;
  if (/^\d{4}\s*[–—−-]\s*\d{4}$/.test(value)) return true;

  // Digits, spaces, and common numeric/symbolic punctuation only.
  if (/^[\d\s.,;:/%+#$_*~^|\\'"`()[\]{}]*$/.test(value) && /\d/.test(value)) return true;

  // Short all-caps / dotted acronyms (BLM, USA, D.A.R.E., HIV/AIDS).
  if (value.length <= 24 && /^[A-Z0-9][A-Z0-9./&\- ]*$/.test(value) && /[A-Z]/.test(value)) {
    return true;
  }

  return false;
}

export function isWhitelistedIdentical(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  return IDENTICAL_OK_WHITELIST.some((item) => item === normalized);
}

/**
 * True when target===source is expected (do not treat as copied Chinese / force translate).
 */
export function isIdenticalOk(value: unknown): boolean {
  const plain = plainFromLocaleValue(value);
  if (!plain) return false;
  return looksLanguageAgnosticPlain(plain) || isWhitelistedIdentical(plain);
}
