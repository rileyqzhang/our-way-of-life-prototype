import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { codeKey } from "./old-site-match";
import {
  bestSegment,
  client,
  dHash,
  distance,
  extensionFor,
  fetchBuffer,
  insertionPoint,
  oldSiteCandidates,
  orientation,
  paragraphs,
  scrapeOldSite,
  storyLang,
  type Story,
} from "./story-photos-plan";
import { verdict } from "./old-site-match";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT_DIR = "source-documents/story-photos";
const PAGE_LIMIT_MS = 90_000;
const SAME_IMAGE_DISTANCE = 6;
const MIN_SIDE = 200;
const CODES = ["ALWE", "AMWE", "CRWE", "EBNJ", "EMWE", "EROWE", "ERWE", "ETNY", "FRNJ", "HSNJ", "JMWE", "LAWE", "LRNJ", "MGNJ", "MMWE", "MVWE", "NRWE", "RHWE", "WPNY", "MLNJ", "SENJ"];
const WORD_IMAGES: Record<string, string> = {
  NRWE: "source-documents/latine/extracted/source-documents-african-american-Latine-Immigrant-Stories-Latine-Immigrant-Stories-NRWE-CLEAN/images",
  AAWE: "source-documents/latine/extracted/source-documents-african-american-Latine-Immigrant-Stories-Latine-Immigrant-Stories-AAWE23-Stories-V1-EDITED-FINAL-edit-Published-/images",
  FRNJ: "source-documents/african-american/extracted/African-American-Stories-FRNJ6-Stories-Elicitation-Final/images",
  MLNJ: "source-documents/african-american/extracted/African-American-Stories-MLNJ-MLNJ-Elicitation-Exercise-Sent-to-participant/images",
};

type ScanPhoto = Record<string, unknown> & { code: string; status: string; file: string };

function withLimit<T>(work: Promise<T>, ms: number) {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${ms / 1000}s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function size(buffer: Buffer) {
  const meta = await sharp(buffer).rotate().metadata();
  const rotated = (meta.orientation || 1) >= 5;
  return { width: (rotated ? meta.height : meta.width) || 0, height: (rotated ? meta.width : meta.height) || 0 };
}

async function main() {
  const sanity = client();
  const stories = await sanity.fetch<Story[]>(
    `*[_type=="story" && !(_id in path("drafts.**")) && upper(participantCode) in $codes]{ _id, participantCode, "slug": slug.current, "collection": community->slug.current, segments, "cover": photographs[0].image.asset->url }`,
    { codes: CODES },
  );
  const inventory = JSON.parse(readFileSync("source-documents/old-site-inventory.json", "utf8")) as { cards: { code: string; storyUrl: string }[] };
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const pages: { code: string; result: string }[] = [];
  const photos: ScanPhoto[] = [];
  const wordChecks: Record<string, unknown>[] = [];
  try {
    for (const code of CODES) {
      const story = stories.find((item) => item.participantCode.toUpperCase() === code);
      if (!story) {
        pages.push({ code, result: "no published story in Sanity" });
        continue;
      }
      const url = inventory.cards.find((card) => codeKey(card.code) === codeKey(code))?.storyUrl || `https://www.ourwayoflifearchive.com/s/stories/${story.slug}`;
      const started = Date.now();
      let old: ReturnType<typeof oldSiteCandidates>;
      try {
        old = oldSiteCandidates(await withLimit(scrapeOldSite(browser, url), PAGE_LIMIT_MS));
      } catch (error) {
        for (const open of browser.contexts().flatMap((context) => context.pages())) await open.close().catch(() => {});
        pages.push({ code, result: `skipped: ${error instanceof Error ? error.message : String(error)}` });
        console.log(`${code}: skipped (${error instanceof Error ? error.message : error})`);
        continue;
      }
      const lang = storyLang(story);
      const coverHash = story.cover ? await dHash(await fetchBuffer(`${story.cover}?w=400`)) : null;
      const oldHashes: { hash: string; file: string; status: string }[] = [];
      mkdirSync(join(OUT_DIR, code), { recursive: true });
      let number = 0;
      for (const candidate of old.candidates) {
        const buffer = await fetchBuffer(candidate.src);
        const { width, height } = await size(buffer);
        const hash = await dHash(buffer);
        number += 1;
        const file = join(OUT_DIR, code, `${String(number).padStart(2, "0")}.${extensionFor("", candidate.src)}`);
        writeFileSync(file, buffer);
        const sourceSegment = old.segments[candidate.segmentIndex];
        const row: ScanPhoto = {
          code, storyId: story._id, lang, file, source: "old-site", sourceUrl: candidate.src, width, height,
          orientation: orientation(width, height), sourceSegmentTitle: sourceSegment?.title || "(none)",
          sourceParagraphsBefore: candidate.paragraphsBefore,
          sourceParagraphBefore: (sourceSegment?.paragraphs[candidate.paragraphsBefore - 1] || "").slice(0, 80),
          status: "use", reason: "",
        };
        photos.push(row);
        if (Math.min(width, height) < MIN_SIDE) Object.assign(row, { status: "excluded", reason: `smaller than ${MIN_SIDE}px` });
        else if (coverHash && distance(hash, coverHash) <= SAME_IMAGE_DISTANCE) Object.assign(row, { status: "excluded", reason: "same photo as the card / top image" });
        else if (oldHashes.some((other) => distance(other.hash, hash) <= SAME_IMAGE_DISTANCE)) Object.assign(row, { status: "excluded", reason: "duplicate of an earlier photo" });
        else if (!sourceSegment) Object.assign(row, { status: "uncertain", reason: candidate.note || "no story heading before this photo" });
        else {
          const best = bestSegment(sourceSegment, story);
          const status = best ? verdict(best) : "none";
          const segment = best ? story.segments[best.index] : undefined;
          const title = segment ? segment.quote?.[lang] || segment.quote?.en || segment.quote?.es || "" : "";
          if (!best || !segment || status === "none") {
            Object.assign(row, { status: "story-not-on-site", reason: "the story this photo belongs to is not a section on the website", segmentTitle: title, match: best && { title: +best.title.toFixed(2), body: +best.body.toFixed(2) } });
          } else {
            const sanityParagraphs = paragraphs(segment, lang);
            const point = insertionPoint(sourceSegment, candidate.paragraphsBefore, sanityParagraphs);
            Object.assign(row, {
              segmentKey: segment._key, segmentTitle: title, match: { title: +best.title.toFixed(2), body: +best.body.toFixed(2) },
              insertAfterParagraph: point.after, paragraphCount: sanityParagraphs.length, positionEstimated: point.estimated,
            });
            if (status === "uncertain") Object.assign(row, { status: "uncertain", reason: "section match is not certain" });
            else if (candidate.note) Object.assign(row, { status: "uncertain", reason: candidate.note });
          }
        }
        oldHashes.push({ hash, file, status: String(row.status) });
      }
      pages.push({ code, result: `${old.candidates.length} photo(s) on the old page, ${Math.round((Date.now() - started) / 1000)}s` });
      console.log(`${code}: ${old.candidates.length} photo(s), ${Math.round((Date.now() - started) / 1000)}s`);

      const wordDir = WORD_IMAGES[code];
      if (wordDir && existsSync(wordDir)) {
        for (const name of readdirSync(wordDir)) {
          const buffer = readFileSync(join(wordDir, name));
          const hash = await dHash(buffer);
          const { width, height } = await size(buffer);
          const sameOld = oldHashes.find((other) => distance(other.hash, hash) <= SAME_IMAGE_DISTANCE);
          const sameCover = coverHash && distance(hash, coverHash) <= SAME_IMAGE_DISTANCE;
          wordChecks.push({
            code, file: join(wordDir, name), width, height,
            onOldSite: Boolean(sameOld), oldSiteFile: sameOld?.file, isCover: Boolean(sameCover),
            result: sameCover ? "same as the card / top image: not used" : sameOld ? `same as old-site photo ${basename(sameOld.file)}: covered by that photo (${sameOld.status})` : "not on the old site: not used",
          });
        }
      }
    }
  } finally {
    await browser.close();
  }
  writeFileSync(join(OUT_DIR, "scan.json"), JSON.stringify({ scannedAt: new Date().toISOString(), pages, photos, wordChecks }, null, 2));
  console.log("Saved scan.json");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
