/**
 * Translate one Sanity document (auto languages from registry / story.originalLanguage).
 *
 *   npx tsx scripts/translate-doc.ts --id=homePage                 # dry run
 *   npx tsx scripts/translate-doc.ts --id=homePage --write         # backup + Gemini + write
 *   npx tsx scripts/translate-doc.ts --id=homePage --baseline      # dry run seal i18n only
 *   npx tsx scripts/translate-doc.ts --id=homePage --baseline --write
 */
import { loadEnvConfig } from "@next/env";
import { baselineDocument, buildBaselineReport, buildReport, translateDocument } from "@/lib/translate/run";
import { translateReadClient, publishedId } from "@/lib/translate/client";
import { formatQuotaDetailsForLog } from "@/lib/translate/rate-limit";
import type { TranslateDocumentReport } from "@/lib/translate/types";

loadEnvConfig(process.cwd());

function argValue(name: string) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((item) => item.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : "";
}

async function main() {
  const id = publishedId(
    argValue("id") || process.argv.find((item) => !item.startsWith("-") && item !== process.argv[1]) || "",
  );
  const write = process.argv.includes("--write");
  const baseline = process.argv.includes("--baseline");
  if (!id) {
    console.error(
      "Usage: npx tsx scripts/translate-doc.ts --id=<documentId> [--baseline] [--write]",
    );
    process.exit(1);
  }

  if (baseline) {
    if (!write) {
      const client = translateReadClient();
      const doc = await client.getDocument(id);
      if (!doc) throw new Error(`Document not found: ${id}`);
      const report = buildBaselineReport(doc as Record<string, unknown>, true);
      printReport(report);
      console.log("\nDry run only. Re-run with --baseline --write to backup and seal i18n (no Gemini).");
      return;
    }
    const report = await baselineDocument({ id, dryRun: false });
    printReport(report);
    if (report.backupPath) console.log(`\nBackup: ${report.backupPath}`);
    if (report.draftSynced) console.log("Draft twin synced.");
    console.log(`\nSealed ${(report.written || []).length} field baselines.`);
    return;
  }

  if (!write) {
    const client = translateReadClient();
    const doc = await client.getDocument(id);
    if (!doc) throw new Error(`Document not found: ${id}`);
    const report = buildReport(doc as Record<string, unknown>, true);
    printReport(report);
    console.log("\nDry run only. Re-run with --write after confirm (backs up first, then writes).");
    return;
  }

  const report = await translateDocument({ id, dryRun: false });
  printReport(report);
  if (report.backupPath) console.log(`\nBackup: ${report.backupPath}`);
  if (report.draftSynced) console.log("Draft twin synced.");
  const failed = (report.written || []).filter((item) => !item.ok);
  const ok = (report.written || []).filter((item) => item.ok);
  console.log(`\nWrote ${ok.length} field updates; ${failed.length} failures.`);
  console.log(`Failed batches: ${report.batchFailures?.length || 0}`);
  for (const item of report.batchFailures || []) {
    console.log(
      `  BATCH FAIL [${item.targetLang} #${item.batchIndex}] chars=${item.sourceChars} paths=${item.paths.join(", ")}: ${item.error.slice(0, 200)}`,
    );
  }
  for (const item of failed) {
    console.log(`  FAIL ${item.path} [${item.targetLang}]: ${item.error}`);
  }
  if (report.stoppedDueToDailyLimit) {
    console.log("\nStopped early: daily limit or Gemini quota reached.");
    if (report.stopReason) console.log(`Stop reason: ${report.stopReason}`);
    if (report.quotaDetails) console.log(formatQuotaDetailsForLog(report.quotaDetails));
  }
}

function printReport(report: TranslateDocumentReport) {
  console.log(`Document: ${report.id} (${report.type})`);
  console.log(`Source language: ${report.sourceLang}`);
  console.log(`Mode: ${report.dryRun ? "dry-run" : "write"}${report.mode === "baseline" ? " baseline" : ""}`);
  console.log(
    `Plans: ${report.plans.length} | translate: ${report.toTranslate.length} | baseline: ${report.toBaseline?.length || 0} | review: ${report.markReview.length} | skip: ${report.skipped.length}`,
  );
  console.log(`Estimated chars (to translate): ${report.estimatedChars}`);
  console.log(`Estimated Gemini requests: ${report.estimatedRequests}`);
  if (report.mode === "baseline") {
    console.log("\nTo baseline (seal i18n only):");
    if (!report.toBaseline?.length) {
      console.log("  (none)");
    } else {
      for (const plan of report.toBaseline) {
        console.log(`  - ${plan.path} → ${plan.targetLang} (${plan.kind})`);
      }
    }
  } else {
    console.log("\nTo translate:");
    if (!report.toTranslate.length) {
      console.log("  (none)");
    } else {
      for (const plan of report.toTranslate) {
        const fallback = plan.fallbackSource ? `, fallback_source=${plan.sourceLang}` : "";
        console.log(
          `  - ${plan.path} → ${plan.targetLang} (${plan.decision.reason}, ${plan.sourceChars} chars, ${plan.kind}${fallback})`,
        );
      }
    }
  }
  if (report.markReview.length) {
    console.log("\nNeeds review (will not overwrite):");
    for (const plan of report.markReview) {
      console.log(`  - ${plan.path} → ${plan.targetLang}`);
    }
  }
  const skipReasons = new Map<string, number>();
  for (const plan of report.skipped) {
    const reason = plan.decision.action === "skip" ? plan.decision.reason : "other";
    skipReasons.set(reason, (skipReasons.get(reason) || 0) + 1);
  }
  if (skipReasons.size) {
    console.log("\nSkip reasons:");
    for (const [reason, count] of [...skipReasons.entries()].sort()) {
      console.log(`  - ${reason}: ${count}`);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
