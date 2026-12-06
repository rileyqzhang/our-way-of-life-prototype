/**
 * Migrate research methodology participants into a nested object, and
 * publication APA parts into a single portable-text citation field.
 *
 * Usage:
 *   npx tsx scripts/migrate-research-citations.ts           # dry run
 *   npx tsx scripts/migrate-research-citations.ts --write   # backup + write
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
import { citationSourceToPortableText, portableTextPlain } from "@/lib/content/citation-portable";
import { formatCitation, type CitationSource } from "@/lib/content/citation";

loadEnvConfig(process.cwd());

const write = process.argv.includes("--write");

type PubDoc = CitationSource & {
  _id: string;
  _type?: string;
  citation?: unknown[] | null;
  category?: string | null;
  section?: string | null;
  displayOrder?: number | null;
  pdf?: unknown;
  url?: string | null;
};

type MethodDoc = {
  _id: string;
  participants?: {
    heading?: unknown;
    body?: unknown;
    image?: unknown;
  } | null;
  participantsHeading?: unknown;
  participantsBody?: unknown;
  participantsPhoto?: unknown;
  eyebrow?: unknown;
  title?: unknown;
  sections?: unknown[] | null;
  tabLabel?: unknown;
};

function categoryOf(doc: PubDoc) {
  if (doc.category === "dissertation" || doc.section === "dissertation") return "dissertation";
  return "publication";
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

  const pubs = await client.fetch<PubDoc[]>(`*[_type == "publication"] | order(displayOrder asc, _id asc)`);
  const methodology = await client.fetch<MethodDoc | null>(`*[_id == "researchMethodologyPage"][0]`);
  const methodologyDraft = await client.fetch<MethodDoc | null>(`*[_id == "drafts.researchMethodologyPage"][0]`);

  const pubPlan = pubs.map((doc) => {
    const existing = portableTextPlain(doc.citation);
    const parts = formatCitation(doc);
    const portable = citationSourceToPortableText(doc, doc._id.replace(/[^a-z0-9]/gi, "").slice(0, 12) || "cite");
    const plain = portableTextPlain(portable);
    const italics = parts.filter((part) => part.kind === "em").map((part) => part.text);
    const links = parts.filter((part) => part.kind === "link").map((part) => (part.kind === "link" ? part.href : ""));
    return {
      id: doc._id,
      displayOrder: doc.displayOrder ?? null,
      category: categoryOf(doc),
      alreadyHasCitation: Boolean(existing),
      existingPreview: existing.slice(0, 120),
      proposedPlain: plain,
      italics,
      links,
      portable,
      skipWrite: Boolean(existing) && existing === plain,
    };
  });

  const methodDocs = [methodology, methodologyDraft].filter(Boolean) as MethodDoc[];
  const methodPlan = methodDocs.map((doc) => {
    const nested = doc.participants;
    const needsNest =
      !nested?.heading && !nested?.body && !nested?.image
        ? Boolean(doc.participantsHeading || doc.participantsBody || doc.participantsPhoto)
        : false;
    return {
      id: doc._id,
      needsNest,
      hasNested: Boolean(nested?.heading || nested?.body || nested?.image),
      sectionCount: Array.isArray(doc.sections) ? doc.sections.length : 0,
      sectionHeadings: Array.isArray(doc.sections)
        ? doc.sections.map((section) => {
            const heading = section && typeof section === "object" ? (section as { heading?: { en?: string } }).heading : null;
            return heading?.en || "(no English heading)";
          })
        : [],
      participants: needsNest
        ? {
            heading: doc.participantsHeading,
            body: doc.participantsBody,
            image: doc.participantsPhoto,
          }
        : nested,
    };
  });

  console.log(`Mode: ${write ? "WRITE" : "DRY RUN"}`);
  console.log("\n=== Research Methodology ===");
  for (const row of methodPlan) {
    console.log(`\n${row.id}`);
    console.log(`  sections (${row.sectionCount}): ${row.sectionHeadings.join(" → ") || "(none)"}`);
    console.log(`  participants nested: ${row.hasNested ? "yes" : "no"}; needs migrate: ${row.needsNest ? "yes" : "no"}`);
  }

  console.log("\n=== Publications list (website order) ===");
  const byOrder = (a: (typeof pubPlan)[number], b: (typeof pubPlan)[number]) => {
    const ao = a.displayOrder ?? 999;
    const bo = b.displayOrder ?? 999;
    if (ao !== bo) return ao - bo;
    return a.id.localeCompare(b.id);
  };
  const articles = pubPlan.filter((row) => row.category === "publication").sort(byOrder);
  const dissertations = pubPlan.filter((row) => row.category === "dissertation").sort(byOrder);
  const ordered = [...articles, ...dissertations];
  function printRows(label: string, rows: typeof pubPlan) {
    console.log(`\n-- ${label} --`);
    rows.forEach((row, index) => {
      console.log(`\n${index + 1}. order=${row.displayOrder ?? "-"}  ${row.id}`);
      console.log(`  APA: ${row.proposedPlain}`);
      console.log(`  italics: ${row.italics.length ? row.italics.join(" | ") : "(none)"}`);
      console.log(`  links: ${row.links.length ? row.links.join(" | ") : "(none)"}`);
      if (row.alreadyHasCitation) console.log(`  existing citation: ${row.existingPreview || "(empty)"}`);
      console.log(`  action: ${row.skipWrite ? "skip (already matches)" : "set citation + category"}`);
    });
  }
  printRows("Publication", articles);
  printRows("Dissertation", dissertations);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(backupDir, { recursive: true });
  const reportFile = path.join(backupDir, `research-citations-dry-run-${stamp}.json`);
  writeFileSync(
    reportFile,
    `${JSON.stringify({ mode: write ? "write" : "dry-run", methodology: methodPlan, publications: ordered }, null, 2)}\n`,
  );
  console.log(`\nReport: ${path.relative(process.cwd(), reportFile)}`);

  if (!write) {
    console.log("\nDry run only. Re-run with --write to backup and apply.");
    return;
  }

  const backupFile = path.join(backupDir, `research-citations-before-write-${stamp}.json`);
  writeFileSync(
    backupFile,
    `${JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        methodology: methodDocs,
        publications: pubs,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Backup: ${path.relative(process.cwd(), backupFile)}`);

  for (const row of methodPlan) {
    if (!row.needsNest || !row.participants) continue;
    await client
      .patch(row.id)
      .set({ participants: row.participants })
      .commit({ autoGenerateArrayKeys: true });
    console.log(`Nested participants on ${row.id}`);
  }

  for (const row of pubPlan) {
    if (row.skipWrite) {
      // Still ensure category is set for Studio.
      const doc = pubs.find((item) => item._id === row.id);
      if (doc && doc.category !== row.category) {
        await client.patch(row.id).set({ category: row.category }).commit();
        console.log(`Set category on ${row.id}`);
      }
      continue;
    }
    await client
      .patch(row.id)
      .set({
        citation: row.portable,
        category: row.category,
        displayOrder: row.displayOrder ?? 0,
      })
      .commit({ autoGenerateArrayKeys: false });
    console.log(`Wrote citation on ${row.id}`);
  }

  console.log("\nWrite complete.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
