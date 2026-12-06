import type { SurveyConfig, SurveyGroup, SurveyQuestion, SurveyQuestionType, SurveyText } from "@/lib/survey/types";

const QUESTION_TYPES = new Set<SurveyQuestionType>(["text", "email", "textarea", "select", "radio", "file", "section"]);
const GROUPS = new Set<SurveyGroup>(["basic", "creative", "prompt"]);
const EMPTY: SurveyText = { en: "", es: "", zh: "" };

type RawQuestion = {
  key?: string;
  type?: string;
  group?: string;
  required?: boolean;
  label?: SurveyText;
  description?: SurveyText;
  placeholder?: SurveyText;
  accept?: string;
  options?: { value?: string; label?: SurveyText }[];
};

export type RawSurvey = {
  version?: number;
  title?: SurveyText;
  introduction?: SurveyText;
  submitNote?: SurveyText;
  confirmationTitle?: SurveyText;
  confirmationBody?: SurveyText;
  thankYouTitle?: SurveyText;
  thankYouBody?: SurveyText;
  thankYouNote?: SurveyText;
  questions?: RawQuestion[];
};

function text(value: SurveyText | undefined): SurveyText {
  if (!value) return { ...EMPTY };
  return { en: value.en || "", es: value.es || "", zh: value.zh || "" };
}

function mapQuestion(raw: RawQuestion): SurveyQuestion | null {
  const type = QUESTION_TYPES.has(raw.type as SurveyQuestionType) ? (raw.type as SurveyQuestionType) : null;
  const key = raw.key?.trim();
  if (!type || !key) return null;
  const group = GROUPS.has(raw.group as SurveyGroup) ? (raw.group as SurveyGroup) : "prompt";
  return {
    key,
    type,
    group,
    required: raw.required === true && type !== "section",
    label: raw.label || { en: key },
    description: raw.description,
    placeholder: raw.placeholder,
    accept: raw.accept,
    options: raw.options
      ?.filter((option) => option.value?.trim())
      .map((option) => ({ value: option.value!.trim(), label: option.label || { en: option.value!.trim() } })),
  };
}

export function resolveSurvey(published: RawSurvey | null | undefined) {
  const questions = published?.questions?.map(mapQuestion).filter((question): question is SurveyQuestion => Boolean(question)) || [];
  if (!published || questions.length === 0) {
    return { survey: null, source: "missing" as const };
  }
  const survey: SurveyConfig = {
    id: "shareYourStorySurvey",
    version: typeof published.version === "number" && published.version > 0 ? published.version : 1,
    title: text(published.title),
    introduction: text(published.introduction),
    submitNote: text(published.submitNote),
    confirmationTitle: text(published.confirmationTitle),
    confirmationBody: text(published.confirmationBody),
    thankYouTitle: text(published.thankYouTitle),
    thankYouBody: text(published.thankYouBody),
    thankYouNote: text(published.thankYouNote),
    questions,
  };
  return { survey, source: "published" as const };
}
