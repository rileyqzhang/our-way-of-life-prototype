/**
 * Strip a leading year from timeline event titles when it duplicates the Year field.
 *
 * Usage:
 *   npx tsx scripts/migrate-timeline-title-years.ts           # dry run
 *   npx tsx scripts/migrate-timeline-title-years.ts --write   # backup + write + publish
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
loadEnvConfig(process.cwd());

const write = process.argv.includes("--write");
const LANGS = ["en", "es", "zh"] as const;

type LocaleTitle = { en?: string; es?: string; zh?: string; _type?: string };

type EventDoc = {
  _id: string;
  date?: string | null;
  displayOrder?: number | null;
  slug?: string | null;
  title?: LocaleTitle | null;
};

/** Strip a leading Year-field match (and following space / 年 / punctuation) only. */
function stripLeadingYear(date: string, title: string) {
  const before = title.trim();
  const label = date.trim();
  if (!before || !label) return { before, after: before, changed: false };

  const leadingYear = label.match(/^\d{3,4}s?/i)?.[0] ?? "";
  const candidates =
    leadingYear && leadingYear.toLowerCase() !== label.toLowerCase() ? [label, leadingYear] : [label];

  for (const candidate of [...candidates].sort((left, right) => right.length - left.length)) {
    const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Year, optional spaces, optional 年, then spaces / bullets / dashes / colon.
    const pattern = new RegExp(`^${escaped}\\s*年?[\\s\\u2022\\u00b7:|\\u2013\\u2014\\-]*`, "i");
    if (!pattern.test(before)) continue;
    const after = before.replace(pattern, "").trim();
    if (after && after !== before) return { before, after, changed: true };
  }
  return { before, after: before, changed: false };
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

  const docs = await client.fetch<EventDoc[]>(
    `*[_type == "timelineEvent" && !(_id in path("drafts.**"))] | order(displayOrder asc) {
      _id, date, displayOrder, "slug": slug.current, title
    }`,
  );

  const plan = docs.map((doc) => {
    const date = (doc.date || "").trim();
    const title = doc.title || {};
    const langs = LANGS.map((lang) => {
      const value = typeof title[lang] === "string" ? title[lang]! : "";
      const result = stripLeadingYear(date, value);
      return { lang, ...result };
    });
    const changed = langs.some((row) => row.changed);
    const nextTitle = changed
      ? {
          _type: title._type || "localeString",
          en: langs.find((row) => row.lang === "en")!.after || title.en || "",
          es: langs.find((row) => row.lang === "es")!.after || title.es || "",
          zh: langs.find((row) => row.lang === "zh")!.after || title.zh || "",
        }
      : null;
    return {
      id: doc._id,
      slug: doc.slug || "",
      date,
      displayOrder: doc.displayOrder ?? null,
      langs,
      changed,
      nextTitle,
    };
  });

  const hits = plan.filter((row) => row.changed);

  console.log(`Mode: ${write ? "WRITE" : "DRY RUN"}`);
  console.log(`Events scanned: ${plan.length}`);
  console.log(`Events with duplicated leading year in at least one language: ${hits.length}\n`);

  for (const row of hits) {
    console.log(`${row.displayOrder ?? "-"}  ${row.date}  ${row.slug || row.id}`);
    for (const lang of row.langs) {
      if (!lang.changed) continue;
      console.log(`  ${lang.lang.toUpperCase()} before: ${lang.before}`);
      console.log(`  ${lang.lang.toUpperCase()} after:  ${lang.after}`);
    }
    console.log("");
  }

  if (!hits.length) console.log("No titles need changing.\n");

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(backupDir, { recursive: true });
  const reportFile = path.join(backupDir, `timeline-title-years-dry-run-${stamp}.json`);
  writeFileSync(reportFile, `${JSON.stringify({ mode: write ? "write" : "dry-run", hits, plan }, null, 2)}\n`);
  console.log(`Report: ${path.relative(process.cwd(), reportFile)}`);

  if (!write) {
    console.log("\nDry run only. Re-run with --write to backup, write, and publish.");
    return;
  }

  const ids = hits.map((row) => row.id);
  const draftIds = ids.map((id) => (id.startsWith("drafts.") ? id : `drafts.${id}`));
  const publishedIds = ids.map((id) => id.replace(/^drafts\./, ""));
  const backupDocs = await client.fetch(`*[_id in $ids]`, { ids: [...new Set([...publishedIds, ...draftIds])] });
  const backupFile = path.join(backupDir, `timeline-title-years-before-write-${stamp}.json`);
  writeFileSync(backupFile, `${JSON.stringify({ exportedAt: new Date().toISOString(), documents: backupDocs }, null, 2)}\n`);
  console.log(`Backup: ${path.relative(process.cwd(), backupFile)}`);

  for (const row of hits) {
    if (!row.nextTitle) continue;
    const targets = [row.id];
    const publishedId = row.id.replace(/^drafts\./, "");
    const draftId = `drafts.${publishedId}`;
    if (row.id === publishedId && (await client.getDocument(draftId))) targets.push(draftId);
    if (row.id === draftId && (await client.getDocument(publishedId))) targets.push(publishedId);
    for (const target of [...new Set(targets)]) {
      await client.patch(target).set({ title: row.nextTitle }).commit();
      console.log(`Updated title on ${target}`);
    }
  }

  console.log("\nWrite complete.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
