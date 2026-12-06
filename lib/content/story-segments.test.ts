import assert from "node:assert/strict";
import test from "node:test";
import { groupStorySegments, localizedPlain, segmentAnchorId, storyContentLocale } from "@/lib/content/story-segments";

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

test("a story page uses the language that actually has the story", () => {
  const spanishOverview = { overview: { es: [{ children: [{ text: "La historia completa." }] }] }, headline: { es: "Una cita." } };
  assert.equal(storyContentLocale(spanishOverview, "en"), "es");
  assert.equal(storyContentLocale(spanishOverview, "es"), "es");
  assert.equal(
    storyContentLocale(
      {
        overview: {
          en: [{ children: [{ text: "English." }] }],
          zh: [{ children: [{ text: "中文故事更长一些。" }] }],
        },
      },
      "es",
    ),
    "zh",
  );
  const spanishSegments = {
    headline: { en: "An English quotation." },
    segments: [{ quote: { es: "Mi niñez" }, body: { es: [{ children: [{ text: "Crecí en Lima." }] }] } }],
  };
  assert.equal(storyContentLocale(spanishSegments, "en"), "es");
});

test("translated titles can use the page language while the body stays in the original language", () => {
  const stages = groupStorySegments(
    [
      {
        _key: "one",
        quote: { es: "Mi niñez en Lima", en: "My childhood in Lima" },
        shortTitle: { es: "Niñez", en: "Childhood" },
        lifeStage: "youth",
        body: { es: [{ children: [{ text: "Crecí en Lima." }] }] },
      },
    ],
    "es",
    "en",
  );
  assert.equal(stages[0].title, "Youth and Adolescence (-18)");
  assert.equal(stages[0].segments[0].title, "My childhood in Lima");
  assert.equal(stages[0].segments[0].titleLang, "en");
  assert.equal(stages[0].segments[0].timelineTitle, "Childhood");
  assert.equal(stages[0].segments[0].bodyLang, "es");
  assert.equal(stages[0].segments[0].body[0]?.children?.[0]?.text, "Crecí en Lima.");
});

test("missing translations fall back to English and anchors stay on the English title", () => {
  assert.equal(localizedPlain({ en: "English title", es: "" }, "es"), "English title");
  assert.equal(localizedPlain({ en: "", zh: "中文" }, "en"), "");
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
