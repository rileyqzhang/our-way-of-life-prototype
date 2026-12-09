import { charCount, contentHash, isEmptyLocaleContent } from "@/lib/translate/hash";
import { isIdenticalOk } from "@/lib/translate/identical-ok";
import type { FieldDecision, FieldPlan, LocaleCode, LocaleKind, LocaleValue, TranslationMeta } from "@/lib/translate/types";

export function decideField(input: {
  sourceValue: unknown;
  targetValue: unknown;
  meta?: TranslationMeta | null;
  targetLang: LocaleCode;
}): FieldDecision {
  const meta = input.meta || {};
  if (isEmptyLocaleContent(input.sourceValue)) return { action: "skip", reason: "empty_source" };

  const sourceHash = contentHash(input.sourceValue);
  const targetEmpty = isEmptyLocaleContent(input.targetValue);
  const previousSource = meta.sourceHash || "";
  const generatedHash = meta.generated?.[input.targetLang] || "";
  const targetHash = contentHash(input.targetValue);

  if (targetEmpty) return { action: "translate", reason: "empty_target" };

  // Source unchanged → nothing to do (also the publish-loop short circuit).
  // Includes intentional identical strings that were sealed via baseline.
  if (previousSource && previousSource === sourceHash) {
    return { action: "skip", reason: "unchanged" };
  }

  // Target is a verbatim copy of the source locale (e.g. Chinese pasted into en) → translate,
  // unless the text is language-agnostic (years, acronyms) or on the identical-ok whitelist.
  if (targetHash === sourceHash) {
    if (isIdenticalOk(input.sourceValue)) {
      return { action: "skip", reason: "identical_ok" };
    }
    return { action: "translate", reason: "target_equals_source" };
  }

  // No baseline yet and target already has distinct text: keep legacy/human copy (backfill can seal later).
  if (!previousSource) {
    return { action: "skip", reason: "manual_hold" };
  }

  if (generatedHash && targetHash === generatedHash) {
    return { action: "translate", reason: "source_changed_auto" };
  }

  return { action: "mark_review", reason: "source_changed_manual" };
}

/**
 * Baseline mode: seal current source + existing target hashes into i18n.
 * Skip empty source/target (leave for normal translate). Skip if already sealed for this target.
 */
export function decideBaseline(input: {
  sourceValue: unknown;
  targetValue: unknown;
  meta?: TranslationMeta | null;
  targetLang: LocaleCode;
}): FieldDecision {
  if (isEmptyLocaleContent(input.sourceValue)) return { action: "skip", reason: "empty_source" };
  if (isEmptyLocaleContent(input.targetValue)) return { action: "skip", reason: "empty_target" };

  const meta = input.meta || {};
  const sourceHash = contentHash(input.sourceValue);
  const targetHash = contentHash(input.targetValue);
  // Copied source → leave for normal translate; do not seal — unless identical is expected.
  if (targetHash === sourceHash && !isIdenticalOk(input.sourceValue)) {
    return { action: "skip", reason: "target_equals_source" };
  }

  const previousSource = meta.sourceHash || "";
  const generatedHash = meta.generated?.[input.targetLang] || "";

  if (previousSource === sourceHash && generatedHash === targetHash) {
    return { action: "skip", reason: "already_baselined" };
  }

  return { action: "baseline", reason: "seal_existing" };
}

export function planForLocaleField(input: {
  path: string;
  kind: LocaleKind;
  sourceLang: LocaleCode;
  locale: LocaleValue;
}): FieldPlan[] {
  const sourceValue = input.locale[input.sourceLang];
  const meta = input.locale.i18n || {};
  const targets = (["en", "es", "zh"] as LocaleCode[]).filter((lang) => lang !== input.sourceLang);
  return targets.map((targetLang) => {
    const targetValue = input.locale[targetLang];
    const decision = decideField({ sourceValue, targetValue, meta, targetLang });
    return {
      path: input.path,
      kind: input.kind,
      sourceLang: input.sourceLang,
      targetLang,
      decision,
      sourceChars: charCount(sourceValue),
      sourceValue,
      targetValue,
      meta,
    };
  });
}

export function planForBaselineField(input: {
  path: string;
  kind: LocaleKind;
  sourceLang: LocaleCode;
  locale: LocaleValue;
}): FieldPlan[] {
  const sourceValue = input.locale[input.sourceLang];
  const meta = input.locale.i18n || {};
  const targets = (["en", "es", "zh"] as LocaleCode[]).filter((lang) => lang !== input.sourceLang);
  return targets.map((targetLang) => {
    const targetValue = input.locale[targetLang];
    const decision = decideBaseline({ sourceValue, targetValue, meta, targetLang });
    return {
      path: input.path,
      kind: input.kind,
      sourceLang: input.sourceLang,
      targetLang,
      decision,
      sourceChars: charCount(sourceValue),
      sourceValue,
      targetValue,
      meta,
    };
  });
}

export function nextMetaAfterSuccess(input: {
  meta: TranslationMeta;
  sourceValue: unknown;
  targetLang: LocaleCode;
  translatedValue: unknown;
}): TranslationMeta {
  const sourceHash = contentHash(input.sourceValue);
  const generated = { ...(input.meta.generated || {}) };
  generated[input.targetLang] = contentHash(input.translatedValue);
  const needsReview = { ...(input.meta.needsReview || {}) };
  delete needsReview[input.targetLang];
  return { sourceHash, generated, needsReview };
}

export function nextMetaAfterBaseline(input: {
  meta: TranslationMeta;
  sourceValue: unknown;
  targetLang: LocaleCode;
  targetValue: unknown;
}): TranslationMeta {
  return nextMetaAfterSuccess({
    meta: input.meta,
    sourceValue: input.sourceValue,
    targetLang: input.targetLang,
    translatedValue: input.targetValue,
  });
}

export function nextMetaAfterReview(input: {
  meta: TranslationMeta;
  sourceValue: unknown;
  targetLang: LocaleCode;
}): TranslationMeta {
  const sourceHash = contentHash(input.sourceValue);
  const needsReview = { ...(input.meta.needsReview || {}), [input.targetLang]: true };
  return {
    sourceHash,
    generated: input.meta.generated,
    needsReview,
  };
}
