import { defineField, defineType } from "sanity";

const note = (name: string, language: string, unused: string) =>
  defineField({
    name,
    title: `Note when the story is told in ${language}`,
    type: "localeText",
    description: `Shown at the top of a ${language} story when the page is in another language. The ${unused} box is not used, because ${unused} pages show this story without a note.`,
  });

export const storyPage = defineType({
  name: "storyPage",
  title: "Story page wording",
  type: "document",
  description: "Shared wording for every story page.",
  fields: [
    note("toldInEnglish", "English", "English"),
    note("toldInSpanish", "Spanish", "Español"),
    note("toldInChinese", "Chinese", "中文"),
    defineField({
      name: "translateHelp",
      title: "Link to the accessibility guide",
      type: "localeString",
      description: "Shown on the language banner. Opens the accessibility guide.",
    }),
  ],
  preview: { prepare: () => ({ title: "Story page wording" }) },
});
