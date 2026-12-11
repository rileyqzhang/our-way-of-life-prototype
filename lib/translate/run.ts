import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { countOpeningTags, estimateRequestCount, packPlansIntoBatches } from "@/lib/translate/batch";
import { draftId, publishedId, translateReadClient, translateWriteClient } from "@/lib/translate/client";
import {
  DailyLimitReachedError,
  FallbackLimitReachedError,
  getGeminiDailyUsage,
  getGeminiFallbackDailyUsage,
  QuotaExceededError,
} from "@/lib/translate/rate-limit";
import {
  nextMetaAfterBaseline,
  nextMetaAfterReview,
  nextMetaAfterSuccess,
  planForBaselineField,
  planForLocaleField,
} from "@/lib/translate/detect";
import { contentHash } from "@/lib/translate/hash";
import { blocksToTagged, taggedToBlocks } from "@/lib/translate/portable-text";
import type { TranslateProvider } from "@/lib/translate/provider";
import { createGeminiFallbackProvider, createGeminiProvider } from "@/lib/translate/providers/gemini";
import {
  collectFromDocument,
  isTranslatableType,
  sourceLanguageFor,
  TRANSLATABLE_TYPES,
  type TranslatableType,
} from "@/lib/translate/registry";
import type {
  BaselineBatchReport,
  FieldPlan,
  TranslateBatchFailure,
  TranslateBatchReport,
  TranslateDocumentReport,
  TranslateFieldResult,
  TranslationMeta,
} from "@/lib/translate/types";

type EncodedField = {
  key: string;
  kind: "string" | "text" | "tagged";
  text: string;
  passthrough?: Record<string, unknown>;
  tagCounts: Record<string, number>;
};

function encodeForProvider(plan: FieldPlan): EncodedField {
  const key = `${plan.path}::${plan.targetLang}`;
  if (plan.kind === "string" || plan.kind === "text") {
    const text = typeof plan.sourceValue === "string" ? plan.sourceValue : "";
    return { key, kind: plan.kind === "string" ? "string" : "text", text, tagCounts: {} };
  }
  const { tagged, passthrough, tagCounts } = blocksToTagged(plan.sourceValue);
  return { key, kind: "tagged", text: tagged, passthrough, tagCounts };
}

function decodeFromProvider(
  plan: FieldPlan,
  translated: string,
  encoded: EncodedField,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (plan.kind === "string" || plan.kind === "text") {
    if (/<(?:p|strong|em|a|mark|storyImage)\b/i.test(translated)) {
      return { ok: false, error: "Unexpected markup in plain string translation" };
    }
    return { ok: true, value: translated };
  }
  const sourceParas = countOpeningTags(encoded.text, "p");
  const outParas = countOpeningTags(translated, "p");
  if (sourceParas !== outParas) {
    return { ok: false, error: `Paragraph count mismatch: expected ${sourceParas}, got ${outParas}` };
  }
  const decoded = taggedToBlocks(translated, encoded.passthrough || {}, encoded.tagCounts);
  if (!decoded.ok) return decoded;
  const sourceBlocks = Array.isArray(plan.sourceValue) ? plan.sourceValue.length : 0;
  if (sourceBlocks && decoded.blocks.length !== sourceBlocks) {
    return {
      ok: false,
      error: `Block count mismatch: expected ${sourceBlocks}, got ${decoded.blocks.length}`,
    };
  }
  return { ok: true, value: decoded.blocks };
}

export function buildReport(doc: Record<string, unknown>, dryRun: boolean): TranslateDocumentReport {
  const type = String(doc._type || "");
  const id = String(doc._id || "");
  if (!isTranslatableType(type)) {
    return {
      id,
      type,
      sourceLang: "en",
      dryRun,
      plans: [],
      toTranslate: [],
      markReview: [],
      skipped: [],
      estimatedChars: 0,
      estimatedRequests: 0,
    };
  }
  const sourceLang = sourceLanguageFor(doc);
  const fields = collectFromDocument(doc);
  const plans = fields.flatMap((field) =>
    planForLocaleField({
      path: field.path,
      kind: field.kind,
      sourceLang,
      locale: field.locale,
    }),
  );
  const toTranslate = plans.filter((plan) => plan.decision.action === "translate");
  const markReview = plans.filter((plan) => plan.decision.action === "mark_review");
  const skipped = plans.filter((plan) => plan.decision.action === "skip");
  const estimatedChars = toTranslate.reduce((sum, plan) => sum + plan.sourceChars, 0);
  const estimatedRequests = estimateRequestCount(toTranslate);
  return {
    id,
    type,
    sourceLang,
    dryRun,
    mode: "translate",
    plans,
    toTranslate,
    markReview,
    skipped,
    estimatedChars,
    estimatedRequests,
  };
}

export function buildBaselineReport(doc: Record<string, unknown>, dryRun: boolean): TranslateDocumentReport {
  const type = String(doc._type || "");
  const id = String(doc._id || "");
  if (!isTranslatableType(type)) {
    return {
      id,
      type,
      sourceLang: "en",
      dryRun,
      mode: "baseline",
      plans: [],
      toTranslate: [],
      toBaseline: [],
      markReview: [],
      skipped: [],
      estimatedChars: 0,
      estimatedRequests: 0,
    };
  }
  const sourceLang = sourceLanguageFor(doc);
  const fields = collectFromDocument(doc);
  const plans = fields.flatMap((field) =>
    planForBaselineField({
      path: field.path,
      kind: field.kind,
      sourceLang,
      locale: field.locale,
    }),
  );
  const toBaseline = plans.filter((plan) => plan.decision.action === "baseline");
  const skipped = plans.filter((plan) => plan.decision.action === "skip");
  return {
    id,
    type,
    sourceLang,
    dryRun,
    mode: "baseline",
    plans,
    toTranslate: [],
    toBaseline,
    markReview: [],
    skipped,
    estimatedChars: 0,
    estimatedRequests: 0,
  };
}

/** Resolve a Sanity JSON-path used in patch().set() keys (supports [_key=="..."]). */
export function valueAtSanityPath(doc: Record<string, unknown> | null | undefined, pathExpr: string): unknown {
  if (!doc || !pathExpr) return undefined;
  const parts = pathExpr.match(/[^[\].]+|\[_key=="[^"]+"\]|\[\d+\]/g) || [];
  let current: unknown = doc;
  for (const part of parts) {
    if (current == null || typeof current !== "object") return undefined;
    const keyMatch = part.match(/^\[_key=="([^"]+)"\]$/);
    const indexMatch = part.match(/^\[(\d+)\]$/);
    if (keyMatch) {
      if (!Array.isArray(current)) return undefined;
      current = current.find((item) => item && typeof item === "object" && (item as { _key?: string })._key === keyMatch[1]);
      continue;
    }
    if (indexMatch) {
      if (!Array.isArray(current)) return undefined;
      current = current[Number(indexMatch[1])];
      continue;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/** Drop array/object `_key` so Sanity auto-keys do not false-fail read-back checks. */
function withoutKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (key === "_key") continue;
      out[key] = withoutKeys(nested);
    }
    return out;
  }
  return value;
}

function assertWrittenSets(docId: string, doc: Record<string, unknown> | null | undefined, sets: Record<string, unknown>) {
  if (!doc) throw new Error(`Write verify failed: ${docId} missing after patch`);
  const mismatches: string[] = [];
  for (const [fieldPath, expected] of Object.entries(sets)) {
    const actual = valueAtSanityPath(doc, fieldPath);
    if (contentHash(withoutKeys(actual)) !== contentHash(withoutKeys(expected))) {
      mismatches.push(fieldPath);
    }
  }
  if (mismatches.length) {
    throw new Error(`Write verify failed for ${docId}: content mismatch on ${mismatches.join(", ")}`);
  }
}

/** Write the same locale patches to the published doc and, if present, its drafts. twin. */
export async function writeTranslationSets(input: {
  publishedId: string;
  sets: Record<string, unknown>;
}): Promise<{ draftSynced: boolean }> {
  if (!Object.keys(input.sets).length) return { draftSynced: false };
  const client = translateWriteClient();
  const pub = publishedId(input.publishedId);
  const draft = draftId(pub);
  // Patching the published id updates live content directly (Editor token).
  await client.patch(pub).set(input.sets).commit({ autoGenerateArrayKeys: true });
  const publishedAfter = await client.getDocument(pub);
  assertWrittenSets(pub, publishedAfter as Record<string, unknown> | undefined, input.sets);
  const draftDoc = await client.getDocument(draft);
  if (draftDoc) {
    await client.patch(draft).set(input.sets).commit({ autoGenerateArrayKeys: true });
    const draftAfter = await client.getDocument(draft);
    assertWrittenSets(draft, draftAfter as Record<string, unknown> | undefined, input.sets);
    return { draftSynced: true };
  }
  return { draftSynced: false };
}

function backupDocument(doc: Record<string, unknown>) {
  const dir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const id = String(doc._id || "doc").replace(/[^\w.-]+/g, "_");
  const file = path.join(dir, `translate-${id}-${stamp}.json`);
  writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`);
  return file;
}

export async function translateDocument(options: {
  id: string;
  dryRun?: boolean;
  provider?: TranslateProvider;
}): Promise<TranslateDocumentReport> {
  const dryRun = options.dryRun !== false;
  const client = translateReadClient();
  const id = publishedId(options.id);
  const doc = await client.getDocument(id);
  if (!doc) throw new Error(`Document not found: ${id}`);
  const report = buildReport(doc as Record<string, unknown>, dryRun);

  if (dryRun) return report;

  const backupPath = backupDocument(doc as Record<string, unknown>);
  const provider = options.provider || createGeminiProvider();
  const fallbackProvider = createGeminiFallbackProvider();
  const results: TranslateFieldResult[] = [];
  const batchFailures: TranslateBatchFailure[] = [];
  let draftSynced = false;
  let fallbackExhausted = false;

  // Mark-review meta updates (no model call) — write immediately.
  if (report.markReview.length) {
    const reviewSets: Record<string, unknown> = {};
    for (const plan of report.markReview) {
      const meta = nextMetaAfterReview({
        meta: plan.meta,
        sourceValue: plan.sourceValue,
        targetLang: plan.targetLang,
      });
      reviewSets[`${plan.path}.i18n`] = mergeMeta(
        reviewSets[`${plan.path}.i18n`] as TranslationMeta | undefined,
        meta,
        plan.meta,
      );
      results.push({ path: plan.path, targetLang: plan.targetLang, ok: true, value: plan.targetValue, meta });
    }
    const synced = await writeTranslationSets({ publishedId: id, sets: reviewSets });
    draftSynced = draftSynced || synced.draftSynced;
  }

  const applyTranslations = (
    items: { plan: FieldPlan; enc: EncodedField }[],
    translations: Record<string, string>,
  ) => {
    const batchSets: Record<string, unknown> = {};
    const batchOk: TranslateFieldResult[] = [];
    const failed: { plan: FieldPlan; enc: EncodedField; error: string }[] = [];

    for (const { plan, enc } of items) {
      const raw = translations[enc.key];
      if (typeof raw !== "string") {
        failed.push({ plan, enc, error: "Missing translation in provider response" });
        continue;
      }
      const decoded = decodeFromProvider(plan, raw, enc);
      if (!decoded.ok) {
        failed.push({ plan, enc, error: decoded.error });
        continue;
      }
      const meta = nextMetaAfterSuccess({
        meta: (batchSets[`${plan.path}.i18n`] as TranslationMeta | undefined) || plan.meta,
        sourceValue: plan.sourceValue,
        targetLang: plan.targetLang,
        translatedValue: decoded.value,
      });
      batchSets[`${plan.path}.${plan.targetLang}`] = decoded.value;
      batchSets[`${plan.path}.i18n`] = meta;
      batchOk.push({ path: plan.path, targetLang: plan.targetLang, ok: true, value: decoded.value, meta });
    }

    return { batchSets, batchOk, failed };
  };

  const tryFallback = async (
    items: { plan: FieldPlan; enc: EncodedField }[],
    batch: { sourceLang: FieldPlan["sourceLang"]; targetLang: FieldPlan["targetLang"]; index: number; sourceChars: number },
    primaryError: string,
  ): Promise<"ok" | "skip" | "fail"> => {
    if (!items.length || fallbackExhausted) return "skip";
    try {
      const response = await fallbackProvider.translateBatch({
        sourceLang: batch.sourceLang,
        targetLang: batch.targetLang,
        fields: items.map(({ enc }) => ({ key: enc.key, kind: enc.kind, text: enc.text })),
      });
      const applied = applyTranslations(items, response.translations);
      if (Object.keys(applied.batchSets).length) {
        const synced = await writeTranslationSets({ publishedId: id, sets: applied.batchSets });
        draftSynced = draftSynced || synced.draftSynced;
        results.push(...applied.batchOk);
      }
      if (applied.failed.length) {
        const error = `fallback after: ${primaryError} | still failed: ${applied.failed.map((row) => `${row.plan.path}: ${row.error}`).join("; ")}`;
        batchFailures.push({
          targetLang: batch.targetLang,
          batchIndex: batch.index,
          paths: applied.failed.map((row) => row.plan.path),
          sourceChars: applied.failed.reduce((sum, row) => sum + row.plan.sourceChars, 0),
          error,
        });
        for (const row of applied.failed) {
          results.push({ path: row.plan.path, targetLang: row.plan.targetLang, ok: false, error: row.error });
        }
        return "fail";
      }
      return "ok";
    } catch (error) {
      if (error instanceof FallbackLimitReachedError) {
        fallbackExhausted = true;
        return "skip";
      }
      const message = error instanceof Error ? error.message : String(error);
      batchFailures.push({
        targetLang: batch.targetLang,
        batchIndex: batch.index,
        paths: items.map(({ plan }) => plan.path),
        sourceChars: items.reduce((sum, row) => sum + row.plan.sourceChars, 0),
        error: `fallback failed after: ${primaryError} | ${message}`,
      });
      for (const { plan } of items) {
        results.push({ path: plan.path, targetLang: plan.targetLang, ok: false, error: message });
      }
      return "fail";
    }
  };

  const batches = packPlansIntoBatches(report.toTranslate);
  for (const batch of batches) {
    const encoded = batch.plans.map((plan) => ({ plan, enc: encodeForProvider(plan) }));
    let translations: Record<string, string> | null = null;
    let primaryError = "";

    try {
      const response = await provider.translateBatch({
        sourceLang: batch.sourceLang,
        targetLang: batch.targetLang,
        fields: encoded.map(({ enc }) => ({ key: enc.key, kind: enc.kind, text: enc.text })),
      });
      translations = response.translations;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stopRun = error instanceof DailyLimitReachedError || error instanceof QuotaExceededError;
      if (stopRun) {
        // Do not mark remaining batches as failed — leave them for the next resume.
        return {
          ...report,
          dryRun: false,
          estimatedRequests: batches.length,
          written: results,
          batchFailures,
          draftSynced,
          backupPath,
          stoppedDueToDailyLimit: true,
          stopReason: error instanceof Error ? error.message : String(error),
          quotaDetails: error instanceof QuotaExceededError ? error.details : undefined,
        };
      }
      primaryError = message;
      const fallbackResult = await tryFallback(encoded, batch, primaryError);
      if (fallbackResult === "skip") {
        batchFailures.push({
          targetLang: batch.targetLang,
          batchIndex: batch.index,
          paths: batch.plans.map((plan) => plan.path),
          sourceChars: batch.sourceChars,
          error: message,
        });
        for (const { plan } of encoded) {
          results.push({ path: plan.path, targetLang: plan.targetLang, ok: false, error: message });
        }
      }
      continue;
    }

    const applied = applyTranslations(encoded, translations!);
    if (Object.keys(applied.batchSets).length) {
      const synced = await writeTranslationSets({ publishedId: id, sets: applied.batchSets });
      draftSynced = draftSynced || synced.draftSynced;
      results.push(...applied.batchOk);
    }

    if (applied.failed.length) {
      primaryError = applied.failed.map((row) => `${row.plan.path}: ${row.error}`).join("; ");
      const fallbackItems = applied.failed.map((row) => ({ plan: row.plan, enc: row.enc }));
      const fallbackResult = await tryFallback(fallbackItems, batch, primaryError);
      if (fallbackResult === "skip") {
        batchFailures.push({
          targetLang: batch.targetLang,
          batchIndex: batch.index,
          paths: applied.failed.map((row) => row.plan.path),
          sourceChars: applied.failed.reduce((sum, row) => sum + row.plan.sourceChars, 0),
          error: primaryError,
        });
        for (const row of applied.failed) {
          results.push({ path: row.plan.path, targetLang: row.plan.targetLang, ok: false, error: row.error });
        }
      }
    }
  }

  return {
    ...report,
    dryRun: false,
    estimatedRequests: batches.length,
    written: results,
    batchFailures,
    draftSynced,
    backupPath,
  };
}

function mergeMeta(existing: TranslationMeta | undefined, incoming: TranslationMeta, base: TranslationMeta): TranslationMeta {
  return {
    sourceHash: incoming.sourceHash || existing?.sourceHash || base.sourceHash,
    generated: { ...(base.generated || {}), ...(existing?.generated || {}), ...(incoming.generated || {}) },
    needsReview: { ...(base.needsReview || {}), ...(existing?.needsReview || {}), ...(incoming.needsReview || {}) },
  };
}

/** Translate many published documents (backup + chunked Gemini + per-batch write). */
export async function translateDocuments(options: {
  ids?: string[];
  types?: TranslatableType[];
  dryRun?: boolean;
  provider?: TranslateProvider;
}): Promise<TranslateBatchReport & { documentReports: TranslateDocumentReport[]; backupPath?: string }> {
  const dryRun = options.dryRun !== false;
  const scan = await scanTranslateDocuments({ ids: options.ids, types: options.types, dryRun: true });
  if (dryRun) {
    return { ...scan, documentReports: scan.documents };
  }

  const dir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(dir, `translate-batch-${stamp}.json`);
  const progressPath = path.join(dir, `translate-progress-${stamp}.json`);
  const backups: Record<string, unknown>[] = [];
  const documentReports: TranslateDocumentReport[] = [];
  const provider = options.provider || createGeminiProvider();
  let stoppedDueToDailyLimit = false;
  let stopReason: string | undefined;
  let quotaDetails: TranslateDocumentReport["quotaDetails"];
  const remaining: { id: string; type: string; fields: number; chars: number }[] = [];

  for (const summary of scan.documents) {
    if (stoppedDueToDailyLimit) {
      if (summary.toTranslate.length || summary.markReview.length) {
        remaining.push({
          id: summary.id,
          type: summary.type,
          fields: summary.toTranslate.length,
          chars: summary.estimatedChars,
        });
      }
      documentReports.push(summary);
      continue;
    }
    if (!summary.toTranslate.length && !summary.markReview.length) {
      documentReports.push(summary);
      continue;
    }
    const client = translateReadClient();
    const doc = await client.getDocument(summary.id);
    if (doc) backups.push(doc as Record<string, unknown>);
    const report = await translateDocument({ id: summary.id, dryRun: false, provider });
    documentReports.push(report);
    if (report.stoppedDueToDailyLimit) {
      stoppedDueToDailyLimit = true;
      stopReason = report.stopReason;
      quotaDetails = report.quotaDetails;
      // Unfinished plans on this doc (not yet attempted, or true failures) + later docs
      const done = new Set(
        (report.written || [])
          .filter((item) => item.ok)
          .map((item) => `${item.path}::${item.targetLang}`),
      );
      const unfinished = report.toTranslate.filter((plan) => !done.has(`${plan.path}::${plan.targetLang}`));
      remaining.push({
        id: report.id,
        type: report.type,
        fields: unfinished.length,
        chars: unfinished.reduce((sum, plan) => sum + plan.sourceChars, 0),
      });
    }
  }

  writeFileSync(
    backupPath,
    `${JSON.stringify({ writtenAt: new Date().toISOString(), documents: backups }, null, 2)}\n`,
  );

  const usage = getGeminiDailyUsage();
  const fallbackUsage = getGeminiFallbackDailyUsage();
  writeFileSync(
    progressPath,
    `${JSON.stringify(
      {
        writtenAt: new Date().toISOString(),
        stoppedDueToDailyLimit,
        stopReason,
        quotaDetails,
        geminiUsage: usage,
        geminiFallbackUsage: fallbackUsage,
        completed: documentReports
          .filter((doc) => (doc.written || []).some((item) => item.ok))
          .map((doc) => ({
            id: doc.id,
            type: doc.type,
            wrote: (doc.written || []).filter((item) => item.ok).length,
            failed: (doc.written || []).filter((item) => !item.ok).length,
            failedBatches: doc.batchFailures?.length || 0,
          })),
        remaining,
        remainingChars: remaining.reduce((sum, row) => sum + row.chars, 0),
      },
      null,
      2,
    )}\n`,
  );

  const byType: TranslateBatchReport["byType"] = {};
  for (const report of documentReports) {
    const entry = byType[report.type] || { docs: 0, fields: 0, chars: 0, requests: 0 };
    entry.docs += 1;
    entry.fields += report.toTranslate.length;
    entry.chars += report.estimatedChars;
    entry.requests += report.estimatedRequests;
    byType[report.type] = entry;
  }

  return {
    dryRun: false,
    documents: documentReports,
    documentReports,
    byType,
    totalFields: documentReports.reduce((sum, report) => sum + report.toTranslate.length, 0),
    totalChars: documentReports.reduce((sum, report) => sum + report.estimatedChars, 0),
    totalRequests: documentReports.reduce((sum, report) => sum + report.estimatedRequests, 0),
    backupPath,
    progressPath,
    stoppedDueToDailyLimit,
    stopReason,
    quotaDetails,
  };
}

/** Seal i18n hashes for existing translations (no Gemini). */
export async function baselineDocument(options: {
  id: string;
  dryRun?: boolean;
}): Promise<TranslateDocumentReport> {
  const dryRun = options.dryRun !== false;
  const client = translateReadClient();
  const id = publishedId(options.id);
  const doc = await client.getDocument(id);
  if (!doc) throw new Error(`Document not found: ${id}`);
  const report = buildBaselineReport(doc as Record<string, unknown>, dryRun);
  if (dryRun) return report;

  const backupPath = backupDocument(doc as Record<string, unknown>);
  const sets: Record<string, unknown> = {};
  const results: TranslateFieldResult[] = [];
  for (const plan of report.toBaseline || []) {
    const meta = nextMetaAfterBaseline({
      meta: (sets[`${plan.path}.i18n`] as TranslationMeta | undefined) || plan.meta,
      sourceValue: plan.sourceValue,
      targetLang: plan.targetLang,
      targetValue: plan.targetValue,
    });
    sets[`${plan.path}.i18n`] = meta;
    results.push({ path: plan.path, targetLang: plan.targetLang, ok: true, value: plan.targetValue, meta });
  }
  const { draftSynced } = await writeTranslationSets({ publishedId: id, sets });
  return { ...report, dryRun: false, written: results, draftSynced, backupPath };
}

/** Dry-run (or future batch write) scan across registered types using normal translate decisions. */
export async function scanTranslateDocuments(options: {
  ids?: string[];
  types?: TranslatableType[];
  dryRun?: boolean;
}): Promise<TranslateBatchReport> {
  const dryRun = options.dryRun !== false;
  const client = translateReadClient();
  const types = options.types?.length ? options.types : [...TRANSLATABLE_TYPES];
  let ids = options.ids?.map(publishedId).filter(Boolean) || [];

  if (!ids.length) {
    ids = await client.fetch<string[]>(
      `*[_type in $types && !(_id in path("drafts.**"))]._id`,
      { types },
    );
  }

  const documents: TranslateDocumentReport[] = [];
  for (const id of ids) {
    const doc = await client.getDocument(id);
    if (!doc) continue;
    if (!isTranslatableType(String(doc._type || ""))) continue;
    if (options.types?.length && !options.types.includes(doc._type as TranslatableType)) continue;
    documents.push(buildReport(doc as Record<string, unknown>, dryRun));
  }

  const byType: TranslateBatchReport["byType"] = {};
  for (const report of documents) {
    const entry = byType[report.type] || { docs: 0, fields: 0, chars: 0, requests: 0 };
    entry.docs += 1;
    entry.fields += report.toTranslate.length;
    entry.chars += report.estimatedChars;
    entry.requests += report.estimatedRequests;
    byType[report.type] = entry;
  }

  return {
    dryRun,
    documents,
    byType,
    totalFields: documents.reduce((sum, report) => sum + report.toTranslate.length, 0),
    totalChars: documents.reduce((sum, report) => sum + report.estimatedChars, 0),
    totalRequests: documents.reduce((sum, report) => sum + report.estimatedRequests, 0),
  };
}

export async function baselineDocuments(options: {
  ids?: string[];
  types?: TranslatableType[];
  dryRun?: boolean;
}): Promise<BaselineBatchReport> {
  const dryRun = options.dryRun !== false;
  const client = translateReadClient();
  const types = options.types?.length ? options.types : [...TRANSLATABLE_TYPES];
  let ids = options.ids?.map(publishedId).filter(Boolean) || [];

  if (!ids.length) {
    ids = await client.fetch<string[]>(
      `*[_type in $types && !(_id in path("drafts.**"))]._id`,
      { types },
    );
  }

  const documents: TranslateDocumentReport[] = [];
  const backups: Record<string, unknown>[] = [];
  const setsById = new Map<string, Record<string, unknown>>();

  for (const id of ids) {
    const doc = await client.getDocument(id);
    if (!doc) continue;
    if (!isTranslatableType(String(doc._type || ""))) continue;
    if (options.types?.length && !options.types.includes(doc._type as TranslatableType)) continue;

    const report = buildBaselineReport(doc as Record<string, unknown>, dryRun);
    documents.push(report);
    if (dryRun) continue;

    backups.push(doc as Record<string, unknown>);
    const sets: Record<string, unknown> = {};
    for (const plan of report.toBaseline || []) {
      const meta = nextMetaAfterBaseline({
        meta: (sets[`${plan.path}.i18n`] as TranslationMeta | undefined) || plan.meta,
        sourceValue: plan.sourceValue,
        targetLang: plan.targetLang,
        targetValue: plan.targetValue,
      });
      sets[`${plan.path}.i18n`] = meta;
    }
    if (Object.keys(sets).length) setsById.set(id, sets);
  }

  const byType: Record<string, { docs: number; fields: number }> = {};
  for (const report of documents) {
    const entry = byType[report.type] || { docs: 0, fields: 0 };
    entry.docs += 1;
    entry.fields += report.toBaseline?.length || 0;
    byType[report.type] = entry;
  }
  const totalFields = documents.reduce((sum, report) => sum + (report.toBaseline?.length || 0), 0);

  if (dryRun) {
    return { dryRun: true, documents, byType, totalFields };
  }

  const dir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(dir, `translate-baseline-${stamp}.json`);
  writeFileSync(backupPath, `${JSON.stringify({ writtenAt: new Date().toISOString(), documents: backups }, null, 2)}\n`);

  for (const [id, sets] of setsById) {
    await writeTranslationSets({ publishedId: id, sets });
  }

  return { dryRun: false, documents, byType, totalFields, backupPath };
}
