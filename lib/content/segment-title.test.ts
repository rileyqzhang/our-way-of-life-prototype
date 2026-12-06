import assert from "node:assert/strict";
import test from "node:test";
import {
  formatSegmentTitle,
  segmentTimelineTitle,
  splitEmphasisMarkers,
  stripWrappingQuotes,
  titleHasQuotationMarks,
  truncateAtWordBoundary,
  wrapHeroHeadline,
} from "@/lib/content/segment-title";

test("a short title is formatted for the timeline", () => {
  assert.equal(segmentTimelineTitle("stand up for your rights.", "A much longer quotation that should not appear"), "Stand up for your rights");
  assert.equal(formatSegmentTitle("… it gives me hope that maybe I will see resolution to this."), "… It gives me hope that maybe I will see resolution to this");
});

test("wrapping quotation marks are stripped from titles and timeline labels", () => {
  assert.equal(stripWrappingQuotes("“One man alone can't make the change.”"), "One man alone can't make the change.");
  assert.equal(formatSegmentTitle('"Diversity, love, community, compassion"'), "Diversity, love, community, compassion");
  assert.equal(
    segmentTimelineTitle("", "“One man alone can't make the change. There's always people beside you”"),
    "One man alone can't make the change. There's…",
  );
  assert.equal(stripWrappingQuotes('Me Gusta Participar en “Sit and fit”'), 'Me Gusta Participar en “Sit and fit”');
  assert.equal(stripWrappingQuotes('Just as simple as that, "I appreciate you."'), 'Just as simple as that, "I appreciate you."');
});

test("a missing short title is cut to eight words on a word boundary", () => {
  assert.equal(
    segmentTimelineTitle("", "Stand up for your rights and for your community today"),
    "Stand up for your rights and for your…",
  );
  assert.equal(truncateAtWordBoundary("Only five words are here"), "Only five words are here");
});

test("a decorative quotation mark is only for a title that already quotes", () => {
  assert.equal(titleHasQuotationMarks("Familia"), false);
  assert.equal(titleHasQuotationMarks("Su participación con la Cruz Roja"), false);
  assert.equal(titleHasQuotationMarks("You couldn’t be there and not soak it up"), false);
  assert.equal(titleHasQuotationMarks("“Esto que hacemos, no es individual”"), true);
  assert.equal(titleHasQuotationMarks('She said "we stayed together."'), true);
});

test("Chinese text is also cut on word boundaries", () => {
  const title = segmentTimelineTitle(undefined, "我在哈莱姆长大后来参加了更多社区服务工作并且一直坚持下去");
  assert.match(title, /…$/);
  assert.ok(!title.includes("并且"));
});

test("hero headlines wrap once in curly quotes after stripping residual outer quotes", () => {
  assert.equal(wrapHeroHeadline(""), "");
  assert.equal(wrapHeroHeadline("I am my brother's keeper."), "“I am my brother's keeper.”");
  assert.equal(wrapHeroHeadline("“I am my brother's keeper.”"), "“I am my brother's keeper.”");
  assert.equal(wrapHeroHeadline('"I am my brother\'s keeper."'), "“I am my brother's keeper.”");
});

test("emphasis markers split mid-quote italics", () => {
  assert.deepEqual(splitEmphasisMarkers("*Kuumba*, one of the Kwanzaa principles"), [
    { text: "Kuumba", emphasis: true },
    { text: ", one of the Kwanzaa principles", emphasis: false },
  ]);
});
