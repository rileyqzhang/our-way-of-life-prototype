import { defineField, defineType } from "sanity";
import { firstFilled } from "./localePreview";

export const researchMethodologyPage = defineType({
  name: "researchMethodologyPage",
  title: "Research Methodology",
  type: "document",
  description: "Second For Research tab on /research/methodology.",
  groups: [
    { name: "participants", title: "Participants", default: true },
    { name: "overview", title: "Study overview" },
    { name: "tab", title: "Tab label" },
  ],
  fields: [
    defineField({
      name: "tabLabel",
      title: "Tab label",
      description: "The research tab for this page.",
      type: "localeString",
      group: "tab",
    }),
    defineField({
      name: "participants",
      title: "Participants",
      description: "Top block on the methodology page: heading, body, and photo.",
      type: "object",
      group: "participants",
      fields: [
        defineField({
          name: "heading",
          title: "Heading",
          type: "localeString",
        }),
        defineField({
          name: "body",
          title: "Body",
          description: "Rich text. Use separate paragraphs for each block of text.",
          type: "localeBlock",
        }),
        defineField({
          name: "image",
          title: "Image",
          type: "image",
          options: { hotspot: true },
          fields: [defineField({ name: "alt", title: "Alt text", type: "localeString" })],
        }),
      ],
    }),
    defineField({
      name: "eyebrow",
      title: "Small label",
      description: "Shown above the title, for example Study Overview.",
      type: "localeString",
      group: "overview",
    }),
    defineField({
      name: "title",
      title: "Title",
      description: "Example: Research Methodology.",
      type: "localeString",
      group: "overview",
    }),
    defineField({
      name: "sections",
      title: "Sections",
      description: "Drag to reorder. Each section has a heading and rich-text body in three languages.",
      type: "array",
      group: "overview",
      of: [
        {
          name: "methodologySection",
          title: "Section",
          type: "object",
          fields: [
            defineField({ name: "heading", title: "Heading", type: "localeString" }),
            defineField({ name: "body", title: "Body", type: "localeBlock" }),
          ],
          preview: {
            select: { en: "heading.en", es: "heading.es", zh: "heading.zh" },
            prepare({ en, es, zh }: { en?: string; es?: string; zh?: string }) {
              return { title: firstFilled(en, es, zh) || "Section" };
            },
          },
        },
      ],
    }),
    // Legacy flat participants fields — hidden after nested migrate. See MIGRATION.md 最后清理.
    defineField({ name: "participantsHeading", title: "Participants heading (legacy)", type: "localeString", hidden: true, group: "participants" }),
    defineField({ name: "participantsBody", title: "Participants body (legacy)", type: "localeBlock", hidden: true, group: "participants" }),
    defineField({
      name: "participantsPhoto",
      title: "Participants photo (legacy)",
      type: "image",
      hidden: true,
      group: "participants",
      options: { hotspot: true },
      fields: [defineField({ name: "alt", title: "Alt text", type: "localeString" })],
    }),
  ],
  preview: { prepare: () => ({ title: "Research Methodology" }) },
});

export const researchPublicationsPage = defineType({
  name: "researchPublicationsPage",
  title: "Research & Publications",
  type: "document",
  description: "Page wording for the third For Research tab on /research/publications.",
  fields: [
    defineField({
      name: "tabLabel",
      title: "Tab label",
      type: "localeString",
    }),
    defineField({
      name: "publicationsHeading",
      title: "Publications heading",
      type: "localeString",
    }),
    defineField({
      name: "dissertationHeading",
      title: "Dissertation heading",
      type: "localeString",
    }),
    defineField({
      name: "accessHeading",
      title: "Access heading",
      description: "Example: Access to all publications.",
      type: "localeString",
    }),
    defineField({
      name: "downloadLabel",
      title: "Button label",
      description: "Shown on the access button. Hidden when the button link is empty.",
      type: "localeString",
    }),
    defineField({
      name: "downloadUrl",
      title: "Button link",
      description: "Leave empty to hide the button.",
      type: "url",
      validation: (rule) => rule.uri({ scheme: ["http", "https"] }),
    }),
  ],
  preview: { prepare: () => ({ title: "Research & Publications" }) },
});
