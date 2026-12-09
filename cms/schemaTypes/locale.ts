import { HighlightIcon } from "@sanity/icons";
import { defineArrayMember, defineField, defineType } from "sanity";
import { CompactHighlightTitleInput } from "../components/CompactHighlightTitleInput";

const languages = [
  { name: "en", title: "English" },
  { name: "es", title: "Español" },
  { name: "zh", title: "中文" },
] as const;

/** Hidden metadata for auto-translation (source hash, last generated hashes, needsReview). */
export function translationMetaField() {
  return defineField({
    name: "i18n",
    title: "Translation metadata",
    type: "object",
    hidden: true,
    fields: [
      defineField({ name: "sourceHash", type: "string" }),
      defineField({
        name: "generated",
        type: "object",
        fields: [
          defineField({ name: "en", type: "string" }),
          defineField({ name: "es", type: "string" }),
          defineField({ name: "zh", type: "string" }),
        ],
      }),
      defineField({
        name: "needsReview",
        type: "object",
        fields: [
          defineField({ name: "en", type: "boolean" }),
          defineField({ name: "es", type: "boolean" }),
          defineField({ name: "zh", type: "boolean" }),
        ],
      }),
    ],
  });
}

function localeFields(type: "string" | "text") {
  return [
    ...languages.map((language) =>
      defineField({
        name: language.name,
        title: language.title,
        type,
        rows: type === "text" ? 6 : undefined,
      }),
    ),
    translationMetaField(),
  ];
}

export const localeString = defineType({
  name: "localeString",
  title: "Localized string",
  type: "object",
  fields: localeFields("string"),
});

export const localeText = defineType({
  name: "localeText",
  title: "Localized text",
  type: "object",
  fields: localeFields("text"),
});

export function portableTextBlock() {
  return defineArrayMember({
    type: "block",
    styles: [
      { title: "Normal", value: "normal" },
      { title: "Heading", value: "h2" },
      { title: "Subheading", value: "h3" },
      { title: "Quotation", value: "blockquote" },
    ],
    lists: [
      { title: "Bulleted", value: "bullet" },
      { title: "Numbered", value: "number" },
    ],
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
}

export const localeBlock = defineType({
  name: "localeBlock",
  title: "Localized rich text",
  type: "object",
  fields: [
    ...languages.map((language) =>
      defineField({
        name: language.name,
        title: language.title,
        type: "array",
        of: [portableTextBlock()],
      }),
    ),
    translationMetaField(),
  ],
});

/** Single-line title: only the custom Highlight mark (no bold/italic/links/lists). */
export function highlightTitleBlock() {
  return defineArrayMember({
    type: "block",
    styles: [{ title: "Normal", value: "normal" }],
    lists: [],
    marks: {
      decorators: [{ title: "Highlight", value: "highlight", icon: HighlightIcon }],
      annotations: [],
    },
  });
}

export const localeHighlightTitle = defineType({
  name: "localeHighlightTitle",
  title: "Localized title with highlight",
  type: "object",
  fields: [
    ...languages.map((language) =>
      defineField({
        name: language.name,
        title: language.title,
        type: "array",
        of: [highlightTitleBlock()],
        components: { input: CompactHighlightTitleInput },
        validation: (rule) =>
          rule.custom((blocks) => {
            if (!Array.isArray(blocks) || !blocks.length) return true;
            if (blocks.length > 1) return "Keep the title on one line (one paragraph).";
            const block = blocks[0];
            if (!block || typeof block !== "object") return true;
            const children = (block as { children?: unknown }).children;
            if (!Array.isArray(children)) return true;
            for (const child of children) {
              if (!child || typeof child !== "object") continue;
              const text = (child as { text?: unknown }).text;
              if (typeof text === "string" && /\n/.test(text)) {
                return "Do not use line breaks in the title.";
              }
            }
            return true;
          }),
      }),
    ),
    translationMetaField(),
  ],
});
