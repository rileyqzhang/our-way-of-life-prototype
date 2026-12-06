import assert from "node:assert/strict";
import test from "node:test";
import { parseYoutubeUrl } from "@/lib/timeline/youtube";

test("parses watch, short link, shorts, and embed urls into a clean embed", () => {
  const cases = [
    ["https://www.youtube.com/watch?v=sjkrrmBnpGE&list=RDsjkrrmBnpGE&start_radio=1", "sjkrrmBnpGE", false],
    ["https://youtu.be/ebRxYPwVCUw?t=12", "ebRxYPwVCUw", false],
    ["https://www.youtube.com/shorts/CgOJfdxdy0E", "CgOJfdxdy0E", true],
    ["https://www.youtube.com/embed/597150Er59M?si=k7GW0pja0d1IMeW", "597150Er59M", false],
    ["https://youtube.com/embed/ONgOH_tq7-Q", "ONgOH_tq7-Q", false],
  ] as const;

  for (const [input, id, isShort] of cases) {
    const parsed = parseYoutubeUrl(input);
    assert.ok(parsed, input);
    assert.equal(parsed.videoId, id);
    assert.equal(parsed.isShort, isShort);
    assert.equal(parsed.embedUrl, `https://www.youtube.com/embed/${id}`);
  }
});

test("rejects non-YouTube links", () => {
  assert.equal(parseYoutubeUrl("https://vimeo.com/123"), null);
  assert.equal(parseYoutubeUrl("not a url"), null);
  assert.equal(parseYoutubeUrl("https://www.youtube.com/playlist?list=PLtest"), null);
});
