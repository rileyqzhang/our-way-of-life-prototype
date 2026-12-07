import assert from "node:assert/strict";
import test from "node:test";
import { isOldArchiveHref, resolveTimelineHref, storyPath, type StoryRef } from "@/lib/timeline/card-content";
import fixtureEvents from "@/lib/timeline/fixtures/timeline-events.json";
import type { TimelineEvent } from "@/lib/timeline/types";

const timelineEvents = fixtureEvents as TimelineEvent[];
const OLD_HOST = /ourwayoflifearchive\.com|wjxqmv\.top/i;

function collectHrefLikeValues(value: unknown, out: string[]) {
  if (typeof value === "string") {
    if (/^https?:\/\//i.test(value) || value.includes("](")) out.push(value);
    return;
  }
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collectHrefLikeValues(item, out);
    return;
  }
  for (const [key, nested] of Object.entries(value)) {
    if (key === "href" && typeof nested === "string") {
      out.push(nested);
      continue;
    }
    if ((key === "text" || key === "title" || key === "description") && nested && typeof nested === "object") {
      for (const localeText of Object.values(nested)) {
        if (typeof localeText === "string" && /\]\(https?:\/\//i.test(localeText)) out.push(localeText);
      }
      continue;
    }
    collectHrefLikeValues(nested, out);
  }
}

test("timeline content has no links to the retired archive hosts", () => {
  const values: string[] = [];
  collectHrefLikeValues(timelineEvents, values);
  const offenders = values.filter((value) => OLD_HOST.test(value));
  assert.deepEqual(offenders, []);
});

test("participant story links resolve from Sanity story refs, not old-site URLs", () => {
  const stories: StoryRef[] = [
    { slug: "senj", participantCode: "SENJ" },
    { slug: "bmnj", participantCode: "BMNJ" },
  ];
  assert.equal(storyPath(stories, "SENJ6", "en"), "/en/stories/senj");
  assert.equal(resolveTimelineHref("https://www.ourwayoflifearchive.com/s/stories/senj6", stories, "zh"), "/zh/stories/senj");
  assert.equal(resolveTimelineHref("https://wjxqmv.top/s/stories/dhnj", stories, "en"), null);
  assert.equal(resolveTimelineHref("https://www.loc.gov/item/example", stories, "en"), "https://www.loc.gov/item/example");
  assert.equal(isOldArchiveHref("https://www.ourwayoflifearchive.com/s/stories/bmnj"), true);
});
