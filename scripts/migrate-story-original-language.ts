/**
 * Set story.originalLanguage to "en" where missing.
 *
 *   npx tsx scripts/migrate-story-original-language.ts           # dry run
 *   npx tsx scripts/migrate-story-original-language.ts --write
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { translateReadClient, translateWriteClient, draftId } from "@/lib/translate/client";

loadEnvConfig(process.cwd());

const write = process.argv.includes("--write");

type StoryRow = {
  _id: string;
  participantCode?: string;
  originalLanguage?: string;
};

async function main() {
  const client = translateReadClient();
  const stories = await client.fetch<StoryRow[]>(
    `*[_type=="story" && !(_id in path("drafts.**"))]{_id, participantCode, originalLanguage} | order(participantCode)`,
  );

  const already = stories.filter((story) => story.originalLanguage === "en" || story.originalLanguage === "es" || story.originalLanguage === "zh");
  const missing = stories.filter((story) => !story.originalLanguage);
  const other = stories.filter(
    (story) => story.originalLanguage && !["en", "es", "zh"].includes(story.originalLanguage),
  );

  console.log(`Stories: ${stories.length}`);
  console.log(`Already set (en/es/zh): ${already.length}`);
  console.log(`Missing originalLanguage (would set to en): ${missing.length}`);
  console.log(`Unexpected values: ${other.length}`);
  for (const story of missing.slice(0, 50)) {
    console.log(`  - ${story._id} (${story.participantCode || "?"}) → en`);
  }
  if (missing.length > 50) console.log(`  … ${missing.length - 50} more`);
  for (const story of other) {
    console.log(`  ! ${story._id} has originalLanguage=${story.originalLanguage}`);
  }

  if (!write) {
    console.log("\nDry run only. Re-run with --write to set missing values to en (published + draft twin).");
    return;
  }

  const writeClient = translateWriteClient();
  const dir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(dir, `story-original-language-before-${stamp}.json`);
  writeFileSync(backupPath, `${JSON.stringify({ writtenAt: new Date().toISOString(), missing }, null, 2)}\n`);
  console.log(`Backup: ${backupPath}`);

  let updated = 0;
  for (const story of missing) {
    await writeClient.patch(story._id).set({ originalLanguage: "en" }).commit();
    const draft = draftId(story._id);
    const draftDoc = await writeClient.getDocument(draft);
    if (draftDoc) await writeClient.patch(draft).set({ originalLanguage: "en" }).commit();
    updated += 1;
  }
  console.log(`Updated ${updated} published stories.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
