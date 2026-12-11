import assert from "node:assert/strict";
import test from "node:test";
import { contentHash } from "@/lib/translate/hash";
import { valueAtSanityPath } from "@/lib/translate/run";

test("valueAtSanityPath reads nested locale and keyed array fields", () => {
  const doc = {
    overview: {
      zh: [{ _key: "b1", children: [{ text: "中文" }] }],
      i18n: { sourceHash: "abc" },
    },
    segments: [
      {
        _key: "segment-5",
        body: {
          es: [{ _key: "p1", children: [{ text: "Hola" }] }],
        },
      },
    ],
  };

  assert.equal(contentHash(valueAtSanityPath(doc, "overview.zh")), contentHash(doc.overview.zh));
  assert.deepEqual(valueAtSanityPath(doc, "overview.i18n"), { sourceHash: "abc" });
  assert.equal(
    contentHash(valueAtSanityPath(doc, 'segments[_key=="segment-5"].body.es')),
    contentHash(doc.segments[0].body.es),
  );
  assert.equal(valueAtSanityPath(doc, 'segments[_key=="missing"].body.es'), undefined);
});

test("write verify hashes match when path content equals expected", () => {
  const expected = [{ _type: "block", children: [{ _type: "span", text: "Hello" }] }];
  const doc = { overview: { zh: expected } };
  assert.equal(contentHash(valueAtSanityPath(doc, "overview.zh")), contentHash(expected));
});
