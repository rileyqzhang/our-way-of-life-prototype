import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

const PLAN = "source-documents/story-photos/plan.json";
const APPLIED = "source-documents/story-photos/applied.json";

type Lang = "en" | "es" | "zh";
type Block = { _key: string; _type: string; asset?: { _ref?: string }; children?: { text?: string }[] };
type Segment = { _key: string; body?: ({ _type?: string } & Partial<Record<Lang, Block[]>>) | null };
type StoryDoc = { _id: string; segments?: Segment[] | null };
type Photo = { code: string; file: string; status: string; storyId: string; segmentKey: string; segmentTitle: string; lang: Lang; insertAfterParagraph: number };

function key() {
  return randomUUID().replace(/-/g, "").slice(0, 12);
}

function segmentTexts(docs: StoryDoc[]) {
  const texts = new Map<string, string>();
  for (const doc of docs) {
    for (const segment of doc.segments || []) {
      const text = (["en", "es", "zh"] as const)
        .map((lang) => (segment.body?.[lang] || []).filter((block) => block._type === "block").map((block) => (block.children || []).map((child) => child.text || "").join("")).join("\n"))
        .join("\n---\n");
      texts.set(`${doc._id}/${segment._key}`, text);
    }
  }
  return texts;
}

async function main() {
  const write = process.argv.includes("--write");
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("Sanity credentials are missing.");
  const client = createClient({ projectId, dataset: process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production", apiVersion: "2024-10-01", token, useCdn: false, perspective: "raw" });

  const plan = JSON.parse(readFileSync(PLAN, "utf8")) as { photos: Photo[] };
  const chosen = plan.photos.filter((photo) => photo.status === "use");
  for (const photo of chosen) {
    if (!photo.storyId || !photo.segmentKey || !photo.lang) throw new Error(`${photo.code} ${photo.file}: website section is missing in plan.json`);
    readFileSync(photo.file);
  }
  const query = `*[_type == "story"]{ _id, segments[]{ _key, body } }`;
  const before = await client.fetch<StoryDoc[]>(query);
  const beforeTexts = segmentTexts(before);
  console.log(`${chosen.length} photos will be inserted. Only the ${new Set(chosen.map((photo) => `${photo.storyId}/${photo.segmentKey}`)).size} sections that receive a photo are re-tagged.`);
  for (const photo of chosen) console.log(`  ${photo.code} ${basename(photo.file)} → "${photo.segmentTitle}" after paragraph ${photo.insertAfterParagraph}`);
  if (!write) {
    console.log("Dry run. Add --write to apply.");
    return;
  }

  const applied: { code: string; file: string; documents: string[]; segmentKey: string; asset: string; afterParagraph: number }[] = [];
  for (const photo of chosen) {
    const asset = await client.assets.upload("image", readFileSync(photo.file), { filename: `${photo.code.toLowerCase()}-story-${basename(photo.file)}` });
    const touched: string[] = [];
    for (const id of [photo.storyId, `drafts.${photo.storyId}`]) {
      const fresh = await client.fetch<StoryDoc | null>(`*[_id == $id][0]{ _id, segments[]{ _key, body } }`, { id });
      const segment = fresh?.segments?.find((item) => item._key === photo.segmentKey);
      const blocks = segment?.body?.[photo.lang] || [];
      if (!segment || !blocks.length) continue;
      if (blocks.some((block) => block._type === "storyImage" && block.asset?._ref === asset._id)) continue;
      const textBlocks = blocks.filter((block) => block._type === "block");
      const after = Math.min(photo.insertAfterParagraph ?? 0, textBlocks.length);
      const item = { _type: "storyImage", _key: key(), asset: { _type: "reference", _ref: asset._id }, alt: `Image shared by ${photo.code}` };
      const base = `segments[_key=="${photo.segmentKey}"].body`;
      const patch = client.patch(id).set({ [`${base}._type`]: "storySectionText" });
      if (after === 0) patch.insert("before", `${base}.${photo.lang}[0]`, [item]);
      else patch.insert("after", `${base}.${photo.lang}[_key=="${textBlocks[after - 1]._key}"]`, [item]);
      await patch.commit({ autoGenerateArrayKeys: false });
      touched.push(id);
    }
    applied.push({ code: photo.code, file: photo.file, documents: touched, segmentKey: photo.segmentKey, asset: asset._id, afterParagraph: photo.insertAfterParagraph ?? 0 });
    console.log(`${photo.code} ${basename(photo.file)} inserted into ${touched.join(", ") || "nothing (already there)"}`);
  }

  const afterTexts = segmentTexts(await client.fetch<StoryDoc[]>(query));
  const changed = [...beforeTexts].filter(([id, text]) => afterTexts.get(id) !== text).map(([id]) => id);
  const missing = [...beforeTexts.keys()].filter((id) => !afterTexts.has(id));
  writeFileSync(APPLIED, JSON.stringify({ appliedAt: new Date().toISOString(), comparedSections: beforeTexts.size, changedSections: changed, missingSections: missing, photos: applied }, null, 2));
  if (changed.length || missing.length) {
    console.error(`STOP: ${changed.length} section texts changed and ${missing.length} sections are missing: ${[...changed, ...missing].join(", ")}`);
    process.exit(2);
  }
  console.log(`Text check: all ${beforeTexts.size} sections have identical text before and after.`);
  console.log(`Saved ${APPLIED}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
