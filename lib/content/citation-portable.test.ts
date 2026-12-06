import assert from "node:assert/strict";
import test from "node:test";
import { citationSourceToPortableText, linkifyPlainSegments, portableTextPlain } from "@/lib/content/citation-portable";
import type { CitationSource } from "@/lib/content/citation";

const sample: CitationSource = {
  authors: ["Reyes, L."],
  year: "2023",
  title: "Experiences of civic participation among older African American and Latinx immigrant adults in the context of an ageist and racist society",
  source: "Research on Aging",
  volume: "45",
  issue: "1",
  pages: "92–103",
  link: "10.1177/01640275221094288",
};

test("legacy fields convert to portable text with italics and a DOI link", () => {
  const blocks = citationSourceToPortableText(sample);
  const plain = portableTextPlain(blocks);
  assert.match(plain, /Research on Aging/);
  assert.match(plain, /45\(1\)/);
  assert.match(plain, /https:\/\/doi\.org\/10\.1177\/01640275221094288/);
  const block = blocks[0];
  const em = block.children.filter((child) => child.marks.includes("em")).map((child) => child.text);
  assert.deepEqual(em, ["Research on Aging", "45"]);
  assert.equal(block.markDefs[0]?.href, "https://doi.org/10.1177/01640275221094288");
});

test("bare DOIs and URLs become link segments", () => {
  const segments = linkifyPlainSegments(
    "See 10.1080/01634372.2025.2478248 and https://example.com/paper for more.",
  );
  assert.deepEqual(
    segments.filter((segment) => segment.href).map((segment) => segment.href),
    ["https://doi.org/10.1080/01634372.2025.2478248", "https://example.com/paper"],
  );
});
