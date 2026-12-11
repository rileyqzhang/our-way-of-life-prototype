import { defineArrayMember, defineField, defineType } from "sanity";
import { researchPaths } from "../../lib/content/home-defaults";
import { firstFilled } from "./localePreview";

type LocalePreview = { en?: string; es?: string; zh?: string };

function text(name: string, title: string, group: string, description?: string) {
  return defineField({ name, title, type: "localeString", group, description });
}

function paragraph(name: string, title: string, group: string, description?: string) {
  return defineField({ name, title, type: "localeText", group, description });
}

export const homePage = defineType({
  name: "homePage",
  title: "Home page",
  type: "document",
  description: "Website home page (/): hero, shelves, timeline preview, share CTA, research links, accessibility bar.",
  groups: [
    { name: "hero", title: "Top of page", default: true },
    { name: "collections", title: "Story collections" },
    { name: "timeline", title: "Timeline preview" },
    { name: "share", title: "Share your story" },
    { name: "research", title: "Research resources" },
    { name: "accessibility", title: "Accessibility bar" },
  ],
  fields: [
    text("heroEyebrow", "Small label above the title", "hero", "Shown in capitals with a short line in front."),
    defineField({
      name: "heroTitle",
      title: "Title",
      type: "localeHighlightTitle",
      group: "hero",
      description: "Write the full title. Select the words you want in red and click Highlight.",
    }),
    defineField({
      name: "heroTitleLead",
      title: "Title, first part (legacy)",
      type: "localeString",
      group: "hero",
      hidden: true,
    }),
    defineField({
      name: "heroTitleAccent",
      title: "Title, highlighted part (legacy)",
      type: "localeString",
      group: "hero",
      hidden: true,
    }),
    defineField({
      name: "heroTitleEnd",
      title: "Title, ending (legacy)",
      type: "localeString",
      group: "hero",
      hidden: true,
    }),
    text("exploreLabel", "Explore button", "hero", "Scrolls down to the story collections. The arrow is added automatically."),
    text("shareLabel", "Share button", "hero", "Opens the Share Your Story page."),
    defineField({
      name: "photo",
      title: "Photo",
      type: "image",
      group: "hero",
      options: { hotspot: true },
      fields: [defineField({ name: "alt", title: "Alt text", type: "localeString" })],
    }),
    text("photoCaptionLabel", "Photo caption label", "hero", "Short red label before the caption, for example FROM THE ARCHIVE."),
    text("photoCaption", "Photo caption", "hero"),

    text("volumesEyebrow", "Small label", "collections"),
    text("volumesTitle", "Heading", "collections"),

    text("timelineEyebrow", "Small label", "timeline"),
    text("timelineTitle", "Heading", "timeline"),
    defineField({
      name: "timelineParagraphs",
      title: "Introduction paragraphs",
      type: "array",
      group: "timeline",
      of: [defineArrayMember({ type: "localeText" })],
    }),
    text("timelineLinkLabel", "Link to the full timeline", "timeline", "The arrow is added automatically."),
    text("timelinePreviewEyebrow", "Label above the events", "timeline"),
    defineField({
      name: "historyEvents",
      title: "Historical events",
      description: "Short previews shown on the home page only. Editing these does not change the full timeline. The first event is open when the page loads. Drag to reorder.",
      type: "array",
      group: "timeline",
      of: [
        defineArrayMember({
          name: "historyEvent",
          title: "Event",
          type: "object",
          fields: [
            defineField({ name: "period", title: "Year or period", type: "localeString" }),
            defineField({ name: "title", title: "Title", type: "localeString" }),
            defineField({ name: "description", title: "Description", type: "localeText" }),
          ],
          preview: {
            select: { period: "period.en", en: "title.en", es: "title.es", zh: "title.zh" },
            prepare({ period, en, es, zh }: LocalePreview & { period?: string }) {
              return { title: firstFilled(en, es, zh) || "Event", subtitle: period };
            },
          },
        }),
      ],
    }),

    text("contributeEyebrow", "Small label", "share"),
    text("contributeTitle", "Heading", "share"),
    paragraph("contributeBody", "Text", "share"),
    text("contributeButton", "Button", "share", "Opens the Share Your Story page. The arrow is added automatically."),

    text("researchEyebrow", "Small label", "research"),
    text("researchTitle", "Heading", "research"),
    paragraph("researchBody", "Text", "research"),
    defineField({
      name: "resources",
      title: "Resource links",
      description: "Numbered 01, 02, 03… automatically.",
      type: "array",
      group: "research",
      of: [
        defineArrayMember({
          name: "homeResource",
          title: "Resource",
          type: "object",
          fields: [
            defineField({ name: "title", title: "Title", type: "localeString" }),
            defineField({
              name: "path",
              title: "Opens",
              type: "string",
              options: { list: researchPaths.map((item) => ({ title: item.title, value: item.value })) },
              validation: (rule) => rule.required(),
            }),
          ],
          preview: {
            select: { en: "title.en", es: "title.es", zh: "title.zh", path: "path" },
            prepare({ en, es, zh, path }: LocalePreview & { path?: string }) {
              return { title: firstFilled(en, es, zh) || "Resource", subtitle: path };
            },
          },
        }),
      ],
    }),

    defineField({
      name: "accessibility",
      title: "Accessibility bar and guide",
      description: "The bar above the menu on every page, and the guide it opens.",
      type: "object",
      group: "accessibility",
      fields: [
        defineField({ name: "skipLink", title: "Skip link", description: "Appears only when someone presses Tab.", type: "localeString" }),
        defineField({ name: "textSize", title: "Text size label", type: "localeString" }),
        defineField({ name: "decreaseText", title: "A− button, spoken name", type: "localeString" }),
        defineField({ name: "increaseText", title: "A+ button, spoken name", type: "localeString" }),
        defineField({ name: "highContrast", title: "Darken Screen button", type: "localeString" }),
        defineField({ name: "guideButton", title: "Guide button", type: "localeString" }),
        defineField({ name: "guideTitle", title: "Guide title", type: "localeString" }),
        defineField({ name: "guideIntro", title: "Guide introduction", type: "localeText" }),
        defineField({
          name: "guideCards",
          title: "Guide cards",
          description: "Two help cards in the reading guide dialog (NVDA, keyboard, etc.).",
          type: "array",
          of: [
            defineArrayMember({
              name: "guideCard",
              title: "Card",
              type: "object",
              fields: [
                defineField({ name: "title", title: "Title", type: "localeString" }),
                defineField({ name: "body", title: "Body", type: "localeText" }),
                defineField({ name: "linkLabel", title: "Link label", type: "localeString" }),
                defineField({
                  name: "url",
                  title: "URL",
                  type: "url",
                  validation: (rule) => rule.required().uri({ scheme: ["http", "https"] }),
                }),
              ],
              preview: {
                select: { en: "title.en", es: "title.es", zh: "title.zh", url: "url" },
                prepare({ en, es, zh, url }: LocalePreview & { url?: string }) {
                  return { title: firstFilled(en, es, zh) || "Card", subtitle: url };
                },
              },
            }),
          ],
        }),
        defineField({ name: "guideLinkNote", title: "New-tab note under cards", type: "localeString" }),
        defineField({ name: "guideClose", title: "Close button", type: "localeString" }),
      ],
    }),
  ],
  preview: { prepare: () => ({ title: "Home page" }) },
});
