import assert from "node:assert/strict";
import test from "node:test";
import { blocksToTagged, taggedToBlocks, tagCountsEqual } from "@/lib/translate/portable-text";

const sampleBlocks = [
  {
    _type: "block",
    _key: "b1",
    style: "normal",
    markDefs: [{ _key: "l1", _type: "link", href: "https://example.com" }],
    children: [
      { _type: "span", _key: "s1", text: "Hello ", marks: [] },
      { _type: "span", _key: "s2", text: "bold", marks: ["strong"] },
      { _type: "span", _key: "s3", text: " and ", marks: [] },
      { _type: "span", _key: "s4", text: "link", marks: ["l1"] },
      { _type: "span", _key: "s5", text: " ", marks: [] },
      { _type: "span", _key: "s6", text: "elders", marks: ["highlight"] },
    ],
  },
  {
    _type: "storyImage",
    _key: "img1",
    alt: "Portrait",
  },
];

test("blocks round-trip preserves tags and storyImage", () => {
  const { tagged, passthrough, tagCounts } = blocksToTagged(sampleBlocks);
  assert.match(tagged, /<strong>bold<\/strong>/);
  assert.match(tagged, /<a href="https:\/\/example.com">link<\/a>/);
  assert.match(tagged, /<mark data-m="highlight">elders<\/mark>/);
  assert.match(tagged, /<storyImage id="img1" \/>/);
  assert.equal(passthrough.img1, sampleBlocks[1]);

  const restored = taggedToBlocks(tagged, passthrough, tagCounts);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.blocks.length, 2);
  assert.equal((restored.blocks[1] as { _key?: string })._key, "img1");
  const block = restored.blocks[0] as {
    children: { text?: string; marks?: string[] }[];
    markDefs: { _type?: string; href?: string }[];
  };
  assert.ok(block.children.some((child) => child.text === "bold" && child.marks?.includes("strong")));
  assert.ok(block.markDefs.some((def) => def._type === "link" && def.href === "https://example.com"));
  assert.ok(block.children.some((child) => child.text === "elders" && child.marks?.includes("highlight")));
});

test("tag mismatch is rejected and does not return blocks", () => {
  const { tagged, passthrough, tagCounts } = blocksToTagged(sampleBlocks);
  const broken = tagged.replace("</strong>", "");
  const restored = taggedToBlocks(broken, passthrough, tagCounts);
  assert.equal(restored.ok, false);
});

test("tagCountsEqual compares maps", () => {
  assert.equal(tagCountsEqual({ p: 2, strong: 2 }, { strong: 2, p: 2 }), true);
  assert.equal(tagCountsEqual({ p: 2 }, { p: 1 }), false);
});
