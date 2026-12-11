/**
 * Set story.originalLanguage for specific participant codes.
 *
 *   npx tsx scripts/set-story-original-language.ts           # dry run
 *   npx tsx scripts/set-story-original-language.ts --write
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { draftId, translateReadClient, translateWriteClient } from "@/lib/translate/client";

loadEnvConfig(process.cwd());

const write = process.argv.includes("--write");

const ASSIGNMENTS: Record<string, "zh" | "es"> = {
  CSSF: "zh",
  GJSF: "zh",
  JMOK: "zh",
  JZOK: "zh",
  LLSF: "zh",
  SHOK: "zh",
  SLOK: "zh",
  AAWE: "es",
  ALWE: "es",
  AMWE: "es",
  CRWE: "es",
  EBNJ: "es",
  EMWE: "es",
  EROWE: "es",
  ERWE: "es",
  JMWE: "es",
  LAWE: "es",
  MGNJ: "es",
  MMWE: "es",
  MVWE: "es",
  NCNJ: "es",
  NRWE: "es",
  RHWE: "es",
};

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

  const planned: {
    _id: string;
    participantCode: string;
    from: string;
    to: "zh" | "es";
  }[] = [];
  const missingCodes: string[] = [];

  for (const [code, to] of Object.entries(ASSIGNMENTS)) {
    const story = stories.find((item) => (item.participantCode || "").toUpperCase() === code);
    if (!story) {
      missingCodes.push(code);
      continue;
    }
    const from = story.originalLanguage || "(missing)";
    if (from === to) continue;
    planned.push({ _id: story._id, participantCode: code, from, to });
  }

  console.log(`Assignments requested: ${Object.keys(ASSIGNMENTS).length}`);
  console.log(`Would change: ${planned.length}`);
  console.log(`Already correct: ${Object.keys(ASSIGNMENTS).length - planned.length - missingCodes.length}`);
  if (missingCodes.length) console.log(`Missing stories: ${missingCodes.join(", ")}`);
  console.log("\nChanges:");
  for (const row of planned) {
    console.log(`  - ${row.participantCode} (${row._id}): ${row.from} → ${row.to}`);
  }
  const unchanged = stories.filter((story) => {
    const code = (story.participantCode || "").toUpperCase();
    return !ASSIGNMENTS[code];
  });
  console.log(`\nOther stories left as-is: ${unchanged.length}`);
  for (const story of unchanged) {
    console.log(`  - ${story.participantCode || "?"} (${story._id}): ${story.originalLanguage || "(missing)"}`);
  }

  if (!write) {
    console.log("\nDry run only. Re-run with --write to backup and patch published + draft twin.");
    return;
  }

  const writeClient = translateWriteClient();
  const dir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(dir, `story-original-language-set-${stamp}.json`);
  writeFileSync(
    backupPath,
    `${JSON.stringify({ writtenAt: new Date().toISOString(), planned, unchanged }, null, 2)}\n`,
  );
  console.log(`\nBackup: ${backupPath}`);

  let updated = 0;
  for (const row of planned) {
    await writeClient.patch(row._id).set({ originalLanguage: row.to }).commit();
    const draft = draftId(row._id);
    const draftDoc = await writeClient.getDocument(draft);
    if (draftDoc) await writeClient.patch(draft).set({ originalLanguage: row.to }).commit();
    updated += 1;
  }
  console.log(`Updated ${updated} published stories (draft twin synced when present).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
