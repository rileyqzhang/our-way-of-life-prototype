/**
 * Batch-2 Sanity cleanup (one-shot).
 * Order: unset legacy story fields → delete persons → export+unset body/article.
 * Run with: npx tsx scripts/cleanup-batch2.ts <step1|step2|step5|all>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient, type SanityClient } from "@sanity/client";

loadEnvConfig(process.cwd());

const LEGACY_STORY_FIELDS = ["collection", "participant", "title"];
const FULLTEXT_FIELDS = ["body", "article"];

function client(): SanityClient {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("SANITY_API_WRITE_TOKEN is missing. Nothing was written.");
  return createClient({ projectId, dataset, apiVersion: "2024-10-01", token, useCdn: false, perspective: "raw" });
}

function publishedId(id: string) {
  return id.startsWith("drafts.") ? id.slice("drafts.".length) : id;
}

async function publishStory(sanity: SanityClient, draftId: string) {
  const published = publishedId(draftId);
  const draft = await sanity.getDocument(draftId);
  if (!draft) return;
  const { _id, _rev, _createdAt, _updatedAt, ...rest } = draft as Record<string, unknown> & {
    _id: string;
    _rev?: string;
    _createdAt?: string;
    _updatedAt?: string;
  };
  await sanity
    .transaction()
    .createOrReplace({ ...rest, _id: published, _type: "story" })
    .delete(draftId)
    .commit();
}

async function unsetOnStories(sanity: SanityClient, fields: string[], label: string) {
  const stories = await sanity.fetch<{ _id: string; participantCode?: string }[]>(
    `*[_type == "story" && (${fields.map((f) => `defined(${f})`).join(" || ")})]{ _id, participantCode }`,
  );
  console.log(`${label}: ${stories.length} story docs with ${fields.join("/")}`);
  for (const story of stories) {
    await sanity.patch(story._id).unset(fields).commit();
    console.log(`  unset ${fields.join(", ")} on ${story._id} (${story.participantCode || "?"})`);
  }

  // Publish any remaining story drafts so Studio + CDN match.
  const drafts = await sanity.fetch<string[]>(`*[_type == "story" && _id in path("drafts.**")]._id`);
  for (const draftId of drafts) {
    await publishStory(sanity, draftId);
    console.log(`  published ${publishedId(draftId)} (cleared draft ${draftId})`);
  }
  return stories.length;
}

async function step1(sanity: SanityClient) {
  console.log("=== Step 1: unset story.collection / participant / title ===");
  // JMWE's legacy collection=africanAmerican is wrong; community=latine stands — field is unset entirely.
  const n = await unsetOnStories(sanity, LEGACY_STORY_FIELDS, "legacy fields");
  const leftover = await sanity.fetch<number>(
    `count(*[_type == "story" && (defined(collection) || defined(participant) || defined(title))])`,
  );
  if (leftover) throw new Error(`Step 1 incomplete: ${leftover} stories still have legacy fields`);
  console.log(`Step 1 done (${n} docs patched).`);
}

async function step2(sanity: SanityClient) {
  console.log("=== Step 2: unlink + delete all person documents ===");
  // Ensure no story still references a person (also covered by step1, but drafts/raw may lag).
  const stillLinked = await sanity.fetch<{ _id: string }[]>(
    `*[_type == "story" && defined(participant)]{ _id }`,
  );
  for (const story of stillLinked) {
    await sanity.patch(story._id).unset(["participant"]).commit();
    console.log(`  unset participant on ${story._id}`);
  }

  const people = await sanity.fetch<{ _id: string; name?: string }[]>(`*[_type == "person"]{ _id, name }`);
  console.log(`Deleting ${people.length} person documents`);
  for (const person of people) {
    await sanity.delete(person._id);
    console.log(`  deleted ${person._id} (${person.name || "?"})`);
  }
  const left = await sanity.fetch<number>(`count(*[_type == "person"])`);
  if (left) throw new Error(`Step 2 incomplete: ${left} person docs remain`);
  console.log("Step 2 done.");
}

async function step5(sanity: SanityClient) {
  console.log("=== Step 5: export body/article then unset ===");
  const docs = await sanity.fetch<
    {
      _id: string;
      participantCode?: string;
      slug?: string;
      body?: unknown;
      article?: unknown;
    }[]
  >(`*[_type == "story" && (defined(body) || defined(article))]{
      _id,
      participantCode,
      "slug": slug.current,
      body,
      article
    }`);

  const backupDir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(backupDir, { recursive: true });
  const out = path.join(backupDir, "story-fulltext.json");
  writeFileSync(
    out,
    `${JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        count: docs.length,
        stories: docs,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Wrote ${path.relative(process.cwd(), out)} (${docs.length} docs)`);

  const n = await unsetOnStories(sanity, FULLTEXT_FIELDS, "fulltext fields");
  const leftover = await sanity.fetch<number>(
    `count(*[_type == "story" && (defined(body) || defined(article))])`,
  );
  if (leftover) throw new Error(`Step 5 incomplete: ${leftover} stories still have body/article`);
  console.log(`Step 5 done (${n} docs patched).`);
}

async function main() {
  const step = (process.argv[2] || "all").trim();
  const sanity = client();
  if (step === "step1" || step === "all") await step1(sanity);
  if (step === "step2" || step === "all") await step2(sanity);
  if (step === "step5" || step === "all") await step5(sanity);
  if (!["step1", "step2", "step5", "all"].includes(step)) {
    throw new Error(`Unknown step ${step}. Use step1|step2|step5|all`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
