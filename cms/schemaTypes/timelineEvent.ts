import { defineArrayMember, defineField, defineType } from "sanity";
import { parseYoutubeUrl } from "@/lib/timeline/youtube";
import { TimelineParticipantCodeInput } from "../inputs/TimelineParticipantCodeInput";
import { firstFilled } from "./localePreview";

export const timelineEvent = defineType({
  name: "timelineEvent",
  title: "Timeline event",
  type: "document",
  description: "One event card on the Interactive Timeline page (/timeline).",
  fields: [
    defineField({
      name: "date",
      title: "Year or date",
      type: "string",
      description:
        "What appears before the bullet in the heading, for example 1966, 1400s, or Ongoing. Keep it short.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      description: "Stable id used in links and imports. Do not change after the event is published.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "title",
      title: "Title",
      type: "localeString",
      description:
        "Event name in English, Spanish, and Chinese. The website shows: Year · Title. You can repeat the year in the title; the site will not print it twice.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "displayOrder",
      title: "Display order",
      type: "number",
      description:
        "Sort position. Lower numbers appear first. To place an event between two others, use a number in between (for example 4.5 between 4 and 5).",
      validation: (rule) => rule.required().min(0),
    }),
    defineField({
      name: "intro",
      title: "Event introduction",
      type: "localeText",
      description:
        "Background for the event itself — not a participant’s story. Put institutional or news quotes here (for example a press release). Leave blank when the event only has participant stories.",
    }),
    defineField({
      name: "media",
      title: "Photos and videos",
      type: "array",
      description: "Shown after the introduction and before source links, in this list order.",
      of: [
        defineArrayMember({
          name: "timelineMediaVideo",
          title: "Video",
          type: "object",
          fields: [
            defineField({
              name: "src",
              title: "YouTube link",
              type: "url",
              description: "Paste any YouTube link (regular video or Shorts).",
              validation: (rule) =>
                rule.required().custom((value) => {
                  if (value == null || value === "") return true;
                  if (typeof value !== "string") return "This doesn't look like a YouTube link";
                  return parseYoutubeUrl(value) ? true : "This doesn't look like a YouTube link";
                }),
            }),
            defineField({
              name: "videoTitle",
              title: "Video title",
              type: "string",
              description: "Accessible name for the video player.",
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "caption",
              title: "Caption under the video",
              type: "localeText",
              description: "Optional note shown under the video on the timeline (English, Spanish, Chinese).",
            }),
          ],
          preview: { select: { title: "videoTitle", subtitle: "src" } },
        }),
        defineArrayMember({
          name: "timelineMediaImage",
          title: "Photo",
          type: "object",
          fields: [
            defineField({
              name: "image",
              title: "Photo",
              type: "image",
              options: { hotspot: true },
              description: "Upload the event photo. Shown at its original aspect ratio on the timeline.",
            }),
            defineField({
              name: "legacySrc",
              title: "Existing photo path",
              type: "string",
              description: "Only for older imports. Prefer uploading a photo above.",
              hidden: ({ parent }) => Boolean(parent?.image),
            }),
            defineField({
              name: "alt",
              title: "Alt text",
              type: "localeString",
              description: "Short description of the photo for screen readers, in each language.",
            }),
            defineField({
              name: "caption",
              title: "Caption under the photo",
              type: "localeText",
              description: "Optional note shown under the photo on the timeline.",
            }),
          ],
          preview: {
            select: { en: "alt.en", es: "alt.es", zh: "alt.zh", media: "image" },
            prepare({ en, es, zh, media }: { en?: string; es?: string; zh?: string; media?: any }) {
              return { title: firstFilled(en, es, zh) || "Photo", media };
            },
          },
        }),
      ],
    }),
    defineField({
      name: "sources",
      title: "Source links",
      type: "array",
      description: "Optional citations or further reading. Shown after media and before participants.",
      of: [
        defineArrayMember({
          name: "timelineSource",
          title: "Source link",
          type: "object",
          fields: [
            defineField({
              name: "externalHref",
              title: "URL",
              type: "url",
              description: "Full https link to the source.",
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "title",
              title: "Link title",
              type: "localeString",
              description: "Text people see for the link, for example the organization name.",
            }),
            defineField({
              name: "description",
              title: "Short description",
              type: "localeText",
              description: "Optional one-line context under the title.",
            }),
            defineField({
              name: "domain",
              title: "Domain label",
              type: "string",
              description: "Optional host label such as njisj.org. Leave blank to hide.",
            }),
            defineField({
              name: "linkImage",
              title: "Preview image",
              type: "image",
              options: { hotspot: true },
              description: "Optional thumbnail for the source card.",
            }),
            defineField({
              name: "legacySrc",
              title: "Existing preview image path",
              type: "string",
              hidden: ({ parent }) => Boolean(parent?.linkImage),
            }),
            defineField({
              name: "imageAlt",
              title: "Preview image alt text",
              type: "localeString",
            }),
          ],
          preview: {
            select: { en: "title.en", es: "title.es", zh: "title.zh", subtitle: "externalHref" },
            prepare({ en, es, zh, subtitle }: { en?: string; es?: string; zh?: string; subtitle?: string }) {
              return { title: firstFilled(en, es, zh) || "Source", subtitle };
            },
          },
        }),
      ],
    }),
    defineField({
      name: "participants",
      title: "Participants in this event",
      type: "array",
      description:
        "People connected to this moment, one after another. The website shows each person’s code, quote, then story. Portrait comes from the linked story’s first photo — do not upload a separate portrait here.",
      of: [
        defineArrayMember({
          name: "timelineParticipant",
          title: "Participant",
          type: "object",
          fields: [
            defineField({
              name: "story",
              title: "Story",
              type: "reference",
              to: [{ type: "story" }],
              description:
                "Link the participant’s story when it exists. The code becomes a link to that story. Leave empty for people without a story page (the code stays plain text).",
            }),
            defineField({
              name: "code",
              title: "Participant code",
              type: "string",
              description:
                "Archive code such as BMNJ or MLNJ. Required when there is no story link. When a story is linked, this field is filled from the story and becomes read-only.",
              readOnly: ({ parent }) => Boolean(parent?.story),
              components: { input: TimelineParticipantCodeInput },
            }),
            defineField({
              name: "quote",
              title: "Quote",
              type: "localeText",
              description: "Short spoken line shown in italics with a gold bar on the left. One or two sentences.",
            }),
            defineField({
              name: "narrative",
              title: "Story for this event",
              type: "localeText",
              description:
                "This participant’s account of this moment only. Not their full life story — that lives on the story page.",
            }),
          ],
          preview: {
            select: {
              code: "code",
              storyCode: "story.participantCode",
              en: "quote.en",
              es: "quote.es",
              zh: "quote.zh",
            },
            prepare({
              code,
              storyCode,
              en,
              es,
              zh,
            }: {
              code?: string;
              storyCode?: string;
              en?: string;
              es?: string;
              zh?: string;
            }) {
              return {
                title: code || storyCode || "Participant",
                subtitle: firstFilled(en, es, zh),
              };
            },
          },
        }),
      ],
    }),
  ],
  orderings: [{ title: "Display order", name: "displayOrder", by: [{ field: "displayOrder", direction: "asc" }] }],
  preview: {
    select: { en: "title.en", es: "title.es", zh: "title.zh", date: "date" },
    prepare({ en, es, zh, date }: { en?: string; es?: string; zh?: string; date?: string }) {
      const title = firstFilled(en, es, zh) || "Untitled";
      const year = (date || "").trim();
      return {
        title: year ? `${year} · ${title}` : title,
        subtitle: "Timeline event",
      };
    },
  },
});
