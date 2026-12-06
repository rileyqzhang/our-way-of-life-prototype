/**
 * Dry-run (default) / apply stripping of leading+trailing quote chars on
 * segment.quote and segment.shortTitle for all languages.
 *
 * Usage:
 *   npx tsx scripts/strip-segment-title-quotes.ts
 *   npx tsx scripts/strip-segment-title-quotes.ts --write
 */
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
import { stripWrappingQuotes } from "../lib/content/segment-title";

loadEnvConfig(process.cwd());

const WRITE = process.argv.includes("--write");
const LANGS = ["en", "es", "zh"] as const;

type Locale = Partial<Record<(typeof LANGS)[number], string | null>>;
type Segment = { _key: string; quote?: Locale | null; shortTitle?: Locale | null };
type Story = { _id: string; participantCode?: string; segments?: Segment[] | null };

async function main() {
  const client = createClient({
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID!.trim(),
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production",
    apiVersion: "2024-10-01",
    token: process.env.SANITY_API_WRITE_TOKEN!.trim(),
    useCdn: false,
    perspective: "raw",
  });

  const stories = await client.fetch<Story[]>(
    `*[_type=="story" && !(_id in path("drafts.**"))]{_id, participantCode, segments[]{_key, quote, shortTitle}} | order(participantCode asc)`,
  );

  type Change = { code: string; key: string; field: string; lang: string; from: string; to: string };
  const changes: Change[] = [];

  for (const story of stories) {
    const code = story.participantCode || story._id;
    let dirty = false;
    const nextSegments = (story.segments || []).map((segment) => {
      const next = { ...segment };
      for (const field of ["quote", "shortTitle"] as const) {
        const locale = segment[field];
        if (!locale) continue;
        const updated: Locale = { ...locale };
        let fieldDirty = false;
        for (const lang of LANGS) {
          const from = locale[lang] || "";
          if (!from.trim()) continue;
          const to = stripWrappingQuotes(from);
          if (to !== from.trim() && to !== from) {
            // also count when only trim+strip differs from raw
          }
          if (to !== from) {
            changes.push({ code, key: segment._key, field, lang, from, to });
            updated[lang] = to;
            fieldDirty = true;
          }
        }
        if (fieldDirty) {
          next[field] = updated;
          dirty = true;
        }
      }
      return next;
    });

    if (WRITE && dirty) {
      await client.patch(story._id).set({ segments: nextSegments }).commit({ autoGenerateArrayKeys: false });
      console.log(`wrote ${code}`);
    }
  }

  console.log(`\n${WRITE ? "Applied" : "Dry run"} — ${changes.length} field changes across ${new Set(changes.map((c) => c.code)).size} stories\n`);
  console.log("| Code | Field | Lang | Before | After |");
  console.log("|---|---|---|---|---|");
  for (const c of changes) {
    console.log(`| ${c.code} | ${c.field} | ${c.lang} | ${JSON.stringify(c.from)} | ${JSON.stringify(c.to)} |`);
  }
  if (!WRITE) console.log("\nPass --write to apply and publish these patches.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
