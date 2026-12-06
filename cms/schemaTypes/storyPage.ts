import { defineField, defineType } from "sanity";

const note = (name: string, language: string) =>
  defineField({
    name,
    title: `Note when the story is told in ${language}`,
    type: "localeText",
    description: `Shown above the Google translate menu when this story’s original language is ${language} and the website is in another language. Write the full sentence, for example: “This story is told in Spanish. Choose a language to translate it:”`,
  });

export const storyPage = defineType({
  name: "storyPage",
  title: "Story page wording",
  type: "document",
  description: "Shared wording for every story page, including the Google translate banner.",
  fields: [
    note("toldInEnglish", "English"),
    note("toldInSpanish", "Spanish"),
    note("toldInChinese", "Chinese"),
    defineField({
      name: "translateSameLangPrompt",
      title: "Translate prompt when languages match",
      type: "localeString",
      description:
        "Shorter line shown with the translate menu when the website language already matches the story language. Example: “Choose a language to translate this story:”",
    }),
    defineField({
      name: "translateHelp",
      title: "Link to the accessibility guide (optional)",
      type: "localeString",
      description: "Optional. Opens the accessibility guide from the language banner.",
    }),
  ],
  preview: { prepare: () => ({ title: "Story page wording" }) },
});
