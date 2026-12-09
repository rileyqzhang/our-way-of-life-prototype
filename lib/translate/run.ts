import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { countOpeningTags, estimateRequestCount, packPlansIntoBatches } from "@/lib/translate/batch";
import { draftId, publishedId, translateReadClient, translateWriteClient } from "@/lib/translate/client";
import {
  nextMetaAfterBaseline,
  nextMetaAfterReview,
  nextMetaAfterSuccess,
  planForBaselineField,
  planForLocaleField,
} from "@/lib/translate/detect";
import { blocksToTagged, taggedToBlocks } from "@/lib/translate/portable-text";
import type { TranslateProvider } from "@/lib/translate/provider";
import { createGeminiProvider } from "@/lib/translate/providers/gemini";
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

function encodeForProvider(plan: FieldPlan): { key: string; kind: "string" | "text" | "tagged"; text: string; passthrough?: Record<string, unknown>; tagCounts: Record<string, number> } {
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
  encoded: { passthrough?: Record<string, unknown>; tagCounts: Record<string, number> },
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (plan.kind === "string" || plan.kind === "text") {
    if (/<(?:p|strong|em|a|mark|storyImage)\b/i.test(translated)) {
      return { ok: false, error: "Unexpected markup in plain string translation" };
    }
    return { ok: true, value: translated };
  }
  const sourceParas = countOpeningTags(encoded.text || "", "p");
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
  const draftDoc = await client.getDocument(draft);
  if (draftDoc) {
    await client.patch(draft).set(input.sets).commit({ autoGenerateArrayKeys: true });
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
  const results: TranslateFieldResult[] = [];
  const batchFailures: TranslateBatchFailure[] = [];
  let draftSynced = false;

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

  const batches = packPlansIntoBatches(report.toTranslate);
  for (const batch of batches) {
    const encoded = batch.plans.map((plan) => ({ plan, enc: encodeForProvider(plan) }));
    let translations: Record<string, string> = {};
    try {
      const response = await provider.translateBatch({
        sourceLang: report.sourceLang,
        targetLang: batch.targetLang,
        fields: encoded.map(({ enc }) => ({ key: enc.key, kind: enc.kind, text: enc.text })),
      });
      translations = response.translations;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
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
      continue;
    }

    const batchSets: Record<string, unknown> = {};
    const batchOk: TranslateFieldResult[] = [];
    const batchFieldErrors: string[] = [];

    for (const { plan, enc } of encoded) {
      const raw = translations[enc.key];
      if (typeof raw !== "string") {
        const error = "Missing translation in provider response";
        batchFieldErrors.push(`${plan.path}: ${error}`);
        results.push({ path: plan.path, targetLang: plan.targetLang, ok: false, error });
        continue;
      }
      const decoded = decodeFromProvider(plan, raw, enc);
      if (!decoded.ok) {
        batchFieldErrors.push(`${plan.path}: ${decoded.error}`);
        results.push({ path: plan.path, targetLang: plan.targetLang, ok: false, error: decoded.error });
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

    if (batchFieldErrors.length) {
      batchFailures.push({
        targetLang: batch.targetLang,
        batchIndex: batch.index,
        paths: batch.plans.map((plan) => plan.path),
        sourceChars: batch.sourceChars,
        error: batchFieldErrors.join("; "),
      });
    }

    // Write successful fields from this batch even if some fields in the batch failed validation.
    if (Object.keys(batchSets).length) {
      const synced = await writeTranslationSets({ publishedId: id, sets: batchSets });
      draftSynced = draftSynced || synced.draftSynced;
      results.push(...batchOk);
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
  const backups: Record<string, unknown>[] = [];
  const documentReports: TranslateDocumentReport[] = [];
  const provider = options.provider || createGeminiProvider();

  for (const summary of scan.documents) {
    if (!summary.toTranslate.length && !summary.markReview.length) {
      documentReports.push(summary);
      continue;
    }
    const client = translateReadClient();
    const doc = await client.getDocument(summary.id);
    if (doc) backups.push(doc as Record<string, unknown>);
    const report = await translateDocument({ id: summary.id, dryRun: false, provider });
    documentReports.push(report);
  }

  writeFileSync(
    backupPath,
    `${JSON.stringify({ writtenAt: new Date().toISOString(), documents: backups }, null, 2)}\n`,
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
