/**
 * Find document fields that are no longer in the Studio schema.
 * Empty unknown fields: unset (and patch published docs in place).
 * Non-empty unknown fields: report only — do not change.
 *
 * Usage: npx tsx scripts/cleanup-unknown-fields.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
import { schemaTypes } from "@/cms/schemaTypes";

loadEnvConfig(process.cwd());

const SYSTEM_KEYS = new Set([
  "_id",
  "_type",
  "_rev",
  "_createdAt",
  "_updatedAt",
  "_updatedBy",
  "_system",
  "_originalId",
]);

type Finding = {
  _id: string;
  _type: string;
  field: string;
  empty: boolean;
  summary: string;
};

function allowedFieldsByType() {
  const map = new Map<string, Set<string>>();
  for (const type of schemaTypes) {
    const def = type as { name?: string; type?: string; fields?: { name?: string }[] };
    if (def.type !== "document" || !def.name) continue;
    map.set(def.name, new Set((def.fields || []).map((field) => field.name).filter(Boolean) as string[]));
  }
  return map;
}

function isEmpty(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (typeof value === "number" || typeof value === "boolean") return false;
  if (Array.isArray(value)) return value.length === 0 || value.every(isEmpty);
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record._ref === "string" && record._ref.trim()) return false;
    const keys = Object.keys(record).filter((key) => !key.startsWith("_"));
    if (!keys.length) return true;
    return keys.every((key) => isEmpty(record[key]));
  }
  return false;
}

function summarize(value: unknown): string {
  if (value == null) return "(null)";
  if (typeof value === "string") return value.trim().slice(0, 80) || "(empty string)";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `array(${value.length})`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record._ref === "string") return `ref:${record._ref}`;
    const locales = ["en", "es", "zh"]
      .map((lang) => {
        const text = record[lang];
        if (typeof text !== "string" || !text.trim()) return null;
        return `${lang}=${text.trim().slice(0, 40)}`;
      })
      .filter(Boolean);
    if (locales.length) return locales.join(" | ");
    return `object(${Object.keys(record).filter((key) => !key.startsWith("_")).join(",") || "meta-only"})`;
  }
  return typeof value;
}

async function main() {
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
    perspective: "raw",
  });

  const allowed = allowedFieldsByType();
  const docs = await client.fetch<Record<string, unknown>[]>(
    `*[!(_type match "system.*") && !(_type match "sanity.*")]`,
  );

  const findings: Finding[] = [];
  const unknownTypes = new Map<string, number>();

  for (const doc of docs) {
    const id = String(doc._id || "");
    const type = String(doc._type || "");
    const fields = allowed.get(type);
    if (!fields) {
      unknownTypes.set(type, (unknownTypes.get(type) || 0) + 1);
      continue;
    }
    for (const [key, value] of Object.entries(doc)) {
      if (SYSTEM_KEYS.has(key) || key.startsWith("_")) continue;
      if (fields.has(key)) continue;
      findings.push({
        _id: id,
        _type: type,
        field: key,
        empty: isEmpty(value),
        summary: summarize(value),
      });
    }
  }

  findings.sort((a, b) => a._type.localeCompare(b._type) || a._id.localeCompare(b._id) || a.field.localeCompare(b.field));

  const empty = findings.filter((item) => item.empty);
  const kept = findings.filter((item) => !item.empty);
  const affectedIds = [...new Set(findings.map((item) => item._id))];
  const affectedDocs = docs.filter((doc) => affectedIds.includes(String(doc._id)));

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `unknown-fields-before-cleanup-${stamp}.json`);
  const reportFile = path.join(backupDir, `unknown-fields-report-${stamp}.json`);
  writeFileSync(
    backupFile,
    `${JSON.stringify({ exportedAt: new Date().toISOString(), dataset, documents: affectedDocs }, null, 2)}\n`,
  );
  writeFileSync(
    reportFile,
    `${JSON.stringify({ exportedAt: new Date().toISOString(), unknownTypes: Object.fromEntries(unknownTypes), findings, empty, kept }, null, 2)}\n`,
  );

  console.log(`Schema document types: ${[...allowed.keys()].sort().join(", ")}`);
  console.log(`Scanned documents: ${docs.length}`);
  console.log(`Unknown-type documents (skipped, not unset):`);
  if (!unknownTypes.size) console.log("  (none)");
  for (const [type, count] of [...unknownTypes.entries()].sort()) console.log(`  ${type}: ${count}`);
  console.log(`\nUnknown fields with content (left alone): ${kept.length}`);
  for (const item of kept) {
    console.log(`  KEEP\t${item._type}\t${item._id}\t${item.field}\t${item.summary}`);
  }
  console.log(`\nUnknown fields empty (will unset): ${empty.length}`);
  for (const item of empty) {
    console.log(`  UNSET\t${item._type}\t${item._id}\t${item.field}\t${item.summary}`);
  }
  console.log(`\nBackup: ${path.relative(process.cwd(), backupFile)}`);
  console.log(`Report: ${path.relative(process.cwd(), reportFile)}`);

  if (!empty.length) {
    console.log("Nothing to unset.");
    return;
  }

  const byDoc = new Map<string, string[]>();
  for (const item of empty) {
    const list = byDoc.get(item._id) || [];
    list.push(item.field);
    byDoc.set(item._id, list);
  }

  for (const [id, fields] of byDoc) {
    const unique = [...new Set(fields)];
    await client.patch(id).unset(unique).commit();
    console.log(`Unset ${unique.join(", ")} on ${id}`);
  }

  // Re-check published docs that were patched; draft patches already update Studio.
  const publishedPatched = [...byDoc.keys()].filter((id) => !id.startsWith("drafts."));
  console.log(`\nPublished documents patched in place: ${publishedPatched.length}`);
  for (const id of publishedPatched) console.log(`  published\t${id}`);

  const after = await client.fetch<Record<string, unknown>[]>(`*[_id in $ids]`, { ids: [...byDoc.keys()] });
  const leftover: Finding[] = [];
  for (const doc of after) {
    const id = String(doc._id || "");
    const type = String(doc._type || "");
    const fields = allowed.get(type);
    if (!fields) continue;
    const expected = byDoc.get(id) || [];
    for (const field of expected) {
      if (field in doc) {
        leftover.push({
          _id: id,
          _type: type,
          field,
          empty: isEmpty(doc[field]),
          summary: summarize(doc[field]),
        });
      }
    }
  }
  if (leftover.length) {
    console.error("Some empty unknown fields remain after unset:");
    for (const item of leftover) console.error(`  ${item._id} ${item.field}`);
    process.exit(1);
  }
  console.log("All empty unknown fields unset.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
