import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

const OUT_DIR = "source-documents/translations/export";
const LANGS = ["en", "es", "zh"] as const;
const SINGLETONS = [
  "siteSettings",
  "homePage",
  "collectionPage",
  "researchAccessPage",
  "researchMethodologyPage",
  "researchPublicationsPage",
  "storyPage",
  "shareYourStorySurvey",
];
/** Card browse fields already translated — do not re-export. */
const SKIP_CARD_KEYS = new Set(["headline", "cardIntro", "location"]);

type Lang = (typeof LANGS)[number];
type Span = { _type: string; text?: string; marks?: string[] };
type Block = { _type: string; _key?: string; style?: string; listItem?: string; children?: Span[]; markDefs?: { _key: string; _type: string }[] };
type Localized = Partial<Record<Lang, string | Block[]>> & { _type?: string };
type Segment = { _key: string; quote?: Localized; shortTitle?: Localized; body?: Localized };
type Story = {
  _id: string;
  participantCode: string;
  published?: boolean;
  collection?: string;
  headline?: Localized;
  cardIntro?: Localized;
  overview?: Localized;
  location?: Localized;
  segments?: Segment[];
};
type Field = {
  key: string;
  label: string;
  format: "plain" | "portableText";
  source: string;
  missing: Lang[];
  existing?: Partial<Record<Lang, string>>;
};

function client() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("Sanity credentials are missing.");
  return createClient({
    projectId,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production",
    apiVersion: "2024-10-01",
    token,
    useCdn: false,
    perspective: "drafts",
  });
}

function wrap(text: string, marker: string) {
  const match = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match || !match[2]) return text;
  return `${match[1]}${marker}${match[2]}${marker}${match[3]}`;
}

function spanText(span: Span) {
  let text = span.text || "";
  const marks = span.marks || [];
  if (marks.includes("em")) text = wrap(text, "*");
  if (marks.includes("strong")) text = wrap(text, "**");
  return text;
}

const STYLE_PREFIX: Record<string, string> = { h2: "## ", h3: "### ", blockquote: "> " };

function portableToText(blocks: Block[]) {
  const lines: string[] = [];
  let number = 0;
  for (const block of blocks) {
    if (block._type !== "block") {
      lines.push(`[PHOTO:${block._key}]`);
      number = 0;
      continue;
    }
    const text = (block.children || []).map(spanText).join("");
    let prefix = STYLE_PREFIX[block.style || ""] || "";
    if (block.listItem === "bullet") prefix = "- ";
    if (block.listItem === "number") prefix = `${++number}. `;
    else number = 0;
    lines.push(prefix + text);
  }
  return lines.join("\n");
}

function valueText(value: string | Block[] | undefined) {
  if (!value) return "";
  return typeof value === "string" ? value.trim() : portableToText(value).trim();
}

function hasPhoto(value: string | Block[] | undefined) {
  return Array.isArray(value) && value.some((block) => block._type !== "block");
}

function isLocalized(value: unknown): value is Localized {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).filter((key) => key !== "_type");
  return keys.length > 0 && keys.every((key) => (LANGS as readonly string[]).includes(key));
}

function storyLanguage(story: Story): Lang {
  const counts = { en: 0, es: 0, zh: 0 };
  for (const segment of story.segments || []) for (const lang of LANGS) counts[lang] += valueText(segment.body?.[lang]).length;
  const [best] = (Object.entries(counts) as [Lang, number][]).sort((a, b) => b[1] - a[1]);
  return best && best[1] > 0 ? best[0] : "en";
}

function field(key: string, label: string, value: Localized | undefined, source: Lang, targets: Lang[]): Field | null {
  const text = valueText(value?.[source]);
  if (!text) return null;
  const existing: Partial<Record<Lang, string>> = {};
  const missing: Lang[] = [];
  for (const lang of targets) {
    const current = valueText(value?.[lang]);
    if (current) existing[lang] = current;
    else missing.push(lang);
  }
  const format = Array.isArray(value?.[source]) ? "portableText" : "plain";
  return { key, label, format, source: text, missing, ...(Object.keys(existing).length ? { existing } : {}) };
}

function countWords(text: string) {
  const plain = text.replace(/\[PHOTO:[^\]]+\]/g, " ").replace(/[*#>]/g, " ");
  const han = plain.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length || 0;
  const words = plain.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length || 0;
  return han + words;
}

function exportStory(story: Story) {
  const source = storyLanguage(story);
  const targets = LANGS.filter((lang) => lang !== source);
  const fields: (Field | null)[] = [field("overview", "Overview", story.overview, source, targets)];
  (story.segments || []).forEach((segment, index) => {
    const base = `segments[_key=="${segment._key}"]`;
    const label = `Section ${index + 1}`;
    fields.push(field(`${base}.quote`, `${label} title`, segment.quote, source, targets));
    fields.push(field(`${base}.shortTitle`, `${label} short title`, segment.shortTitle, source, targets));
    fields.push(field(`${base}.body`, `${label} text`, segment.body, source, targets));
  });
  const kept = fields.filter((item): item is Field => Boolean(item && item.missing.length && !SKIP_CARD_KEYS.has(item.key)));
  return {
    file: {
      documentId: story._id.replace(/^drafts\./, ""),
      participantCode: story.participantCode,
      published: Boolean(story.published),
      exportedFromDraft: story._id.startsWith("drafts."),
      sourceLanguage: source,
      targetLanguages: targets,
      keyFormat: "Sanity path of the localized object. Write a translation to `${key}.${language}`. portableText fields use one line per paragraph, **bold**, *italic*, and [PHOTO:key] for a photo block that must stay in place.",
      fields: kept,
    },
    words: kept.reduce((sum, item) => sum + countWords(item.source), 0),
    photos: (story.segments || []).filter((segment) => hasPhoto(segment.body?.[source])).length,
  };
}

function walk(value: unknown, path: string, out: { path: string; value: Localized }[]) {
  if (isLocalized(value)) {
    out.push({ path, value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      const key = item && typeof item === "object" && "_key" in item ? `[_key=="${(item as { _key: string })._key}"]` : `[${index}]`;
      walk(item, `${path}${key}`, out);
    });
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key.startsWith("_")) continue;
      walk(child, path ? `${path}.${key}` : key, out);
    }
  }
}

function exportSite(documents: Record<string, unknown>[]) {
  const entries = [];
  for (const document of documents) {
    const found: { path: string; value: Localized }[] = [];
    walk(document, "", found);
    for (const { path, value } of found) {
      const filled = LANGS.filter((lang) => valueText(value[lang]));
      const missing = LANGS.filter((lang) => !valueText(value[lang]));
      if (!filled.length || !missing.length) continue;
      const source = filled[0];
      const existing = Object.fromEntries(filled.filter((lang) => lang !== source).map((lang) => [lang, valueText(value[lang])]));
      entries.push({
        documentId: String(document._id).replace(/^drafts\./, ""),
        documentType: document._type,
        key: path,
        format: Array.isArray(value[source]) ? "portableText" : "plain",
        sourceLanguage: source,
        source: valueText(value[source]),
        missing,
        ...(Object.keys(existing).length ? { existing } : {}),
      });
    }
  }
  return entries;
}

async function main() {
  const sanity = client();
  const stories = await sanity.fetch<Story[]>(
    `*[_type == "story"] | order(participantCode asc) {
      _id, participantCode, published, collection, overview,
      segments[] { _key, quote, shortTitle, body }
    }`,
  );
  const siteDocs = await sanity.fetch<Record<string, unknown>[]>(
    `*[_type == "collection" || _id in $ids] | order(_type asc, displayOrder asc)`,
    { ids: SINGLETONS },
  );

  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const seen = new Set<string>();
  const summary: { code: string; sourceLanguage: string; words: number }[] = [];
  for (const story of stories) {
    const code = story.participantCode?.trim();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const { file, words } = exportStory(story);
    writeFileSync(join(OUT_DIR, `${code}.json`), `${JSON.stringify(file, null, 2)}\n`);
    summary.push({ code, sourceLanguage: file.sourceLanguage, words });
  }

  const site = exportSite(siteDocs);
  const siteWords = site.reduce((sum, item) => sum + countWords(item.source), 0);
  writeFileSync(
    join(OUT_DIR, "_site.json"),
    `${JSON.stringify({ keyFormat: "Write a translation to `${documentId}` at `${key}.${language}`.", documents: siteDocs.map((doc) => doc._id), fields: site }, null, 2)}\n`,
  );
  summary.push({ code: "_site", sourceLanguage: "mixed", words: siteWords });

  for (const row of summary) console.log(`${row.code}\t${row.sourceLanguage}\t${row.words}`);
  console.log(`TOTAL\t${summary.length} files\t${summary.reduce((sum, row) => sum + row.words, 0)} words`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
