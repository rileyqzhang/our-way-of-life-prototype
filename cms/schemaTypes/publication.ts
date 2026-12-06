import { defineArrayMember, defineField, defineType } from "sanity";

function citationPlain(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  const parts: string[] = [];
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const children = (block as { children?: unknown }).children;
    if (!Array.isArray(children)) continue;
    for (const child of children) {
      if (!child || typeof child !== "object") continue;
      const text = (child as { text?: unknown }).text;
      if (typeof text === "string") parts.push(text);
    }
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}

const citationBlock = defineArrayMember({
  type: "block",
  styles: [{ title: "Normal", value: "normal" }],
  lists: [],
  marks: {
    decorators: [
      { title: "Strong", value: "strong" },
      { title: "Emphasis", value: "em" },
    ],
    annotations: [
      {
        name: "link",
        title: "Link",
        type: "object",
        fields: [
          defineField({
            name: "href",
            title: "URL",
            type: "url",
            validation: (rule) => rule.uri({ scheme: ["http", "https", "mailto"], allowRelative: true }),
          }),
        ],
      },
    ],
  },
});

export const publication = defineType({
  name: "publication",
  title: "Publication",
  type: "document",
  description: "One citation on For Research → Research & Publications (/research/publications).",
  fields: [
    defineField({
      name: "citation",
      title: "Citation",
      description: "Paste the full citation in APA format. Italics will be kept.",
      type: "array",
      of: [citationBlock],
      validation: (rule) => rule.required().min(1),
    }),
    defineField({
      name: "category",
      title: "Category",
      description: "Publication appears in the main list. Dissertation appears under Supporting Document: Dissertation.",
      type: "string",
      initialValue: "publication",
      options: {
        list: [
          { title: "Publication", value: "publication" },
          { title: "Dissertation", value: "dissertation" },
        ],
        layout: "radio",
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "pdf",
      title: "PDF",
      description: "Optional. Upload a PDF of this item.",
      type: "file",
      options: { accept: "application/pdf" },
    }),
    defineField({
      name: "url",
      title: "URL",
      description: "Optional. A web address for this item when there is no PDF.",
      type: "url",
      validation: (rule) => rule.uri({ scheme: ["http", "https"] }),
    }),
    defineField({
      name: "displayOrder",
      title: "Sort order",
      description: "Lower numbers appear first. Drag the list in Studio or set a number; do not sort by year.",
      type: "number",
      validation: (rule) => rule.min(0),
    }),
    defineField({
      name: "editorNote",
      title: "Editor note",
      description: "Shown in Studio only, not on the website.",
      type: "text",
      rows: 3,
      hidden: true,
    }),
    // Legacy APA parts — kept in data, hidden in Studio. See MIGRATION.md 最后清理.
    defineField({ name: "authors", title: "Authors (legacy)", type: "array", of: [{ type: "string" }], hidden: true }),
    defineField({ name: "year", title: "Year (legacy)", type: "string", hidden: true }),
    defineField({ name: "title", title: "Title (legacy)", type: "string", hidden: true }),
    defineField({ name: "source", title: "Journal or book title (legacy)", type: "string", hidden: true }),
    defineField({ name: "publisher", title: "Publisher (legacy)", type: "string", hidden: true }),
    defineField({ name: "volume", title: "Volume (legacy)", type: "string", hidden: true }),
    defineField({ name: "issue", title: "Issue (legacy)", type: "string", hidden: true }),
    defineField({ name: "pages", title: "Pages (legacy)", type: "string", hidden: true }),
    defineField({ name: "link", title: "DOI or link (legacy)", type: "string", hidden: true }),
    defineField({ name: "section", title: "Section (legacy)", type: "string", hidden: true }),
  ],
  orderings: [{ title: "Sort order", name: "displayOrder", by: [{ field: "displayOrder", direction: "asc" }] }],
  preview: {
    select: { citation: "citation", note: "editorNote", category: "category" },
    prepare({ citation, note, category }: { citation?: unknown; note?: string; category?: string }) {
      const plain = citationPlain(citation);
      const title = plain ? plain.slice(0, 60) + (plain.length > 60 ? "…" : "") : "Untitled citation";
      const subtitle = note || (category === "dissertation" ? "Dissertation" : "Publication");
      return { title, subtitle };
    },
  },
});
