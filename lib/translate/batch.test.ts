import assert from "node:assert/strict";
import test from "node:test";
import { batchGroupKey, estimateRequestCount, packPlansIntoBatches } from "@/lib/translate/batch";
import type { FieldPlan } from "@/lib/translate/types";

function plan(path: string, chars: number, targetLang: "es" | "zh" = "es"): FieldPlan {
  return {
    path,
    kind: "block",
    sourceLang: "en",
    targetLang,
    decision: { action: "translate", reason: "empty_target" },
    sourceChars: chars,
    sourceValue: "x".repeat(chars),
    targetValue: "",
    meta: {},
  };
}

test("batchGroupKey keeps segment fields together", () => {
  assert.equal(batchGroupKey('segments[_key=="segment-1"].body'), 'segments[_key=="segment-1"]');
  assert.equal(batchGroupKey('segments[_key=="segment-1"].quote'), 'segments[_key=="segment-1"]');
  assert.equal(batchGroupKey("overview"), "overview");
});

test("packPlansIntoBatches splits around 8000 chars and prefers segment units", () => {
  const plans = [
    plan("overview", 1000),
    plan('segments[_key=="segment-1"].body', 3000),
    plan('segments[_key=="segment-1"].quote', 100),
    plan('segments[_key=="segment-2"].body', 3000),
    plan('segments[_key=="segment-2"].quote', 100),
    plan('segments[_key=="segment-3"].body', 3000),
  ];
  const batches = packPlansIntoBatches(plans, 8000);
  assert.ok(batches.length >= 2);
  for (const batch of batches) {
    // Allow a single oversized unit, but packed batches should stay near the cap.
    if (batch.plans.length > 1) assert.ok(batch.sourceChars <= 8000);
  }
  // segment-1 body+quote stay in the same batch
  const withSeg1 = batches.find((batch) => batch.plans.some((item) => item.path.includes("segment-1")));
  assert.ok(withSeg1);
  assert.ok(withSeg1!.plans.some((item) => item.path.endsWith(".body")));
  assert.ok(withSeg1!.plans.some((item) => item.path.endsWith(".quote")));
});

test("estimateRequestCount counts es and zh separately", () => {
  const plans = [
    plan("overview", 5000, "es"),
    plan("overview", 100, "zh"),
    plan('segments[_key=="a"].body', 5000, "es"),
  ];
  // es: overview(5000) + segment(5000) → 2 batches; zh → 1 batch
  assert.equal(estimateRequestCount(plans, 8000), 3);
});
