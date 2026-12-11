/**
 * Batch translate scan / baseline seal across registry types.
 *
 * Translate dry-run (default):
 *   npx tsx scripts/translate-backfill.ts
 *   npx tsx scripts/translate-backfill.ts --only=homePage,story
 *   npx tsx scripts/translate-backfill.ts --id=homePage
 *
 * Baseline (i18n seal, no Gemini):
 *   npx tsx scripts/translate-backfill.ts --baseline
 *   npx tsx scripts/translate-backfill.ts --baseline --write
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { baselineDocuments, scanTranslateDocuments, translateDocuments } from "@/lib/translate/run";
import { formatQuotaDetailsForLog } from "@/lib/translate/rate-limit";
import { TRANSLATABLE_TYPES, type TranslatableType, isTranslatableType } from "@/lib/translate/registry";
import type { FieldPlan, TranslateDocumentReport } from "@/lib/translate/types";

loadEnvConfig(process.cwd());

function argValue(name: string) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((item) => item.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : "";
}

function parseTypes(onlyRaw: string): TranslatableType[] | undefined {
  if (!onlyRaw) return undefined;
  return onlyRaw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      if (!isTranslatableType(item)) throw new Error(`Unknown type: ${item}. Allowed: ${TRANSLATABLE_TYPES.join(", ")}`);
      return item as TranslatableType;
    });
}

function previewValue(value: unknown): string {
  if (value == null) return "(empty)";
  if (typeof value === "string") {
    const one = value.replace(/\s+/g, " ").trim();
    return one.length > 80 ? `${one.slice(0, 80)}…` : one;
  }
  if (Array.isArray(value)) return `[blocks x${value.length}]`;
  return String(value).slice(0, 80);
}

function listPlans(label: string, plans: FieldPlan[]) {
  console.log(`\n## ${label} (${plans.length})`);
  if (!plans.length) {
    console.log("(none)");
    return;
  }
  for (const plan of plans) {
    const fallback = plan.fallbackSource ? ` | fallback_source=${plan.sourceLang}` : "";
    console.log(
      `- ${plan.path} → ${plan.targetLang} | ${plan.kind} | ${plan.decision.reason}${fallback} | src=${previewValue(plan.sourceValue)}`,
    );
  }
}

function printTranslateScan(documents: TranslateDocumentReport[]) {
  const byType = new Map<string, TranslateDocumentReport[]>();
  for (const doc of documents) {
    const list = byType.get(doc.type) || [];
    list.push(doc);
    byType.set(doc.type, list);
  }

  console.log("\n## Per type / document");
  for (const type of [...byType.keys()].sort()) {
    const docs = byType.get(type)!;
    console.log(`\n### ${type} (${docs.length} docs)`);
    for (const doc of docs.sort((a, b) => a.id.localeCompare(b.id))) {
      console.log(
        `- ${doc.id} | source=${doc.sourceLang} | translate=${doc.toTranslate.length} | chars=${doc.estimatedChars} | requests=${doc.estimatedRequests}`,
      );
    }
  }

  const manualHold: FieldPlan[] = [];
  const identicalOk: FieldPlan[] = [];
  const needsReview: FieldPlan[] = [];
  for (const doc of documents) {
    for (const plan of doc.skipped) {
      if (plan.decision.action !== "skip") continue;
      const tagged = { ...plan, path: `${doc.id}::${plan.path}` } as FieldPlan;
      if (plan.decision.reason === "manual_hold") manualHold.push(tagged);
      if (plan.decision.reason === "identical_ok") identicalOk.push(tagged);
    }
    for (const plan of doc.markReview) {
      needsReview.push({ ...plan, path: `${doc.id}::${plan.path}` });
    }
  }

  listPlans("manual_hold", manualHold);
  listPlans("identical_ok", identicalOk);
  listPlans("needsReview", needsReview);
}

async function runBaseline(types: TranslatableType[] | undefined, ids: string[] | undefined, write: boolean) {
  const report = await baselineDocuments({ ids, types, dryRun: !write });
  console.log(`Mode: ${report.dryRun ? "dry-run baseline" : "write baseline"}`);
  console.log(`Documents scanned: ${report.documents.length}`);
  console.log(`Fields to seal: ${report.totalFields}`);
  console.log("\nBy type:");
  for (const type of Object.keys(report.byType).sort()) {
    const row = report.byType[type];
    console.log(`  - ${type}: ${row.fields} fields across ${row.docs} doc(s)`);
  }
  if (report.dryRun) {
    console.log("\nDry run only. Re-run with --baseline --write to backup and seal i18n.");
    return;
  }
  if (report.backupPath) console.log(`\nBackup: ${report.backupPath}`);
  console.log("Baseline metadata written.");
}

async function runTranslateScan(types: TranslatableType[] | undefined, ids: string[] | undefined, write: boolean) {
  if (!write) {
    const report = await scanTranslateDocuments({ ids, types, dryRun: true });
    console.log("Mode: dry-run translate scan");
    console.log(`Documents scanned: ${report.documents.length}`);
    console.log(`Fields to translate: ${report.totalFields}`);
    console.log(`Total chars: ${report.totalChars}`);
    console.log(`Total Gemini requests (~4k char segment batches): ${report.totalRequests}`);

    console.log("\n## By type totals");
    for (const type of Object.keys(report.byType).sort()) {
      const row = report.byType[type];
      console.log(
        `- ${type}: docs=${row.docs} translateFields=${row.fields} chars=${row.chars} requests=${row.requests}`,
      );
    }

    const rpmLow = 5;
    const rpmHigh = 15;
    const minutesLow = report.totalRequests ? Math.ceil(report.totalRequests / rpmHigh) : 0;
    const minutesHigh = report.totalRequests ? Math.ceil(report.totalRequests / rpmLow) : 0;
    console.log("\n## Rate estimate (Gemini free tier ballpark)");
    console.log(`Assuming ${rpmHigh} RPM → ~${minutesLow} min; assuming ${rpmLow} RPM → ~${minutesHigh} min.`);
    console.log("Daily free caps (often ~250–1500 RPD depending on model) may also bind; check Google AI Studio quotas.");

    printTranslateScan(report.documents);

    const dir = path.join(process.cwd(), "source-documents/backups");
    mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const outPath = path.join(dir, `translate-scan-${stamp}.json`);
    writeFileSync(
      outPath,
      `${JSON.stringify(
        {
          writtenAt: new Date().toISOString(),
          totalFields: report.totalFields,
          totalChars: report.totalChars,
          totalRequests: report.totalRequests,
          byType: report.byType,
          documents: report.documents.map((doc) => ({
            id: doc.id,
            type: doc.type,
            sourceLang: doc.sourceLang,
            translate: doc.toTranslate.length,
            chars: doc.estimatedChars,
            requests: doc.estimatedRequests,
            toTranslate: doc.toTranslate.map((plan) => ({
              path: plan.path,
              targetLang: plan.targetLang,
              sourceLang: plan.sourceLang,
              fallbackSource: plan.fallbackSource || false,
              reason: plan.decision.reason,
              chars: plan.sourceChars,
            })),
            manualHold: doc.skipped
              .filter((plan) => plan.decision.action === "skip" && plan.decision.reason === "manual_hold")
              .map((plan) => ({ path: plan.path, targetLang: plan.targetLang })),
            identicalOk: doc.skipped
              .filter((plan) => plan.decision.action === "skip" && plan.decision.reason === "identical_ok")
              .map((plan) => ({
                path: plan.path,
                targetLang: plan.targetLang,
                preview: previewValue(plan.sourceValue),
              })),
            needsReview: doc.markReview.map((plan) => ({ path: plan.path, targetLang: plan.targetLang })),
          })),
        },
        null,
        2,
      )}\n`,
    );
    console.log(`\nFull scan JSON: ${outPath}`);
    console.log("\nDry run only. No writes.");
    return;
  }

  const report = await translateDocuments({ ids, types, dryRun: false });
  console.log("Mode: write translate");
  console.log(`Documents: ${report.documentReports.length}`);
  console.log(`Planned fields: ${report.totalFields} | chars: ${report.totalChars} | requests: ${report.totalRequests}`);
  if (report.backupPath) console.log(`Batch backup: ${report.backupPath}`);

  let okFields = 0;
  let failFields = 0;
  let failBatches = 0;
  for (const doc of report.documentReports) {
    const ok = (doc.written || []).filter((item) => item.ok).length;
    const fail = (doc.written || []).filter((item) => !item.ok).length;
    const batches = doc.batchFailures?.length || 0;
    okFields += ok;
    failFields += fail;
    failBatches += batches;
    if (ok || fail || batches) {
      console.log(
        `- ${doc.id} (${doc.type}): wrote ${ok}, failed fields ${fail}, failed batches ${batches}${doc.draftSynced ? ", draft synced" : ""}`,
      );
      for (const item of doc.batchFailures || []) {
        console.log(
          `    BATCH FAIL [${item.targetLang} #${item.batchIndex}] ${item.paths.join(", ")}: ${item.error.slice(0, 160)}`,
        );
      }
    }
  }
  console.log(`\nTotals: wrote ${okFields} field updates; ${failFields} field failures; ${failBatches} failed batches.`);
  if (report.progressPath) console.log(`Progress file: ${report.progressPath}`);
  if (report.stoppedDueToDailyLimit) {
    console.log(
      "Stopped early: daily limit or Gemini quota reached. Re-run the same command later to continue (unfinished fields were not marked failed).",
    );
    if (report.stopReason) console.log(`Stop reason: ${report.stopReason}`);
    if (report.quotaDetails) console.log(formatQuotaDetailsForLog(report.quotaDetails));
  }
}

async function main() {
  const baseline = process.argv.includes("--baseline");
  const write = process.argv.includes("--write");
  const types = parseTypes(argValue("only"));
  const idRaw = argValue("id");
  const ids = idRaw ? [idRaw] : undefined;

  if (baseline) {
    await runBaseline(types, ids, write);
    return;
  }
  await runTranslateScan(types, ids, write);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
