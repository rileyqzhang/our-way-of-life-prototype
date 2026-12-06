/**
 * Dry-run (default) or apply structured timeline migration from events.json.
 *
 *   npx tsx scripts/migrate-timeline-structured.ts
 *   npx tsx scripts/migrate-timeline-structured.ts --apply
 */
import { mkdirSync, renameSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
import { migrateTimelineEvents } from "@/lib/migration/timeline-structured";
import { canonicalParticipantSlug } from "@/lib/migration/participant-code";
import { timelineEvents } from "@/lib/timeline/events";

loadEnvConfig(process.cwd());

const APPLY = process.argv.includes("--apply");
const REVIEW_PATH = path.join("source-documents", "timeline-migration-review.md");
const REPORT_PATH = path.join("cms", "seed", "timeline", "structured-dry-run.json");
const UNKNOWN_SOURCES_PATH = path.join("source-documents", "timeline-quoted-intro-unknown-sources.md");

type StoryRow = { _id: string; slug?: string; participantCode?: string; published?: boolean };

async function loadStories() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim() || process.env.SANITY_API_READ_TOKEN?.trim();
  if (!projectId) return { storySlugByCode: new Map<string, string>(), storyIdBySlug: new Map<string, string>(), live: [] as StoryRow[] };

  const client = createClient({ projectId, dataset, apiVersion: "2024-10-01", token, useCdn: false, perspective: "published" });
  const live = await client.fetch<StoryRow[]>(
    `*[_type=="story" && defined(slug.current)]{_id,"slug":slug.current,participantCode,published}`,
  );

  const storySlugByCode = new Map<string, string>();
  const storyIdBySlug = new Map<string, string>();
  for (const story of live) {
    if (!story.slug) continue;
    storyIdBySlug.set(story.slug, story._id.replace(/^drafts\./, ""));
    const key = canonicalParticipantSlug(story.participantCode || story.slug);
    if (!key) continue;
    const existing = storySlugByCode.get(key);
    if (!existing || story.slug === key) storySlugByCode.set(key, story.slug);
  }
  return { storySlugByCode, storyIdBySlug, live };
}

function markdownTable(rows: ReturnType<typeof migrateTimelineEvents>["rows"]) {
  const lines = [
    "| # | Year | Title | Intro | Media | Sources | Participants |",
    "|---|------|-------|-------|-------|---------|--------------|",
  ];
  rows.forEach((row, index) => {
    const codes = row.participantCodes.length
      ? row.storyLinks.map((link) => (link.slug ? `${link.code}→${link.slug}` : `${link.code} (no story)`)).join(", ")
      : "—";
    lines.push(
      `| ${index + 1} | ${row.date} | ${row.titleEn.replace(/\|/g, "\\|")} | ${row.hasIntro ? "yes" : "no"} | ${row.mediaCount} | ${row.sourceCount} | ${codes} |`,
    );
  });
  return lines.join("\n");
}

function writeReview(result: ReturnType<typeof migrateTimelineEvents>) {
  const byKind = new Map<string, typeof result.uncertainties>();
  for (const item of result.uncertainties) {
    const list = byKind.get(item.kind) || [];
    list.push(item);
    byKind.set(item.kind, list);
  }

  const sections = [
    "# Timeline structured migration — dry-run review",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Source: timeline events JSON (${result.rows.length} events)`,
    "",
    "## Summary table",
    "",
    markdownTable(result.rows),
    "",
    "## Uncertain splits (not full text)",
    "",
  ];

  if (!result.uncertainties.length) {
    sections.push("_No uncertain rows._", "");
  } else {
    for (const [kind, items] of [...byKind.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      sections.push(`### ${kind} (${items.length})`, "");
      for (const item of items) {
        sections.push(`- **${item.date} · ${item.titleEn}** (\`${item.eventId}\`): ${item.note}`);
        sections.push(`  - preview: ${item.enPreview}`);
      }
      sections.push("");
    }
  }

  mkdirSync(path.dirname(REVIEW_PATH), { recursive: true });
  writeFileSync(REVIEW_PATH, `${sections.join("\n")}\n`);

  const unknown = result.uncertainties.filter((item) => item.kind === "quoted-intro-source-unknown");
  const unknownLines = [
    "# Quoted intros without a clear source",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    unknown.length ? "" : "_None._",
  ];
  for (const item of unknown) {
    unknownLines.push(`- **${item.date} · ${item.titleEn}** (\`${item.eventId}\`)`);
    unknownLines.push(`  - ${item.enPreview}`);
  }
  writeFileSync(UNKNOWN_SOURCES_PATH, `${unknownLines.join("\n")}\n`);
}

async function applyDocuments(documents: ReturnType<typeof migrateTimelineEvents>["documents"]) {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("SANITY_API_WRITE_TOKEN is missing. Nothing was written.");

  const client = createClient({
    projectId,
    dataset,
    apiVersion: "2024-10-01",
    token,
    useCdn: false,
  });

  // Remove legacy fields that are no longer in the schema.
  const unsetLegacy = ["blocks", "relatedStories", "description"];

  let written = 0;
  for (const document of documents) {
    const publishedId = document._id;
    const draftId = `drafts.${publishedId}`;
    await client.createOrReplace({ ...document, _id: publishedId });
    await client.patch(publishedId).unset(unsetLegacy).commit().catch(() => undefined);
    // Drop draft copy if present so Studio shows the published structured doc.
    try {
      await client.delete(draftId);
    } catch {
      // no draft
    }
    written += 1;
    console.log(`published ${publishedId}`);
  }

  // Delete any leftover timelineEvent docs that are not in the 34 published set.
  const keep = new Set(documents.map((document) => document._id));
  const extras = await client.fetch<string[]>(`*[_type=="timelineEvent"]._id`);
  for (const id of extras) {
    const logical = id.replace(/^drafts\./, "");
    if (keep.has(logical)) continue;
    await client.delete(id);
    console.log(`deleted leftover ${id}`);
  }

  return written;
}

function moveEventsJson() {
  const from = path.join("lib", "timeline", "events.json");
  const to = path.join("source-documents", "timeline-events.json");
  if (!existsSync(from)) {
    if (existsSync(to)) {
      console.log(`events already at ${to}`);
      return to;
    }
    throw new Error(`Missing ${from}`);
  }
  mkdirSync(path.dirname(to), { recursive: true });
  renameSync(from, to);
  console.log(`moved ${from} → ${to}`);
  return to;
}

async function main() {
  const { storySlugByCode, storyIdBySlug, live } = await loadStories();
  const result = migrateTimelineEvents(timelineEvents, { storySlugByCode, storyIdBySlug });

  mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  writeFileSync(
    REPORT_PATH,
    `${JSON.stringify(
      {
        writtenAt: new Date().toISOString(),
        apply: APPLY,
        storyCount: live.length,
        eventCount: result.rows.length,
        uncertaintyCount: result.uncertainties.length,
        unknownQuotedSources: result.uncertainties.filter((item) => item.kind === "quoted-intro-source-unknown").length,
        rows: result.rows,
        uncertainties: result.uncertainties,
      },
      null,
      2,
    )}\n`,
  );
  writeReview(result);

  console.log(`Stories available for linking: ${live.length}`);
  console.log(`Events: ${result.rows.length}; uncertainties: ${result.uncertainties.length}`);
  console.log(`Unknown quoted-intro sources: ${result.uncertainties.filter((i) => i.kind === "quoted-intro-source-unknown").length}`);
  console.log(`Review: ${REVIEW_PATH}`);
  console.log(`Unknown sources list: ${UNKNOWN_SOURCES_PATH}`);
  console.log("");
  console.log(markdownTable(result.rows));
  console.log("");

  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply after sign-off to write and publish.");
    return;
  }

  const written = await applyDocuments(result.documents);
  console.log(`Wrote and published ${written} timeline events.`);

  const movedTo = moveEventsJson();
  const eventsModule = `import type { TimelineEvent } from "@/lib/timeline/types";
import events from "../../source-documents/timeline-events.json";

/** Backup of the archive timeline (moved off the live site path). Used by migration scripts/tests only. */
export const timelineEvents = events as TimelineEvent[];
`;
  writeFileSync(path.join("lib", "timeline", "events.ts"), eventsModule);
  console.log(`Updated lib/timeline/events.ts → ${movedTo}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
