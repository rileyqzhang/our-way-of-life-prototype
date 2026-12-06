import type { Metadata } from "next";
import { SurveyForm } from "@/components/share-your-story/SurveyForm";
import { type Locale } from "@/lib/i18n";
import { readLang } from "@/lib/i18n/request";
import { getShareSurvey } from "@/lib/survey/load";
import { surveyText } from "@/lib/survey/text";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = await readLang(params);
  const { survey } = await getShareSurvey();
  const title = surveyText(survey?.title, lang);
  return { title: title || "Share Your Story" };
}

export default async function ShareYourStoryPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await readLang(params);
  const { survey } = await getShareSurvey();
  const intakeOpen = process.env.SURVEY_INTAKE_ENABLED === "true";

  if (!survey) {
    return (
      <div className="surveyPage">
        <div className="surveySheet">
          <h1>Share Your Story</h1>
          <p className="surveyIntro" role="status">
            The questionnaire is not available right now.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="surveyPage">
      <div className="surveySheet">
        <h1>{surveyText(survey.title, lang)}</h1>
        <p className="surveyIntro">{surveyText(survey.introduction, lang)}</p>
        <SurveyForm survey={survey} lang={lang as Locale} intakeOpen={intakeOpen} />
      </div>
    </div>
  );
}
