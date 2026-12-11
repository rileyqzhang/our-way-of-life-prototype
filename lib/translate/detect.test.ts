import assert from "node:assert/strict";
import test from "node:test";
import { contentHash } from "@/lib/translate/hash";
import {
  decideBaseline,
  decideField,
  nextMetaAfterBaseline,
  nextMetaAfterSuccess,
  planForLocaleField,
  resolveFieldSourceLang,
} from "@/lib/translate/detect";
import { buildReport } from "@/lib/translate/run";

test("empty target is translated", () => {
  const decision = decideField({
    sourceValue: "Hello",
    targetValue: "",
    meta: {},
    targetLang: "es",
  });
  assert.deepEqual(decision, { action: "translate", reason: "empty_target" });
});

test("unchanged source hash skips (dead-loop short circuit)", () => {
  const source = "Hello elders";
  const hash = contentHash(source);
  const decision = decideField({
    sourceValue: source,
    targetValue: "Hola mayores",
    meta: { sourceHash: hash, generated: { es: contentHash("Hola mayores") } },
    targetLang: "es",
  });
  assert.deepEqual(decision, { action: "skip", reason: "unchanged" });
});

test("source changed and target still equals last generated → retranslate", () => {
  const oldSource = "Hello";
  const newSource = "Hello there";
  const generated = "Hola";
  const decision = decideField({
    sourceValue: newSource,
    targetValue: generated,
    meta: { sourceHash: contentHash(oldSource), generated: { es: contentHash(generated) } },
    targetLang: "es",
  });
  assert.deepEqual(decision, { action: "translate", reason: "source_changed_auto" });
});

test("source changed but target was edited by hand → needs review", () => {
  const decision = decideField({
    sourceValue: "Hello there",
    targetValue: "Hola editado a mano",
    meta: {
      sourceHash: contentHash("Hello"),
      generated: { es: contentHash("Hola") },
    },
    targetLang: "es",
  });
  assert.deepEqual(decision, { action: "mark_review", reason: "source_changed_manual" });
});

test("legacy filled target without baseline is kept", () => {
  const decision = decideField({
    sourceValue: "Hello",
    targetValue: "Hola legacy",
    meta: {},
    targetLang: "es",
  });
  assert.deepEqual(decision, { action: "skip", reason: "manual_hold" });
});

test("target equal to source (copied Chinese into en) is translated, not manual_hold", () => {
  const chinese = "人就是这样，你不去动它就一点都动不了了";
  assert.deepEqual(
    decideField({ sourceValue: chinese, targetValue: chinese, meta: {}, targetLang: "en" }),
    { action: "translate", reason: "target_equals_source" },
  );
  assert.deepEqual(
    decideField({
      sourceValue: [{ _type: "block", children: [{ _type: "span", text: chinese }] }],
      targetValue: [{ _type: "block", children: [{ _type: "span", text: chinese }] }],
      meta: {},
      targetLang: "es",
    }),
    { action: "translate", reason: "target_equals_source" },
  );
});

test("years, year ranges, and whitelisted proper nouns skip as identical_ok", () => {
  assert.deepEqual(
    decideField({ sourceValue: "1790", targetValue: "1790", meta: {}, targetLang: "es" }),
    { action: "skip", reason: "identical_ok" },
  );
  assert.deepEqual(
    decideField({ sourceValue: "1954–1968", targetValue: "1954–1968", meta: {}, targetLang: "es" }),
    { action: "skip", reason: "identical_ok" },
  );
  assert.deepEqual(
    decideField({
      sourceValue: "Black Lives Matter",
      targetValue: "Black Lives Matter",
      meta: {},
      targetLang: "es",
    }),
    { action: "skip", reason: "identical_ok" },
  );
  assert.deepEqual(
    decideBaseline({ sourceValue: "1910", targetValue: "1910", meta: {}, targetLang: "zh" }),
    { action: "baseline", reason: "seal_existing" },
  );
});

test("baselined identical string stays skip (unchanged), not endless retranslate", () => {
  const credit = "Photo: Mliu92, CC BY-SA 3.0";
  const meta = nextMetaAfterSuccess({
    meta: {},
    sourceValue: credit,
    targetLang: "en",
    translatedValue: credit,
  });
  assert.deepEqual(
    decideField({ sourceValue: credit, targetValue: credit, meta, targetLang: "en" }),
    { action: "skip", reason: "unchanged" },
  );
});

test("baseline mode does not seal target_equals_source copies", () => {
  const chinese = "初到美国";
  assert.deepEqual(
    decideBaseline({ sourceValue: chinese, targetValue: chinese, meta: {}, targetLang: "en" }),
    { action: "skip", reason: "target_equals_source" },
  );
});

test("empty source skips", () => {
  const decision = decideField({
    sourceValue: "",
    targetValue: "",
    meta: {},
    targetLang: "zh",
  });
  assert.deepEqual(decision, { action: "skip", reason: "empty_source" });
});

test("after a successful write, the next decide is unchanged", () => {
  const source = "Amplifying the work";
  const translated = "Amplificando el trabajo";
  const meta = nextMetaAfterSuccess({
    meta: {},
    sourceValue: source,
    targetLang: "es",
    translatedValue: translated,
  });
  const again = decideField({
    sourceValue: source,
    targetValue: translated,
    meta,
    targetLang: "es",
  });
  assert.deepEqual(again, { action: "skip", reason: "unchanged" });
});

test("planForLocaleField covers both target languages", () => {
  const plans = planForLocaleField({
    path: "title",
    kind: "string",
    sourceLang: "en",
    locale: { _type: "localeString", en: "Home", es: "", zh: "" },
  });
  assert.equal(plans.length, 2);
  assert.ok(plans.every((plan) => plan.decision.action === "translate"));
  assert.ok(plans.every((plan) => !plan.fallbackSource));
});

test("resolveFieldSourceLang prefers originalLanguage, then en → es → zh", () => {
  assert.deepEqual(
    resolveFieldSourceLang({
      preferredSourceLang: "en",
      locale: { en: "", es: "Hola", zh: "你好" },
    }),
    { sourceLang: "es", fallbackSource: true },
  );
  assert.deepEqual(
    resolveFieldSourceLang({
      preferredSourceLang: "zh",
      locale: { en: "", es: "", zh: "你好" },
    }),
    { sourceLang: "zh", fallbackSource: false },
  );
  assert.deepEqual(
    resolveFieldSourceLang({
      preferredSourceLang: "en",
      locale: { en: "", es: "", zh: "" },
    }),
    { sourceLang: null, fallbackSource: false },
  );
});

test("planForLocaleField falls back to filled locale and marks fallbackSource", () => {
  const plans = planForLocaleField({
    path: "segments[_key==\"s1\"].body",
    kind: "text",
    sourceLang: "en",
    locale: { en: "", es: "Texto en español", zh: "" },
  });
  assert.equal(plans.length, 2);
  assert.ok(plans.every((plan) => plan.sourceLang === "es"));
  assert.ok(plans.every((plan) => plan.fallbackSource === true));
  const toEn = plans.find((plan) => plan.targetLang === "en");
  const toZh = plans.find((plan) => plan.targetLang === "zh");
  assert.equal(toEn?.decision.action, "translate");
  assert.equal(toZh?.decision.action, "translate");
});

test("baseline seals existing target and skips empties", () => {
  assert.deepEqual(
    decideBaseline({ sourceValue: "Hello", targetValue: "Hola", meta: {}, targetLang: "es" }),
    { action: "baseline", reason: "seal_existing" },
  );
  assert.deepEqual(
    decideBaseline({ sourceValue: "Hello", targetValue: "", meta: {}, targetLang: "es" }),
    { action: "skip", reason: "empty_target" },
  );
  assert.deepEqual(
    decideBaseline({ sourceValue: "", targetValue: "Hola", meta: {}, targetLang: "es" }),
    { action: "skip", reason: "empty_source" },
  );
  const sealed = nextMetaAfterBaseline({
    meta: {},
    sourceValue: "Hello",
    targetLang: "es",
    targetValue: "Hola",
  });
  assert.deepEqual(
    decideBaseline({ sourceValue: "Hello", targetValue: "Hola", meta: sealed, targetLang: "es" }),
    { action: "skip", reason: "already_baselined" },
  );
  // After baseline, normal decide skips (unchanged) so English edits later can retranslate.
  assert.deepEqual(
    decideField({ sourceValue: "Hello", targetValue: "Hola", meta: sealed, targetLang: "es" }),
    { action: "skip", reason: "unchanged" },
  );
});

test("buildReport dead-loop: second pass has nothing to translate", () => {
  const source = "Share Your Story";
  const es = "Comparte tu historia";
  const zh = "分享你的故事";
  const meta = {
    sourceHash: contentHash(source),
    generated: { es: contentHash(es), zh: contentHash(zh) },
  };
  const doc = {
    _id: "homePage",
    _type: "homePage",
    shareLabel: { _type: "localeString", en: source, es, zh, i18n: meta },
  };
  const report = buildReport(doc, true);
  assert.equal(report.toTranslate.length, 0);
  assert.ok(report.skipped.length >= 2);
});
