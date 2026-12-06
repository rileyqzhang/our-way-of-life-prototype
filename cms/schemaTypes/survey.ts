import { defineArrayMember, defineField, defineType } from "sanity";
import { firstFilled } from "./localePreview";

const questionTypes = [
  { title: "Short text", value: "text" },
  { title: "Email", value: "email" },
  { title: "Long answer", value: "textarea" },
  { title: "Dropdown", value: "select" },
  { title: "Yes / no or other choice", value: "radio" },
  { title: "Image upload", value: "file" },
  { title: "Section heading", value: "section" },
];

const question = defineField({
  name: "questions",
  title: "Questions",
  description: "Drag to reorder. Add or remove items. Do not rename a question Key after people have submitted answers under that key.",
  type: "array",
  of: [
    defineArrayMember({
      type: "object",
      name: "surveyQuestion",
      fields: [
        defineField({ name: "key", title: "Key", type: "string", description: "Stable field name. Do not rename a key after people have submitted it.", validation: (rule) => rule.required().regex(/^[a-z0-9-]+$/) }),
        defineField({ name: "type", title: "Answer type", type: "string", options: { list: questionTypes }, validation: (rule) => rule.required() }),
        defineField({
          name: "group",
          title: "Step",
          type: "string",
          options: {
            list: [
              { title: "Basic information (one step, required together)", value: "basic" },
              { title: "Creative work (skippable)", value: "creative" },
              { title: "Story prompt (its own skippable step)", value: "prompt" },
            ],
          },
          initialValue: "prompt",
          validation: (rule) => rule.required(),
        }),
        defineField({ name: "required", title: "Required", type: "boolean", initialValue: false }),
        defineField({ name: "label", title: "Label", type: "localeString" }),
        defineField({ name: "description", title: "Description", type: "localeText" }),
        defineField({ name: "placeholder", title: "Placeholder", type: "localeString" }),
        defineField({ name: "accept", title: "File accept", type: "string", description: "Use image/* for the creative-work upload." }),
        defineField({
          name: "options",
          title: "Choices",
          type: "array",
          of: [
            defineArrayMember({
              type: "object",
              fields: [
                defineField({ name: "value", title: "Stored value", type: "string", validation: (rule) => rule.required() }),
                defineField({ name: "label", title: "Label", type: "localeString" }),
              ],
              preview: { select: { title: "value" } },
            }),
          ],
        }),
      ],
      preview: {
        select: { en: "label.en", es: "label.es", zh: "label.zh", subtitle: "type" },
        prepare({ en, es, zh, subtitle }: { en?: string; es?: string; zh?: string; subtitle?: string }) {
          return { title: firstFilled(en, es, zh) || "Untitled question", subtitle };
        },
      },
    }),
  ],
});

export const survey = defineType({
  name: "survey",
  title: "Survey",
  type: "document",
  description: "Share Your Story questionnaire on /share-your-story. Drag questions to reorder. Add or remove questions as needed.",
  fields: [
    defineField({
      name: "version",
      title: "Version",
      type: "number",
      initialValue: 1,
      description: "Raise this when you change required questions, so older in-progress forms are easier to spot.",
      validation: (rule) => rule.required().integer().positive(),
    }),
    defineField({
      name: "title",
      title: "Page title",
      type: "localeString",
      description: "Shown as the page heading and browser tab title on /share-your-story.",
    }),
    defineField({ name: "introduction", title: "Introduction", type: "localeText", description: "Paragraph under the title." }),
    defineField({
      name: "submitNote",
      title: "Review and anonymity note",
      type: "localeText",
      description: "Shown near the submit step.",
    }),
    defineField({
      name: "confirmationTitle",
      title: "Confirmation title",
      type: "localeString",
      description: "Title of the confirm dialog before sending.",
    }),
    defineField({
      name: "confirmationBody",
      title: "Confirmation text",
      type: "localeText",
      description: "Body of the confirm dialog before sending.",
    }),
    defineField({
      name: "thankYouTitle",
      title: "Thank-you title",
      type: "localeString",
      description: "Heading shown after a successful submit.",
    }),
    defineField({
      name: "thankYouBody",
      title: "Thank-you text",
      type: "localeText",
      description: "Main message after a successful submit.",
    }),
    defineField({
      name: "thankYouNote",
      title: "Thank-you review note",
      type: "localeText",
      description: "Short follow-up under the thank-you text (for example that the submission will be reviewed).",
    }),
    question,
  ],
  preview: { prepare: () => ({ title: "Survey" }) },
});

const answer = defineArrayMember({
  type: "object",
  name: "surveyAnswer",
  readOnly: true,
  fields: [
    defineField({ name: "key", title: "Key", type: "string", readOnly: true }),
    defineField({ name: "label", title: "Question", type: "string", readOnly: true }),
    defineField({ name: "value", title: "Answer", type: "text", readOnly: true }),
    defineField({ name: "includeInStory", title: "Can be copied into a story draft", type: "boolean", readOnly: true }),
  ],
  preview: { select: { title: "label", subtitle: "value" } },
});

export const storySubmission = defineType({
  name: "storySubmission",
  title: "Story submission",
  type: "document",
  description:
    "Private review record. Submissions are created as drafts only. Publish is removed in Studio. The public website does not query this type.",
  // Prevent accidental create from Studio menus; intake comes from the public form.
  fields: [
    defineField({ name: "submittedAt", title: "Submitted", type: "datetime", readOnly: true }),
    defineField({ name: "surveyId", title: "Survey", type: "string", readOnly: true }),
    defineField({ name: "surveyVersion", title: "Survey version", type: "number", readOnly: true }),
    defineField({ name: "language", title: "Language", type: "string", readOnly: true }),
    defineField({
      name: "status",
      title: "Status",
      type: "string",
      options: {
        list: [
          { title: "Pending", value: "pending" },
          { title: "Reviewed", value: "reviewed" },
          { title: "Approved", value: "approved" },
          { title: "Rejected", value: "rejected" },
        ],
        layout: "radio",
      },
      initialValue: "pending",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "publicationAuthorized",
      title: "Publication authorized by the participant",
      type: "boolean",
      description: "Turn this on only after the participant has approved publication. Creating a story draft also requires the status Approved.",
      initialValue: false,
    }),
    defineField({
      name: "participantCode",
      title: "Participant code for a story draft",
      type: "string",
      description: "Entered by a reviewer. This is not the participant's email address.",
    }),
    defineField({ name: "reviewNotes", title: "Review notes", type: "text" }),
    defineField({ name: "answers", title: "Answers", type: "array", readOnly: true, of: [answer] }),
    defineField({
      name: "files",
      title: "File notes",
      type: "array",
      readOnly: true,
      description: "File names only. Image and audio bytes are not stored in Sanity.",
      of: [
        defineArrayMember({
          type: "object",
          fields: [
            defineField({ name: "key", type: "string", readOnly: true }),
            defineField({ name: "filename", type: "string", readOnly: true }),
            defineField({ name: "contentType", type: "string", readOnly: true }),
            defineField({ name: "byteLength", type: "number", readOnly: true }),
          ],
        }),
      ],
    }),
  ],
  preview: {
    select: { status: "status", submittedAt: "submittedAt" },
    prepare({ status, submittedAt }) {
      return { title: submittedAt || "Story submission", subtitle: status || "pending" };
    },
  },
});
