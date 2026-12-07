import { allowSubmission } from "@/lib/survey/rate-limit";
import { MAX_ATTACHMENT_BYTES } from "@/lib/survey/limits";
import { buildSubmissionEmail, createSubmissionId, resendConfig, sendSubmissionEmail } from "@/lib/survey/mail";
import type { SurveyConfig, SurveySubmissionInput } from "@/lib/survey/types";
import { validateSurveySubmission } from "@/lib/survey/validate";

const MAIL_FAILED = {
  error: `We could not send your submission. Please email your story directly to ourwayoflifearchive@gmail.com.`,
};

export type SubmissionDeps = {
  survey: SurveyConfig;
  ip: string;
  now?: number;
  send?: typeof sendSubmissionEmail;
};

function questionNumbers(survey: SurveyConfig) {
  const map: Record<string, number> = {};
  let index = 0;
  for (const question of survey.questions) {
    if (question.type === "section") continue;
    index += 1;
    map[question.key] = index;
  }
  return map;
}

function languageLabel(language: "en" | "es" | "zh") {
  if (language === "es") return "Español";
  if (language === "zh") return "中文";
  return "English";
}

export async function handleSurveySubmission(input: SurveySubmissionInput, deps: SubmissionDeps) {
  if (!allowSubmission(deps.ip, deps.now)) {
    return { status: 429, body: { error: "Too many submissions from this network. Wait and try again." } };
  }

  const result = validateSurveySubmission(deps.survey, input, deps.now || Date.now());
  if (!result.ok) return { status: 400, body: { errors: result.errors } };

  const totalBytes = result.files.reduce((sum, file) => sum + (file.byteLength || 0), 0);
  if (totalBytes > MAX_ATTACHMENT_BYTES) {
    return {
      status: 413,
      body: {
        error: "Attachments are larger than 20MB. Shorten your recordings or type your answers instead.",
      },
    };
  }

  const send = deps.send || sendSubmissionEmail;
  if (!deps.send && !resendConfig().configured) {
    console.error("[survey] RESEND_API_KEY is missing or empty; submission email was not sent");
    return { status: 503, body: { ...MAIL_FAILED, retry: true } };
  }

  const submittedAt = new Date(deps.now || Date.now());
  const submissionId = createSubmissionId(submittedAt);
  const message = buildSubmissionEmail({
    submissionId,
    submittedAt,
    language: languageLabel(result.language),
    answers: result.answers,
    files: result.files,
    questionNumbers: questionNumbers(deps.survey),
  });

  try {
    const sent = await send(message);
    if (!sent.sent) {
      console.error("[survey] submission email not sent:", sent.reason);
      return { status: 503, body: { ...MAIL_FAILED, retry: true } };
    }
  } catch (error) {
    console.error("[survey] submission email failed:", error);
    return { status: 500, body: { ...MAIL_FAILED, retry: true } };
  }

  return { status: 200, body: { id: submissionId, notified: true, published: false } };
}
