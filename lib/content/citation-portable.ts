import type { CitationPart, CitationSource } from "@/lib/content/citation";
import { formatCitation } from "@/lib/content/citation";

type Span = { _type: "span"; _key: string; text: string; marks: string[] };
type MarkDef = { _type: "link"; _key: string; href: string };
type Block = {
  _type: "block";
  _key: string;
  style: "normal";
  markDefs: MarkDef[];
  children: Span[];
};

/** Build Sanity portable text from the legacy structured APA fields (migration). */
export function citationSourceToPortableText(source: CitationSource, keyPrefix = "cite"): Block[] {
  const parts = formatCitation(source);
  if (!parts.length) return [];
  return [citationPartsToBlock(parts, keyPrefix)];
}

export function citationPartsToBlock(parts: CitationPart[], keyPrefix = "cite"): Block {
  const children: Span[] = [];
  const markDefs: MarkDef[] = [];
  parts.forEach((part, index) => {
    const spanKey = `${keyPrefix}s${index}`;
    if (part.kind === "text") {
      children.push({ _type: "span", _key: spanKey, text: part.text, marks: [] });
      return;
    }
    if (part.kind === "em") {
      children.push({ _type: "span", _key: spanKey, text: part.text, marks: ["em"] });
      return;
    }
    const linkKey = `${keyPrefix}l${index}`;
    markDefs.push({ _type: "link", _key: linkKey, href: part.href });
    children.push({ _type: "span", _key: spanKey, text: part.text, marks: [linkKey] });
  });
  return {
    _type: "block",
    _key: `${keyPrefix}b0`,
    style: "normal",
    markDefs,
    children,
  };
}

export function portableTextPlain(blocks: unknown): string {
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

const URL_OR_DOI =
  /https?:\/\/[^\s<>"']+|doi:\s*10\.\S+|10\.\d{4,9}\/[-._;()/:A-Z0-9]+/gi;

export function linkHrefForMatch(raw: string): string | null {
  const value = raw.replace(/[.,);:\]]+$/g, "");
  if (/^https?:\/\//i.test(value)) return value;
  const doi = value.replace(/^doi:\s*/i, "");
  if (/^10\.\d{4,9}\//i.test(doi)) return `https://doi.org/${doi}`;
  return null;
}

/** Split plain text into text / link pieces for bare DOIs and URLs. */
export function linkifyPlainSegments(text: string): Array<{ text: string; href?: string }> {
  if (!text) return [];
  const segments: Array<{ text: string; href?: string }> = [];
  let last = 0;
  const matches = text.matchAll(URL_OR_DOI);
  for (const match of matches) {
    const start = match.index ?? 0;
    if (start > last) segments.push({ text: text.slice(last, start) });
    const raw = match[0];
    const trailing = raw.match(/[.,);:\]]+$/)?.[0] || "";
    const core = trailing ? raw.slice(0, -trailing.length) : raw;
    const href = linkHrefForMatch(core);
    if (href) segments.push({ text: core, href });
    else segments.push({ text: core });
    if (trailing) segments.push({ text: trailing });
    last = start + raw.length;
  }
  if (last < text.length) segments.push({ text: text.slice(last) });
  return segments.length ? segments : [{ text }];
}
