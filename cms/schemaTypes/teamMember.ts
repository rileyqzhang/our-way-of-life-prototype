import { defineField, defineType } from "sanity";

export const teamMember = defineType({
  name: "teamMember",
  title: "Team member",
  type: "document",
  description: "One person card on the Our Team page (/about).",
  fields: [
    defineField({ name: "name", title: "Name", type: "string", validation: (rule) => rule.required() }),
    defineField({
      name: "role",
      title: "Role / title",
      type: "localeString",
      description: "Shown under the name. Write English, Spanish, and Chinese.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "photo",
      title: "Photo",
      type: "image",
      options: { hotspot: true },
      fields: [defineField({ name: "alt", title: "Alt text", type: "localeString" })],
    }),
    defineField({
      name: "bio",
      title: "Introduction",
      type: "localeBlock",
      description: "One or more paragraphs. Write English, Spanish, and Chinese.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "websiteUrl",
      title: "Personal website or profile URL",
      type: "url",
      validation: (rule) => rule.uri({ scheme: ["http", "https"] }),
    }),
    defineField({
      name: "websiteLabel",
      title: "Link label",
      type: "localeString",
      description: "Shown as the link text. Example: Professor Reyes’s UC Berkeley profile.",
    }),
    defineField({
      name: "isLead",
      title: "Lead / principal investigator",
      type: "boolean",
      description: "Leads appear first, with a photo when one is set.",
      initialValue: false,
    }),
    defineField({
      name: "displayOrder",
      title: "Display order",
      type: "number",
      description: "Lower numbers appear first within the lead group or the member group.",
      initialValue: 0,
      validation: (rule) => rule.required().integer().min(0),
    }),
  ],
  orderings: [{ title: "Display order", name: "displayOrder", by: [{ field: "displayOrder", direction: "asc" }] }],
  preview: {
    select: { title: "name", en: "role.en", media: "photo", lead: "isLead" },
    prepare({ title, en, media, lead }: { title?: string; en?: string; media?: any; lead?: boolean }) {
      return { title: title || "Untitled", subtitle: lead ? `Lead — ${en || ""}` : en, media };
    },
  },
});

export const aboutPage = defineType({
  name: "aboutPage",
  title: "Our Team page wording",
  type: "document",
  description: "Eyebrow and page title on the Our Team page (/about).",
  fields: [
    defineField({
      name: "eyebrow",
      title: "Small label above the title",
      type: "localeString",
      description: "Example: Our Way of Life Archive",
    }),
    defineField({
      name: "title",
      title: "Page title",
      type: "localeString",
      description: "Example: Our Team",
      validation: (rule) => rule.required(),
    }),
  ],
  preview: { prepare: () => ({ title: "Our Team page wording" }) },
});
