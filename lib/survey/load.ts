import { client } from "@/lib/sanity/client";
import { resolveSurvey, type RawSurvey } from "@/lib/survey/resolve";

const surveyQuery = `*[_id == "shareYourStorySurvey" && _type == "survey"][0]{
  version,
  title,
  introduction,
  submitNote,
  confirmationTitle,
  confirmationBody,
  thankYouTitle,
  thankYouBody,
  thankYouNote,
  questions[]{
    key,
    type,
    group,
    required,
    label,
    description,
    placeholder,
    accept,
    options[]{ value, label }
  }
}`;

export async function getShareSurvey() {
  if (!client) return { survey: null, source: "missing" as const };
  try {
    const published = await client.fetch<RawSurvey | null>(surveyQuery);
    return resolveSurvey(published);
  } catch {
    return { survey: null, source: "missing" as const };
  }
}
