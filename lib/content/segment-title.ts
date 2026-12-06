const TIMELINE_TITLE_WORDS = 8;

export function truncateAtWordBoundary(text: string, maxWords = TIMELINE_TITLE_WORDS) {
  const normalized = text.trim();
  if (!normalized || maxWords < 1) return "";
  const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  let words = 0;
  let end = 0;
  for (const part of segmenter.segment(normalized)) {
    if (!part.isWordLike) continue;
    words += 1;
    end = part.index + part.segment.length;
    if (words === maxWords) break;
  }
  if (words < maxWords || end >= normalized.length) return normalized;
  return `${normalized.slice(0, end).trimEnd()}…`;
}

const QUOTATION_MARK = /["“”«»„‟]/;
const WRAPPED_SINGLE_QUOTE = /^[‘’].+[‘’]$/;
const OPEN_QUOTES = new Set(['"', "“", "«", "„", "‟"]);
const CLOSE_QUOTES = new Set(['"', "”", "»"]);

export function titleHasQuotationMarks(title: string) {
  const text = title.trim();
  return QUOTATION_MARK.test(text) || WRAPPED_SINGLE_QUOTE.test(text);
}

/** Remove a matching quote pair wrapped around the whole title. Mid-string quotes stay. */
export function stripWrappingQuotes(title: string) {
  let text = title.trim();
  for (let i = 0; i < 4; i += 1) {
    if (text.length < 2) break;
    const first = text[0];
    const last = text[text.length - 1];
    if (!OPEN_QUOTES.has(first) || !CLOSE_QUOTES.has(last)) break;
    text = text.slice(1, -1).trim();
  }
  return text;
}

export function formatSegmentTitle(title: string) {
  let text = stripWrappingQuotes(title);
  if (text.endsWith(".") && !text.endsWith("...")) text = text.slice(0, -1).trimEnd();
  const chars = [...text];
  const index = chars.findIndex((char) => /\p{L}/u.test(char));
  if (index >= 0) chars[index] = chars[index].toLocaleUpperCase();
  return chars.join("");
}

export function segmentTimelineTitle(shortTitle: string | null | undefined, quote: string | null | undefined) {
  const custom = shortTitle?.trim();
  if (custom) return formatSegmentTitle(custom);
  return truncateAtWordBoundary(formatSegmentTitle(quote ?? ""));
}

/** Hero display: strip residual outer quotes, keep one layer of curly “ ”. */
export function wrapHeroHeadline(raw: string) {
  const text = stripWrappingQuotes(raw);
  if (!text) return "";
  return `“${text}”`;
}

/** Split *emphasis* markers used for mid-quote italics (e.g. *Kuumba*). */
export function splitEmphasisMarkers(text: string) {
  const parts: Array<{ text: string; emphasis: boolean }> = [];
  const pattern = /\*([^*]+)\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      parts.push({ text: text.slice(last, match.index), emphasis: false });
    }
    parts.push({ text: match[1], emphasis: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), emphasis: false });
  if (!parts.length && text) parts.push({ text, emphasis: false });
  return parts;
}

/** Plain-text display: drop *emphasis* markers without changing card chrome. */
export function stripEmphasisMarkers(text: string) {
  return text.replace(/\*([^*]+)\*/g, "$1");
}
