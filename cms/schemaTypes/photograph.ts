import { defineField, defineType } from "sanity";
import { firstFilled } from "./localePreview";

export const photograph = defineType({
  name: "photograph",
  title: "Photograph",
  type: "object",
  fields: [
    defineField({ name: "image", title: "Image", type: "image", options: { hotspot: true } }),
    defineField({
      name: "legacySrc",
      title: "Existing file path or URL",
      type: "string",
      description: "Used until the file is uploaded to the Sanity image library. Prefer the Image field.",
    }),
    defineField({ name: "alt", title: "Alt text", type: "localeString", validation: (rule) => rule.required() }),
    defineField({
      name: "credit",
      title: "Credit",
      description: "Optional. Shown in small type under the story-page hero photo only — not on cards. Example: Photo: Name, CC BY-SA 4.0, via Wikimedia Commons",
      type: "localeString",
    }),
    defineField({
      name: "creditUrl",
      title: "Credit URL",
      description: "Optional. Source page for the photograph (for example the Wikimedia Commons file page). Linked from the author name in the credit line.",
      type: "url",
      validation: (rule) => rule.uri({ scheme: ["http", "https"] }),
    }),
    defineField({
      name: "licenseUrl",
      title: "License URL",
      description: "Optional. License deed page (for example a Creative Commons license URL). Linked from the license name in the credit line.",
      type: "url",
      validation: (rule) => rule.uri({ scheme: ["http", "https"] }),
    }),
    defineField({ name: "caption", title: "Caption", type: "localeText" }),
    defineField({ name: "source", title: "Source", type: "string" }),
    defineField({ name: "usagePermission", title: "Usage permission", type: "text", rows: 3 }),
  ],
  preview: {
    select: { en: "alt.en", es: "alt.es", zh: "alt.zh", media: "image" },
    prepare({ en, es, zh, media }: { en?: string; es?: string; zh?: string; media?: any }) {
      return { title: firstFilled(en, es, zh) || "Untitled", media };
    },
  },
});
