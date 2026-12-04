import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
import mammoth from "mammoth";
import { chromium, type Browser } from "playwright-core";
import sharp from "sharp";
import { codeKey, dice, plain, score, squash, verdict, type SanitySegment } from "./old-site-match";

loadEnvConfig(process.cwd());

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OLD_SITE = "https://www.ourwayoflifearchive.com/s/stories";
const INVENTORY = "source-documents/old-site-inventory.json";
const CHINESE_DOCX = "source-documents/african-american/Chinese Immigrant Stories/Chinese Immigrant Stories";
const OUT_DIR = "source-documents/story-photos";
const MIN_SIDE = 200;
const SAME_IMAGE_DISTANCE = 6;

type Lang = "en" | "es" | "zh";
export type Story = {
  _id: string;
  participantCode: string;
  slug: string;
  collection: string;
  segments: (SanitySegment & { body?: Record<string, { _type: string; children?: { text?: string }[] }[]> })[];
  cover?: string | null;
};
type SourceSegment = { title: string; paragraphs: string[] };
type Candidate = {
  source: "old-site" | "word";
  sourceUrl: string;
  buffer: Buffer;
  extension: string;
  segmentIndex: number;
  paragraphsBefore: number;
  note?: string;
};
type Status = "use" | "story-not-on-site" | "uncertain" | "excluded";
export type PlannedPhoto = {
  code: string;
  storyId: string;
  lang: Lang;
  file: string;
  source: "old-site" | "word";
  sourceUrl: string;
  width: number;
  height: number;
  orientation: "landscape" | "portrait" | "square";
  sourceSegmentTitle: string;
  sourceParagraphsBefore: number;
  sourceParagraphBefore: string;
  status: Status;
  reason: string;
  segmentKey?: string;
  segmentTitle?: string;
  match?: { title: number; body: number };
  insertAfterParagraph?: number;
  paragraphCount?: number;
  positionEstimated?: boolean;
};

export function client() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("Sanity credentials are missing.");
  return createClient({ projectId, dataset: process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production", apiVersion: "2024-10-01", token, useCdn: false, perspective: "published" });
}

export function storyLang(story: Story): Lang {
  const counts = { en: 0, es: 0, zh: 0 };
  for (const segment of story.segments) for (const lang of ["en", "es", "zh"] as const) counts[lang] += segment.body?.[lang]?.length || 0;
  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] as Lang) || "en";
}

export function paragraphs(segment: Story["segments"][number], lang: Lang) {
  return (segment.body?.[lang] || []).filter((block) => block._type === "block").map((block) => plain(block.children));
}

export function orientation(width: number, height: number) {
  const ratio = width / height;
  if (ratio > 1.08) return "landscape" as const;
  if (ratio < 0.92) return "portrait" as const;
  return "square" as const;
}

export async function dHash(buffer: Buffer) {
  const pixels = await sharp(buffer).rotate().grayscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let bits = "";
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) bits += pixels[y * 9 + x] > pixels[y * 9 + x + 1] ? "1" : "0";
  return bits;
}

export function distance(a: string, b: string) {
  let count = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) count += 1;
  return count;
}

export async function fetchBuffer(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

export async function scrapeOldSite(browser: Browser, url: string) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript("window.__name = (fn) => fn;");
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 45_000 });
    for (let i = 0; i < 150; i += 1) {
      const atEnd = await page.evaluate(() => {
        for (const img of document.querySelectorAll("img[loading=lazy]")) (img as HTMLImageElement).loading = "eager";
        window.scrollBy(0, 400);
        return window.scrollY + window.innerHeight >= document.body.scrollHeight - 5;
      });
      await page.waitForTimeout(500);
      if (atEnd) break;
    }
    await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(2500);
    return await page.evaluate(() => {
      const clean = (text: string) => text.replace(/\s+/g, " ").trim();
      const outside = (el: Element) => !el.closest("header, nav, footer, [class*=cart], [class*=Cart], [class*=heading-content]");
      const top = (el: Element) => el.getBoundingClientRect().top + window.scrollY;
      const blocks = [...document.querySelectorAll("h1, h2, h3, h4, p")]
        .filter(outside)
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => {
          const text = clean(el.textContent || "");
          const bold = clean([...el.querySelectorAll("strong, b")].map((node) => node.textContent || "").join(""));
          const isHeading = /^H[1-4]$/.test(el.tagName) || (el.tagName === "P" && text.length > 0 && text.length < 300 && bold === text);
          return { text, isHeading, top: top(el) };
        })
        .filter((block) => block.text && !/^back to cart$/i.test(block.text) && !/^you don't have any items/i.test(block.text));
      const images: { src: string; top: number; height: number; width: number }[] = [];
      for (const el of [...document.querySelectorAll("*")]) {
        if (!outside(el)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 120 || rect.height < 120) continue;
        let src = "";
        if (el.tagName === "IMG") src = (el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src;
        else {
          const background = getComputedStyle(el).backgroundImage;
          src = background.match(/url\("?([^")]+)"?\)/)?.[1] || "";
        }
        if (!/\/uploads\//.test(src) || /Our%20Way%20of%20Life/i.test(src)) continue;
        images.push({ src, top: rect.top + window.scrollY, height: rect.height, width: rect.width });
      }
      return { blocks, images };
    });
  } finally {
    await page.close();
  }
}

export function oldSiteCandidates(scraped: Awaited<ReturnType<typeof scrapeOldSite>>) {
  const raw: (SourceSegment & { top: number; tops: number[] })[] = [];
  for (const block of scraped.blocks) {
    if (block.isHeading) raw.push({ title: block.text, paragraphs: [], top: block.top, tops: [] });
    else if (raw.length) {
      raw[raw.length - 1].paragraphs.push(block.text);
      raw[raw.length - 1].tops.push(block.top);
    }
  }
  const segments: typeof raw = [];
  for (const segment of raw) if (segment.paragraphs.length || segments.length) segments.push(segment);
  const seen = new Set<string>();
  const candidates: { src: string; segmentIndex: number; paragraphsBefore: number; note?: string }[] = [];
  for (const image of scraped.images) {
    const src = image.src.split("?")[0];
    if (seen.has(src)) continue;
    seen.add(src);
    const center = image.top + image.height / 2;
    let index = -1;
    for (let i = 0; i < segments.length; i += 1) if (segments[i].top <= center) index = i;
    if (index < 0) {
      candidates.push({ src, segmentIndex: -1, paragraphsBefore: 0, note: "photo is above the first story heading" });
      continue;
    }
    const segment = segments[index];
    const next = segments[index + 1];
    const nearBoundary = next && Math.abs(next.top - center) < 60;
    candidates.push({
      src,
      segmentIndex: index,
      paragraphsBefore: segment.tops.filter((paragraphTop) => paragraphTop < image.top).length,
      note: nearBoundary ? "photo sits on the boundary between two stories" : undefined,
    });
  }
  return { segments: segments.map(({ title, paragraphs: body }) => ({ title, paragraphs: body })), candidates };
}

const WORD_HEADING = /^(?:story|historia|故事|照片)\s*[0-9０-９一二三四五六七八九十]+/i;

async function wordCandidates(file: string) {
  const images: { buffer: Buffer; contentType: string }[] = [];
  const { value: html } = await mammoth.convertToHtml(
    { path: file },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        images.push({ buffer: Buffer.from(await image.readAsBase64String(), "base64"), contentType: image.contentType });
        return { src: `photo-marker-${images.length - 1}` };
      }),
    },
  );
  const lines = html
    .replace(/<img[^>]*src="photo-marker-(\d+)"[^>]*\/?>/g, "</p><p>[[photo-marker-$1]]</p><p>")
    .replace(/<\/(p|h\d|li)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const segments: SourceSegment[] = [];
  const candidates: { image: number; segmentIndex: number; paragraphsBefore: number; note?: string }[] = [];
  for (const line of lines) {
    const marker = line.match(/^\[\[photo-marker-(\d+)\]\]$/);
    if (marker) {
      const current = segments.length - 1;
      candidates.push({
        image: Number(marker[1]),
        segmentIndex: current,
        paragraphsBefore: current >= 0 ? segments[current].paragraphs.length : 0,
        note: current < 0 ? "photo is above the first story heading" : undefined,
      });
      continue;
    }
    if (WORD_HEADING.test(line)) segments.push({ title: line.replace(WORD_HEADING, "").replace(/^\s*[:：.．、]\s*/, "").trim() || line, paragraphs: [] });
    else if (/^what is civic participation/i.test(line)) segments.push({ title: line, paragraphs: [] });
    else if (segments.length) segments[segments.length - 1].paragraphs.push(line);
  }
  return { segments, candidates, images };
}

export function extensionFor(contentType: string, url = "") {
  if (/png/i.test(contentType) || /\.png$/i.test(url)) return "png";
  if (/gif/i.test(contentType)) return "gif";
  if (/webp/i.test(contentType)) return "webp";
  return "jpg";
}

export function bestSegment(source: SourceSegment, story: Story) {
  const old = { title: source.title, bodyStart: source.paragraphs.join(" ").split(/\s+/).slice(0, 20).join(" "), bodyWords: 0 };
  if (/[\u4e00-\u9fff]/.test(old.bodyStart)) old.bodyStart = source.paragraphs.join("").slice(0, 60);
  let best: { index: number; title: number; body: number; total: number } | null = null;
  story.segments.forEach((segment, index) => {
    const result = score(old, segment);
    if (!best || result.total > best.total) best = { index, ...result };
  });
  return best as { index: number; title: number; body: number; total: number } | null;
}

export function insertionPoint(sourceSegment: SourceSegment, paragraphsBefore: number, sanityParagraphs: string[]) {
  if (paragraphsBefore <= 0) return { after: 0, estimated: false };
  const previous = squash(sourceSegment.paragraphs[paragraphsBefore - 1] || "").slice(0, 80);
  let bestIndex = -1;
  let bestScore = 0;
  sanityParagraphs.forEach((text, index) => {
    const value = dice(previous, squash(text).slice(0, previous.length));
    if (value > bestScore) {
      bestScore = value;
      bestIndex = index;
    }
  });
  if (bestScore >= 0.6) return { after: bestIndex + 1, estimated: false };
  const ratio = paragraphsBefore / Math.max(1, sourceSegment.paragraphs.length);
  return { after: Math.min(sanityParagraphs.length, Math.round(ratio * sanityParagraphs.length)), estimated: true };
}

async function main() {
  const sanity = client();
  const stories = await sanity.fetch<Story[]>(
    `*[_type=="story" && !(_id in path("drafts.**")) && community->slug.current in ["latine","africanAmerican","chinese"]]{
      _id, participantCode, "slug": slug.current, "collection": community->slug.current, segments,
      "cover": photographs[0].image.asset->url
    } | order(participantCode asc)`,
  );
  const only = process.argv.slice(2).map((code) => code.toUpperCase());
  const inventory = JSON.parse(readFileSync(INVENTORY, "utf8")) as { cards: { code: string; storyUrl: string }[] };
  const docxFiles = readdirSync(CHINESE_DOCX).filter((name) => name.endsWith(".docx"));

  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const planned: PlannedPhoto[] = [];
  const failures: string[] = [];
  try {
    for (const story of stories) {
      const code = story.participantCode.toUpperCase();
      if (only.length && !only.includes(code)) continue;
      const lang = storyLang(story);
      let sourceSegments: SourceSegment[] = [];
      const candidates: Candidate[] = [];
      try {
        if (story.collection === "chinese") {
          const file = docxFiles.find((name) => codeKey(name.replace(/^Final_/, "").replace(/\.docx$/, "")) === codeKey(code));
          if (!file) continue;
          const word = await wordCandidates(join(CHINESE_DOCX, file));
          sourceSegments = word.segments;
          for (const item of word.candidates) {
            const image = word.images[item.image];
            candidates.push({ source: "word", sourceUrl: `${file} → word/media image ${item.image + 1}`, buffer: image.buffer, extension: extensionFor(image.contentType), segmentIndex: item.segmentIndex, paragraphsBefore: item.paragraphsBefore, note: item.note });
          }
        } else {
          const card = inventory.cards.find((entry) => codeKey(entry.code) === codeKey(code));
          const url = card?.storyUrl || `${OLD_SITE}/${story.slug}`;
          const old = oldSiteCandidates(await scrapeOldSite(browser, url));
          sourceSegments = old.segments;
          for (const item of old.candidates) {
            candidates.push({ source: "old-site", sourceUrl: item.src, buffer: await fetchBuffer(item.src), extension: extensionFor("", item.src), segmentIndex: item.segmentIndex, paragraphsBefore: item.paragraphsBefore, note: item.note });
          }
        }
      } catch (error) {
        failures.push(`${code}: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }

      const coverHash = story.cover ? await dHash(await fetchBuffer(`${story.cover}?w=400`)) : null;
      const kept: string[] = [];
      mkdirSync(join(OUT_DIR, code), { recursive: true });
      let number = 0;
      for (const candidate of candidates) {
        const meta = await sharp(candidate.buffer).rotate().metadata();
        const rotated = (meta.orientation || 1) >= 5;
        const width = (rotated ? meta.height : meta.width) || 0;
        const height = (rotated ? meta.width : meta.height) || 0;
        const hash = await dHash(candidate.buffer);
        const sourceSegment = sourceSegments[candidate.segmentIndex];
        number += 1;
        const file = join(OUT_DIR, code, `${String(number).padStart(2, "0")}.${candidate.extension}`);
        writeFileSync(file, candidate.buffer);
        const row: PlannedPhoto = {
          code,
          storyId: story._id,
          lang,
          file,
          source: candidate.source,
          sourceUrl: candidate.sourceUrl,
          width,
          height,
          orientation: orientation(width, height),
          sourceSegmentTitle: sourceSegment?.title || "(none)",
          sourceParagraphsBefore: candidate.paragraphsBefore,
          sourceParagraphBefore: (sourceSegment?.paragraphs[candidate.paragraphsBefore - 1] || "").slice(0, 80),
          status: "use",
          reason: "",
        };
        planned.push(row);
        if (Math.min(width, height) < MIN_SIDE) {
          Object.assign(row, { status: "excluded", reason: `smaller than ${MIN_SIDE}px (icon or decoration)` });
          continue;
        }
        if (coverHash && distance(hash, coverHash) <= SAME_IMAGE_DISTANCE) {
          Object.assign(row, { status: "excluded", reason: "same photo as the card / top image (photographs[0])" });
          continue;
        }
        if (kept.some((other) => distance(hash, other) <= SAME_IMAGE_DISTANCE)) {
          Object.assign(row, { status: "excluded", reason: "duplicate of an earlier photo in this story" });
          continue;
        }
        kept.push(hash);
        if (!sourceSegment) {
          Object.assign(row, { status: "uncertain", reason: candidate.note || "no story heading before this photo" });
          continue;
        }
        const best = bestSegment(sourceSegment, story);
        const status = best ? verdict(best) : "none";
        if (!best || status === "none") {
          const closest = best ? story.segments[best.index] : undefined;
          Object.assign(row, {
            status: "story-not-on-site",
            reason: "the story this photo belongs to is not a section on the website",
            segmentTitle: closest ? closest.quote?.[lang] || "" : undefined,
            match: best ? { title: Number(best.title.toFixed(2)), body: Number(best.body.toFixed(2)) } : undefined,
          });
          continue;
        }
        const segment = story.segments[best.index];
        const sanityParagraphs = paragraphs(segment, lang);
        const point = insertionPoint(sourceSegment, candidate.paragraphsBefore, sanityParagraphs);
        Object.assign(row, {
          segmentKey: segment._key,
          segmentTitle: segment.quote?.[lang] || segment.quote?.en || segment.quote?.es || segment.quote?.zh || "",
          match: { title: Number(best.title.toFixed(2)), body: Number(best.body.toFixed(2)) },
          insertAfterParagraph: point.after,
          paragraphCount: sanityParagraphs.length,
          positionEstimated: point.estimated,
        });
        if (status === "uncertain") Object.assign(row, { status: "uncertain", reason: "section match is not certain" });
        else if (candidate.note) Object.assign(row, { status: "uncertain", reason: candidate.note });
      }
      console.log(`${code}: ${candidates.length} photos found`);
    }
  } finally {
    await browser.close();
  }

  writeFileSync(join(OUT_DIR, "plan.json"), JSON.stringify({ createdAt: new Date().toISOString(), failures, photos: planned }, null, 2));
  writeFileSync(join(OUT_DIR, "plan.md"), report(planned, failures));
  console.log(`Saved ${OUT_DIR}/plan.md and plan.json`);
}

function report(rows: PlannedPhoto[], failures: string[]) {
  const sourceLabel = (row: PlannedPhoto) => (row.source === "word" ? "Word" : "Old site");
  const size = (row: PlannedPhoto) => `${row.width}×${row.height} ${row.orientation}`;
  const position = (row: PlannedPhoto) =>
    row.insertAfterParagraph === undefined ? "" : `after paragraph ${row.insertAfterParagraph} of ${row.paragraphCount}${row.positionEstimated ? " (estimated)" : ""}`;
  const table = (list: PlannedPhoto[], withTarget: boolean) => {
    if (!list.length) return "None.\n";
    const head = withTarget
      ? "| Code | File | Size | Website section | Insert | Source | Source story | Source text just before the photo |\n|---|---|---|---|---|---|---|---|\n"
      : "| Code | File | Size | Source story | Reason | Closest website section | Source |\n|---|---|---|---|---|---|---|\n";
    return (
      head +
      list
        .map((row) =>
          withTarget
            ? `| ${row.code} | ${row.file.split("/").slice(-2).join("/")} | ${size(row)} | ${row.segmentTitle} | ${position(row)} | ${sourceLabel(row)} | ${row.sourceSegmentTitle} | ${row.sourceParagraphBefore || "(start of story)"} |`
            : `| ${row.code} | ${row.file.split("/").slice(-2).join("/")} | ${size(row)} | ${row.sourceSegmentTitle} | ${row.reason} | ${row.segmentTitle ? `${row.segmentTitle} (title ${row.match?.title}, text ${row.match?.body}) ${position(row)}` : ""} | ${sourceLabel(row)} |`,
        )
        .join("\n") +
      "\n"
    );
  };
  const counts = new Map<string, number>();
  for (const row of rows.filter((item) => item.status === "use")) counts.set(row.code, (counts.get(row.code) || 0) + 1);
  return [
    "# Story photos dry run",
    "",
    "Nothing has been written to Sanity.",
    "",
    `Photos to use per person: ${[...counts].map(([code, count]) => `${code} ${count}`).join(", ") || "none"}`,
    "",
    "## 1. Photos that will be used",
    "",
    table(rows.filter((row) => row.status === "use"), true),
    "## 2. Not used: the story is not on the website",
    "",
    table(rows.filter((row) => row.status === "story-not-on-site"), false),
    "## 3. Uncertain: please decide",
    "",
    table(rows.filter((row) => row.status === "uncertain"), false),
    "## Excluded automatically",
    "",
    table(rows.filter((row) => row.status === "excluded"), false),
    failures.length ? `## Failures\n\n${failures.map((line) => `- ${line}`).join("\n")}\n` : "",
  ].join("\n");
}

if (process.argv[1]?.endsWith("story-photos-plan.ts")) main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
