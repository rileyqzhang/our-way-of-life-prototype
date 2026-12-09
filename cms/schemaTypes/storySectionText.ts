import { defineArrayMember, defineField, defineType } from "sanity";
import { StoryImageAltInput } from "../inputs/StoryImageAltInput";
import { portableTextBlock, translationMetaField } from "./locale";

const languages = [
  { name: "en", title: "English" },
  { name: "es", title: "Español" },
  { name: "zh", title: "中文" },
] as const;

const storyImage = defineArrayMember({
  name: "storyImage",
  title: "Photo",
  type: "image",
  description: "Shown beside the text where it is placed. Drag the photo up or down in the text to move it.",
  fields: [
    defineField({
      name: "alt",
      title: "Alt text",
      description: "Describes the photo for people using screen readers. Filled in as \"Image shared by\" and the participant code; you can change it.",
      type: "string",
      components: { input: StoryImageAltInput },
    }),
    defineField({
      name: "caption",
      title: "Caption",
      description: "Optional. Not shown on the website yet.",
      type: "string",
    }),
  ],
  preview: {
    select: { media: "asset", alt: "alt" },
    prepare({ media, alt }: { media?: unknown; alt?: string }) {
      return { title: alt || "Photo", media: media as never };
    },
  },
});

export const storySectionText = defineType({
  name: "storySectionText",
  title: "Section text with photos",
  type: "object",
  fields: [
    ...languages.map((language) =>
      defineField({
        name: language.name,
        title: language.title,
        type: "array",
        of: [portableTextBlock(), storyImage],
      }),
    ),
    translationMetaField(),
  ],
});
