import assert from "node:assert/strict";
import test from "node:test";
import {
  browseText,
  groupStorySegments,
  localizedBlocks,
  localizedPlain,
  resolveLocalizedBlocks,
  segmentAnchorId,
} from "@/lib/content/story-segments";
import { localePreference, pick } from "@/lib/content/text";

test("segments stay in life-stage order and a section without a stage is left out", () => {
  const stages = groupStorySegments(
    [
      { _key: "late", quote: { en: "A later adulthood memory" }, lifeStage: "olderAdulthood", body: { en: [{ children: [{ text: "Later." }] }] } },
      { _key: "open", quote: { en: "A story without a stage" }, body: { en: [{ children: [{ text: "Open." }] }] } },
      { _key: "young", quote: { en: "Growing up in Harlem" }, shortTitle: { en: "Harlem" }, lifeStage: "youth", body: { en: [{ children: [{ text: "Youth." }] }] } },
      { _key: "adult", quote: { en: "Moving to New Jersey" }, lifeStage: "adulthood" },
      { _key: "blank", quote: { en: "   " }, lifeStage: "youth" },
    ],
    "en",
  );

  assert.deepEqual(
    stages.map((stage) => [stage.title, stage.empty, stage.segments.map((segment) => segment.timelineTitle)]),
    [
      ["Youth and Adolescence (-18)", false, ["Harlem"]],
      ["Adulthood (20-59)", false, ["Moving to New Jersey"]],
      ["Older Adulthood (60+)", false, ["A later adulthood memory"]],
    ],
  );
  assert.equal(stages.some((stage) => stage.segments.some((segment) => segment.timelineTitle === "A story without a stage")), false);
  assert.equal(stages[0].segments[0].id, segmentAnchorId("Growing up in Harlem", "young"));
});

test("a story with one section still keeps the empty stages", () => {
  const stages = groupStorySegments([{ _key: "only", quote: { en: "One memory" }, lifeStage: "adulthood" }], "en");
  assert.deepEqual(
    stages.map((stage) => [stage.id, stage.empty]),
    [
      ["youth", true],
      ["adulthood", false],
      ["olderAdulthood", true],
    ],
  );
});

test("zh page shows zh when zh content exists", () => {
  const overview = {
    en: [{ children: [{ text: "English overview that is much longer than Chinese." }] }],
    es: [{ children: [{ text: "Resumen en español todavía más largo que el inglés completo." }] }],
    zh: [{ children: [{ text: "中文概述。" }] }],
  };
  const resolved = resolveLocalizedBlocks(overview, "zh", "en");
  assert.equal(resolved.lang, "zh");
  assert.equal(portableFirst(resolved.blocks), "中文概述。");

  const stages = groupStorySegments(
    [
      {
        _key: "one",
        quote: { en: "English quote", es: "Cita en español", zh: "中文标题" },
        shortTitle: { en: "Short", es: "Corto", zh: "短标题" },
        lifeStage: "youth",
        body: {
          en: [{ children: [{ text: "English body." }] }],
          es: [{ children: [{ text: "Cuerpo en español." }] }],
          zh: [{ children: [{ text: "中文正文。" }] }],
        },
      },
    ],
    "zh",
    "en",
  );
  assert.equal(stages[0].title, "青少年（-18）");
  assert.equal(stages[0].segments[0].title, "中文标题");
  assert.equal(stages[0].segments[0].titleLang, "zh");
  assert.equal(stages[0].segments[0].timelineTitle, "短标题");
  assert.equal(stages[0].segments[0].timelineLang, "zh");
  assert.equal(stages[0].segments[0].bodyLang, "zh");
  assert.equal(stages[0].segments[0].body[0]?.children?.[0]?.text, "中文正文。");
});

test("zh empty falls back to originalLanguage then en then any", () => {
  assert.deepEqual(localePreference("zh", "es"), ["zh", "es", "en"]);
  assert.equal(pick({ en: "English", es: "Español", zh: "" }, "zh", "es"), "Español");
  assert.equal(localizedPlain({ en: "English", es: "", zh: "" }, "zh", "es"), "English");
  assert.equal(browseText({ en: "", es: "Solo español", zh: "" }, "zh", "en").lang, "es");

  const stages = groupStorySegments(
    [
      {
        _key: "one",
        quote: { en: "English quote", es: "Cita española", zh: "" },
        lifeStage: "youth",
        body: {
          en: [{ children: [{ text: "English body." }] }],
          es: [{ children: [{ text: "Cuerpo español." }] }],
          zh: [],
        },
      },
    ],
    "zh",
    "es",
  );
  assert.equal(stages[0].segments[0].title, "Cita española");
  assert.equal(stages[0].segments[0].titleLang, "es");
  assert.equal(stages[0].segments[0].bodyLang, "es");
  assert.equal(stages[0].segments[0].body[0]?.children?.[0]?.text, "Cuerpo español.");

  const enFallback = resolveLocalizedBlocks(
    {
      en: [{ children: [{ text: "English only." }] }],
      es: [],
      zh: [],
    },
    "zh",
    "es",
  );
  assert.equal(enFallback.lang, "en");
  assert.equal(localizedBlocks({ en: [{ children: [{ text: "English only." }] }] }, "zh", "es")[0]?.children?.[0]?.text, "English only.");
});

test("missing translations fall back in order and anchors stay on the English title", () => {
  assert.equal(localizedPlain({ en: "English title", es: "" }, "es"), "English title");
  assert.equal(localizedPlain({ en: "", zh: "中文" }, "en"), "中文");
  const stages = groupStorySegments(
    [
      {
        _key: "zh",
        quote: { en: "Stand up for your rights and for your community today", zh: "" },
        lifeStage: "youth",
      },
    ],
    "zh",
  );
  assert.equal(stages[0].segments[0].title, "Stand up for your rights and for your community today");
  assert.equal(stages[0].segments[0].timelineTitle, "Stand up for your rights and for your…");
  assert.equal(stages[0].segments[0].id, "segment-stand-up-for-your-rights-and-for-your-community-today");
});

test("duplicate English titles get distinct anchors", () => {
  const stages = groupStorySegments(
    [
      { _key: "a", quote: { en: "Same title" }, lifeStage: "youth" },
      { _key: "b", quote: { en: "Same title" }, lifeStage: "youth" },
    ],
    "en",
  );
  assert.deepEqual(
    stages[0].segments.map((segment) => segment.id),
    ["segment-same-title", "segment-same-title-b"],
  );
});

function portableFirst(blocks: { children?: { text?: string }[] }[]) {
  return (blocks[0]?.children || []).map((child) => child.text || "").join("");
}
