import type { FieldPlan, LocaleCode } from "@/lib/translate/types";

/** Soft cap on source characters per Gemini request (avoids output truncation). */
export const MAX_BATCH_SOURCE_CHARS = 8000;

export type TranslateBatch = {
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
  const byLang = new Map<LocaleCode, FieldPlan[]>();
  for (const plan of plans) {
    if (plan.decision.action !== "translate") continue;
    const list = byLang.get(plan.targetLang) || [];
    list.push(plan);
    byLang.set(plan.targetLang, list);
  }

  const batches: TranslateBatch[] = [];
  for (const [targetLang, langPlans] of byLang) {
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
      batches.push({ targetLang, index, plans: current, sourceChars: currentChars });
      index += 1;
      current = [];
      currentChars = 0;
    };

    for (const unit of ordered) {
      if (unit.chars > maxChars && current.length === 0) {
        // Oversized unit: emit alone (cannot split a single PT field further here).
        batches.push({ targetLang, index, plans: unit.plans, sourceChars: unit.chars });
        index += 1;
        continue;
      }
      if (current.length && currentChars + unit.chars > maxChars) {
        flush();
      }
      if (unit.chars > maxChars) {
        flush();
        batches.push({ targetLang, index, plans: unit.plans, sourceChars: unit.chars });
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
