import type { FieldPlan, LocaleCode } from "@/lib/translate/types";

/** Soft cap on source characters per Gemini request (keeps TPM down; avoids output truncation). */
export const MAX_BATCH_SOURCE_CHARS = 4000;

export type TranslateBatch = {
  sourceLang: LocaleCode;
  targetLang: LocaleCode;
  index: number;
  plans: FieldPlan[];
  sourceChars: number;
};

/** Group id for packing: keep a story segment's fields together when possible. */
export function batchGroupKey(path: string): string {
  const match = /^(segments\[_key=="[^"]+"\])/.exec(path);
  if (match) return match[1];
  // Top-level / other nested fields each form their own packing unit.
  return path;
}

export function countOpeningTags(tagged: string, tagName: string): number {
  const re = new RegExp(`<${tagName}\\b`, "gi");
  return (tagged.match(re) || []).length;
}

/**
 * Pack translate plans for one target language into batches ≤ maxChars.
 * Prefers packing whole segment groups; a single oversized field still gets its own batch.
 */
export function packPlansIntoBatches(
  plans: FieldPlan[],
  maxChars = MAX_BATCH_SOURCE_CHARS,
): TranslateBatch[] {
  // Group by sourceLang + targetLang so per-field fallback sources stay in the right batch.
  const byPair = new Map<string, { sourceLang: LocaleCode; targetLang: LocaleCode; plans: FieldPlan[] }>();
  for (const plan of plans) {
    if (plan.decision.action !== "translate") continue;
    const key = `${plan.sourceLang}->${plan.targetLang}`;
    const bucket = byPair.get(key) || { sourceLang: plan.sourceLang, targetLang: plan.targetLang, plans: [] };
    bucket.plans.push(plan);
    byPair.set(key, bucket);
  }

  const batches: TranslateBatch[] = [];
  for (const { sourceLang, targetLang, plans: langPlans } of byPair.values()) {
    type Unit = { key: string; plans: FieldPlan[]; chars: number };
    const units = new Map<string, Unit>();
    for (const plan of langPlans) {
      const key = batchGroupKey(plan.path);
      const unit = units.get(key) || { key, plans: [], chars: 0 };
      unit.plans.push(plan);
      unit.chars += plan.sourceChars;
      units.set(key, unit);
    }

    // Stable order: segments in document order approximated by first-seen path, then other paths.
    const ordered = [...units.values()].sort((a, b) => a.key.localeCompare(b.key));

    let current: FieldPlan[] = [];
    let currentChars = 0;
    let index = 0;

    const flush = () => {
      if (!current.length) return;
      batches.push({ sourceLang, targetLang, index, plans: current, sourceChars: currentChars });
      index += 1;
      current = [];
      currentChars = 0;
    };

    for (const unit of ordered) {
      if (unit.chars > maxChars && current.length === 0) {
        // Oversized unit: emit alone (cannot split a single PT field further here).
        batches.push({ sourceLang, targetLang, index, plans: unit.plans, sourceChars: unit.chars });
        index += 1;
        continue;
      }
      if (current.length && currentChars + unit.chars > maxChars) {
        flush();
      }
      if (unit.chars > maxChars) {
        flush();
        batches.push({ sourceLang, targetLang, index, plans: unit.plans, sourceChars: unit.chars });
        index += 1;
        continue;
      }
      current.push(...unit.plans);
      currentChars += unit.chars;
    }
    flush();
  }

  return batches;
}

export function estimateRequestCount(plans: FieldPlan[], maxChars = MAX_BATCH_SOURCE_CHARS): number {
  return packPlansIntoBatches(plans, maxChars).length;
}
