import { defineField, defineType } from "sanity";

const note = (name: string, language: string) =>
  defineField({
    name,
    title: `Note when the story is told in ${language}`,
    type: "localeText",
    hidden: true,
    description: `Reserved wording for a future language note when this story’s original language is ${language}.`,
  });

export const storyPage = defineType({
  name: "storyPage",
  title: "Story page wording",
  type: "document",
  description: "Shared wording for every story page. Banner fields are kept hidden for possible reuse.",
  fields: [
    note("toldInEnglish", "English"),
    note("toldInSpanish", "Spanish"),
    note("toldInChinese", "Chinese"),
    defineField({
      name: "translateSameLangPrompt",
      title: "Translate prompt when languages match",
      type: "localeString",
      hidden: true,
      description: "Reserved shorter language-note line when the website language already matches the story language.",
    }),
    defineField({
      name: "translateHelp",
      title: "Link to the accessibility guide (optional)",
      type: "localeString",
      hidden: true,
      description: "Reserved optional link label for a future language note.",
    }),
  ],
  preview: { prepare: () => ({ title: "Story page wording" }) },
});
