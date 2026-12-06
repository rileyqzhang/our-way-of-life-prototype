/**
 * Merge home hero title lead / accent / end into a single localeHighlightTitle
 * field, with the former accent wrapped in a Highlight mark.
 *
 * Usage:
 *   npx tsx scripts/migrate-home-title.ts           # dry run
 *   npx tsx scripts/migrate-home-title.ts --write   # backup + write + publish
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
import {
  highlightedPhrases,
  localeTitleFromParts,
  plainTitle,
  type LocalizedHomeTitle,
} from "@/lib/content/home-title";
import type { LocalizedText } from "@/lib/timeline/types";

loadEnvConfig(process.cwd());

const write = process.argv.includes("--write");

type LocaleValue = Partial<LocalizedText> | null | undefined;

type HomeDoc = {
  _id: string;
  heroTitle?: LocalizedHomeTitle | null;
  heroTitleLead?: LocaleValue;
  heroTitleAccent?: LocaleValue;
  heroTitleEnd?: LocaleValue;
};

function words(value: LocaleValue): LocalizedText {
  return {
    en: value?.en?.trim() || "",
    es: value?.es?.trim() || "",
    zh: value?.zh?.trim() || "",
  };
}

async function main() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("SANITY_API_WRITE_TOKEN is missing.");

  const client = createClient({
    projectId,
    dataset,
    apiVersion: "2024-10-01",
    token,
    useCdn: false,
    perspective: "raw",
  });

  const published = await client.fetch<HomeDoc | null>(`*[_id == "homePage"][0]{
    _id, heroTitle, heroTitleLead, heroTitleAccent, heroTitleEnd
  }`);
  const draft = await client.fetch<HomeDoc | null>(`*[_id == "drafts.homePage"][0]{
    _id, heroTitle, heroTitleLead, heroTitleAccent, heroTitleEnd
  }`);

  const source = published || draft;
  if (!source) throw new Error("homePage document not found.");

  const lead = words(source.heroTitleLead);
  const accent = words(source.heroTitleAccent);
  const end = words(source.heroTitleEnd);
  const proposed = localeTitleFromParts(lead, accent, end, "mig");

  const langs = ["en", "es", "zh"] as const;
  const rows = langs.map((lang) => ({
    lang,
    lead: lead[lang],
    accent: accent[lang],
    end: end[lang],
    merged: plainTitle(proposed[lang]),
    highlighted: highlightedPhrases(proposed[lang]),
    existing: plainTitle(source.heroTitle?.[lang]),
  }));

  console.log(`Mode: ${write ? "WRITE" : "DRY RUN"}`);
  console.log("\n=== Merged home titles (Highlight on former accent) ===\n");
  for (const row of rows) {
    console.log(`${row.lang.toUpperCase()}`);
    console.log(`  lead:       ${row.lead || "(empty)"}`);
    console.log(`  accent:     ${row.accent || "(empty)"}`);
    console.log(`  end:        ${row.end || "(empty)"}`);
    console.log(`  merged:     ${row.merged}`);
    console.log(`  highlight:  ${row.highlighted.join(" | ") || "(none)"}`);
    if (row.existing) console.log(`  existing:   ${row.existing}`);
    console.log("");
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(backupDir, { recursive: true });
  const reportFile = path.join(backupDir, `home-title-dry-run-${stamp}.json`);
  writeFileSync(
    reportFile,
    `${JSON.stringify(
      {
        mode: write ? "write" : "dry-run",
        sourceId: source._id,
        lead,
        accent,
        end,
        proposed,
        preview: rows,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Report: ${path.relative(process.cwd(), reportFile)}`);

  if (!write) {
    console.log("\nDry run only. Re-run with --write to backup, write, and publish.");
    return;
  }

  const targets = [published, draft].filter(Boolean) as HomeDoc[];
  const backupFile = path.join(backupDir, `home-title-before-write-${stamp}.json`);
  writeFileSync(
    backupFile,
    `${JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        documents: targets,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Backup: ${path.relative(process.cwd(), backupFile)}`);

  for (const doc of targets) {
    await client.patch(doc._id).set({ heroTitle: proposed }).commit({ autoGenerateArrayKeys: false });
    console.log(`Wrote heroTitle on ${doc._id}`);
  }

  // Ensure the published document exists with the new field even if only a draft was present.
  if (!published && draft) {
    await client.createOrReplace({
      ...draft,
      _id: "homePage",
      heroTitle: proposed,
    });
    console.log("Created published homePage from draft");
  }

  console.log("\nWrite complete (published document patched; drafts updated if present).");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
