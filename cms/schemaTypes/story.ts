import { defineArrayMember, defineField, defineType } from "sanity";
import { lifeStageTitle, lifeStages } from "./lifeStage";
import { firstFilled } from "./localePreview";

export const story = defineType({
  name: "story",
  title: "Story",
  type: "document",
  description: "One participant story page under Participants (/stories/[code]).",
  fields: [
    defineField({ name: "participantCode", title: "Participant code", type: "string", validation: (rule) => rule.required() }),
    defineField({
      name: "originalLanguage",
      title: "Original language",
      description: "The language the participant originally spoke or wrote. Auto-translation fills the other two languages after Publish.",
      type: "string",
      options: {
        list: [
          { title: "English", value: "en" },
          { title: "Español", value: "es" },
          { title: "中文", value: "zh" },
        ],
        layout: "radio",
      },
      initialValue: "en",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "community",
      title: "Collection",
      description: "Assign this story to a collection. Create new collections under Collections. Leave this empty when membership has not been verified. Publish the collection before publishing a story that points to it.",
      type: "reference",
      to: [{ type: "collection" }],
    }),
    defineField({ name: "photographs", title: "Photographs", type: "array", of: [{ type: "photograph" }] }),
    defineField({
      name: "location",
      title: "Places",
      description: "Shown on the story card under the quotation. Example: Manhattan, NY → Newark, NJ",
      type: "localeString",
    }),
    defineField({
      name: "cardIntro",
      title: "Short introduction (shown on the participant card)",
      description: "One or two sentences shown on the participant card. This is different from the Overview, which appears at the top of the story page.",
      type: "localeText",
    }),
    defineField({
      name: "headline",
      title: "Headline",
      description: "The quotation shown across the portrait. Write English, Spanish, and Chinese in their own fields. Leave a language blank when it is not ready.",
      type: "localeText",
    }),
    defineField({
      name: "overview",
      title: "Overview",
      description: "Optional. The personal overview at the top of the story page, above the life-stage groups. Write English, Spanish, and Chinese in their own fields. Leave empty when this person does not have an overview yet.",
      type: "localeBlock",
    }),
    defineField({
      name: "segments",
      title: "Story sections",
      description: "On the story page, sections are grouped by life stage. Within a stage, this list order is kept.",
      type: "array",
      of: [
        defineArrayMember({
          name: "storySegment",
          title: "Story section",
          type: "object",
          fieldsets: [
            {
              name: "advanced",
              title: "Advanced",
              options: { collapsible: true, collapsed: true },
            },
          ],
          fields: [
            defineField({
              name: "quote",
              title: "Title",
              description: "The full title shown with this section in the story. Write it in English, Spanish, and Chinese. Leave a language blank if that translation is not ready. Do not type quotation marks; the website adds quotation styling.",
              type: "localeText",
            }),
            defineField({
              name: "isQuote",
              title: "This title is the participant's own words",
              description: "Legacy. All section titles now use quotation styling. Kept for existing data; hidden in Studio.",
              type: "boolean",
              initialValue: false,
              hidden: true,
            }),
            defineField({
              name: "body",
              title: "Section text",
              description: "The paragraphs for this section. Write each language in its own field. Leave empty if the section is not ready. To add a photo, place the cursor where it should go and choose Insert → Photo.",
              type: "storySectionText",
            }),
            defineField({
              name: "lifeStage",
              title: "Life stage",
              description: "Required. Choose the life stage this section belongs to.",
              type: "string",
              options: { list: [...lifeStages], layout: "radio" },
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "shortTitle",
              title: "Short title",
              description: "Optional. Only fill this in if the automatic short label on the timeline looks wrong. Leave empty in most cases.",
              type: "localeString",
              fieldset: "advanced",
            }),
          ],
          preview: {
            select: {
              quoteEn: "quote.en",
              quoteEs: "quote.es",
              quoteZh: "quote.zh",
              shortEn: "shortTitle.en",
              shortEs: "shortTitle.es",
              shortZh: "shortTitle.zh",
              stage: "lifeStage",
            },
            prepare({
              quoteEn,
              quoteEs,
              quoteZh,
              shortEn,
              shortEs,
              shortZh,
              stage,
            }: {
              quoteEn?: string;
              quoteEs?: string;
              quoteZh?: string;
              shortEn?: string;
              shortEs?: string;
              shortZh?: string;
              stage?: string;
            }) {
              const name = firstFilled(quoteEn, quoteEs, quoteZh, shortEn, shortEs, shortZh) || "Untitled section";
              const stageTitle = lifeStageTitle(stage);
              return { title: stageTitle ? `${stageTitle} — ${name}` : name };
            },
          },
        }),
      ],
    }),
    defineField({
      name: "migration",
      title: "Migration record",
      description: "Written by the Weebly importer. Leave this in place so a later import can tell an editor's changes from the original extract.",
      type: "object",
      readOnly: true,
      options: { collapsible: true, collapsed: true },
      fields: [
        defineField({ name: "source", title: "Source", type: "string", readOnly: true }),
        defineField({ name: "sourceUrl", title: "Source URL", type: "url", readOnly: true }),
        defineField({ name: "sourceId", title: "Source id", type: "string", readOnly: true }),
        defineField({ name: "sourceFilename", title: "Source filename", type: "string", readOnly: true }),
        defineField({ name: "originalCode", title: "Original participant code", type: "string", readOnly: true }),
        defineField({ name: "contentHash", title: "Content hash", type: "string", readOnly: true }),
        defineField({ name: "importedAt", title: "Imported at", type: "datetime", readOnly: true }),
        defineField({ name: "completeness", title: "Completeness", type: "string", readOnly: true }),
      ],
    }),
    defineField({ name: "slug", title: "Slug", type: "slug", options: { source: "participantCode" }, validation: (rule) => rule.required() }),
    defineField({
      name: "themes",
      title: "Themes",
      type: "array",
      of: [{ type: "string" }],
      options: { layout: "tags" },
      hidden: true,
      description: "Hidden. Not shown on the website.",
    }),
    defineField({
      name: "relatedEvents",
      title: "Related timeline events",
      type: "array",
      of: [{ type: "reference", to: [{ type: "timelineEvent" }] }],
      hidden: true,
      description: "Hidden. Timeline events already link to stories; the website does not read this list.",
    }),
    defineField({
      name: "externalHref",
      title: "Current public archive URL",
      type: "url",
      hidden: true,
      description: "Hidden. Old Weebly URL kept for migration reference; not shown on the website.",
    }),
    defineField({ name: "published", title: "Published", type: "boolean", initialValue: false }),
  ],
  preview: {
    select: { title: "participantCode", media: "photographs.0.image" },
  },
});
