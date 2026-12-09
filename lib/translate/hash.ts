import { createHash } from "node:crypto";

/** Stable JSON for hashing: sort object keys; drop volatile Sanity keys. */
export function stableNormalize(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === "string") return value.replace(/\r\n/g, "\n");
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map(stableNormalize);
  if (typeof value === "object") {
    const input = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(input).sort()) {
      if (key === "_rev" || key === "_updatedAt" || key === "_createdAt" || key === "i18n") continue;
      out[key] = stableNormalize(input[key]);
    }
    return out;
  }
  return String(value);
}

export function contentHash(value: unknown): string {
  const normalized = stableNormalize(value);
  const empty =
    normalized == null ||
    normalized === "" ||
    (Array.isArray(normalized) && normalized.length === 0);
  if (empty) return "";
  const json = JSON.stringify(normalized);
  return createHash("sha256").update(json).digest("hex").slice(0, 32);
}

export function isEmptyLocaleContent(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) {
    if (value.length === 0) return true;
    // Portable text / section text: empty if no text spans and no non-block media? Media-only still "content".
    const text = value
      .map((block) => {
        if (!block || typeof block !== "object") return "";
        const row = block as { _type?: string; children?: { text?: string }[] };
        if (row._type && row._type !== "block") return "x";
        return (row.children || []).map((child) => child.text || "").join("");
      })
      .join("")
      .trim();
    return text === "" && !value.some((block) => block && typeof block === "object" && (block as { _type?: string })._type !== "block");
  }
  return false;
}

export function charCount(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === "string") return value.length;
  if (Array.isArray(value)) {
    return value.reduce((sum, block) => {
      if (!block || typeof block !== "object") return sum;
      const row = block as { _type?: string; children?: { text?: string }[] };
      if (row._type && row._type !== "block") return sum;
      return sum + (row.children || []).reduce((n, child) => n + (child.text?.length || 0), 0);
    }, 0);
  }
  return 0;
}
