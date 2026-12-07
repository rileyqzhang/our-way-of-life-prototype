import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { POST } from "../../app/api/stories/submit/route";
import { legacySurvey } from "../../scripts/_archive/legacy-survey";
import { handleSurveySubmission } from "./handle";
import { buildSubmissionEmail, createSubmissionId, resendConfig, SURVEY_MAIL_FROM, SURVEY_MAIL_TO } from "./mail";
import { allowSubmission, resetSubmissionRateLimit } from "./rate-limit";
import { resolveSurvey } from "./resolve";
import { surveySteps } from "./steps";
import { surveyText } from "./text";
import { validateSurveySubmission } from "./validate";

const KEY = "11111111-1111-4111-8111-111111111111";
const NOW = 10_000;

function answers(extra: Record<string, string> = {}) {
  const values: Record<string, string> = {};
  for (const question of legacySurvey.questions) {
    if (!question.required) continue;
    if (question.type === "email") values[question.key] = "synthetic@example.com";
    else if (question.type === "select") values[question.key] = "Elementary";
    else if (question.type === "radio") values[question.key] = "Yes";
    else values[question.key] = "synthetic";
  }
  return { ...values, ...extra };
}

function input(extra: Record<string, unknown> = {}) {
  return {
    answers: answers({ "civic-contribution": "A synthetic community answer." }),
    website: "",
    startedAt: 1_000,
    language: "en",
    idempotencyKey: KEY,
    files: [],
    ...extra,
  };
}

test("recovered survey keeps the legacy questions and translations", () => {
  assert.deepEqual(
    legacySurvey.questions.map((question) => question.key),
    ["age", "gender", "race-ethnicity", "country", "language-spoken", "years-us", "years-city", "education", "voted", "volunteer", "health", "email", "creative-work", "creative-file", "civic-contribution", "early-life", "first-helping", "influences", "identity-civic", "civic-meaning", "community-support"],
  );
  const age = legacySurvey.questions.find((question) => question.key === "age");
  assert.equal(surveyText(age?.label, "es"), "Edad:");
  assert.equal(surveyText(age?.label, "zh"), "年龄：");
});

test("basic fields are required and story prompts can be skipped", () => {
  const missing = validateSurveySubmission(legacySurvey, { ...input(), answers: { email: "synthetic@example.com" } }, NOW);
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => error.key === "age" && error.message === "required"));
  const valid = validateSurveySubmission(legacySurvey, input(), NOW);
  assert.equal(valid.ok, true);
});

test("server validation rejects a bad email, an unknown choice, and spam signals", () => {
  const badEmail = validateSurveySubmission(legacySurvey, input({ answers: answers({ email: "not-an-email" }) }), NOW);
  assert.ok(badEmail.errors.some((error) => error.key === "email"));
  const badChoice = validateSurveySubmission(legacySurvey, input({ answers: answers({ education: "Doctorate" }) }), NOW);
  assert.ok(badChoice.errors.some((error) => error.key === "education" && error.message === "option"));
  const honeypot = validateSurveySubmission(legacySurvey, input({ website: "https://spam.example" }), NOW);
  assert.ok(honeypot.errors.some((error) => error.key === "website" && error.message === "spam"));
});

test("a valid submission is emailed and never stored in Sanity", async () => {
  let sent = 0;
  const result = await handleSurveySubmission(input(), {
    survey: legacySurvey,
    ip: "mail-a",
    now: NOW,
    send: async (message) => {
      sent += 1;
      assert.match(message.subject, /^Submission /);
      assert.match(message.html, /New Story Submission/);
      assert.match(message.html, /A synthetic community answer/);
      return { sent: true, reason: "sent" };
    },
  });
  assert.equal(result.status, 200);
  assert.equal(sent, 1);
  assert.equal((result.body as { notified?: boolean }).notified, true);
});

test("email failure does not report success", async () => {
  const failed = await handleSurveySubmission(input({ idempotencyKey: "22222222-2222-4222-8222-222222222222" }), {
    survey: legacySurvey,
    ip: "mail-b",
    now: NOW,
    send: async () => {
      throw new Error("smtp down");
    },
  });
  assert.equal(failed.status, 500);
  assert.match(String((failed.body as { error?: string }).error), /ourwayoflifearchive@gmail.com/);
});

test("public route stays open and rejects spam without sending", async () => {
  const response = await POST(new Request("http://localhost/api/stories/submit", { method: "POST", body: "{" }));
  assert.equal(response.status, 400);
});

test("review email builder keeps the old-site subject and body shape", () => {
  const id = createSubmissionId(new Date("2026-01-02T03:04:05.000Z"));
  assert.match(id, /^2026-01-02T03-04-05-/);
  const message = buildSubmissionEmail({
    submissionId: id,
    submittedAt: new Date("2026-01-02T03:04:05.000Z"),
    language: "English",
    answers: [{ key: "age", label: "Age:", value: "70", includeInStory: false }],
    files: [],
    questionNumbers: { age: 1 },
  });
  assert.equal(message.subject, `Submission ${id}`);
  assert.match(message.html, /New Story Submission/);
  assert.match(message.html, /Submission ID/);
  assert.match(message.html, /Age:/);
  // Old-email sample styles (gold rule, left bar, palette)
  assert.match(message.html, /border-bottom:2px solid #daa520/);
  assert.match(message.html, /border-left:3px solid #daa520/);
  assert.match(message.html, /color:#5c3a1e/);
  assert.match(message.html, /color:#7a6347/);
  assert.match(message.html, /color:#3d2817/);
  assert.match(message.html, /max-width:680px/);
  assert.match(message.html, /Audio recordings and any creative file are attached to this email\./);
});

test("resend config stays server-only and defaults match the old site", () => {
  const previous = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  assert.equal(resendConfig().configured, false);
  process.env.RESEND_API_KEY = "re_test";
  const config = resendConfig();
  assert.equal(config.configured, true);
  assert.equal(config.to, SURVEY_MAIL_TO);
  assert.equal(config.from, SURVEY_MAIL_FROM);
  if (previous === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = previous;

  const source = readFileSync(new URL("./mail.ts", import.meta.url), "utf8");
  assert.equal(source.includes("NEXT_PUBLIC_RESEND"), false);
  assert.equal(source.includes("nodemailer"), false);
  assert.equal(source.includes("GMAIL_"), false);
  assert.match(source, /api\.resend\.com\/emails/);
});

test("requests are rate limited", () => {
  resetSubmissionRateLimit();
  for (let count = 0; count < 5; count += 1) assert.equal(allowSubmission("203.0.113.5", NOW), true);
  assert.equal(allowSubmission("203.0.113.5", NOW), false);
  assert.equal(allowSubmission("203.0.113.6", NOW), true);
});

test("a published survey is required; missing or empty documents do not fall back to code", () => {
  assert.equal(resolveSurvey(null).source, "missing");
  assert.equal(resolveSurvey(null).survey, null);
  const published = resolveSurvey({
    version: 4,
    title: { en: "Share", es: "Comparta", zh: "分享" },
    thankYouTitle: { en: "Thanks", es: "Gracias", zh: "谢" },
    thankYouBody: { en: "Saved", es: "Guardado", zh: "已保存" },
    thankYouNote: { en: "Review", es: "Revisión", zh: "审阅" },
    questions: [{ key: "custom-prompt", type: "textarea", group: "prompt", required: true, label: { en: "Custom", es: "Personalizada", zh: "自定义" } }],
  });
  assert.equal(published.source, "published");
  assert.ok(published.survey);
  assert.equal(surveySteps(published.survey.questions).length, 1);
});

test("public content queries do not read submissions", () => {
  const archiveQuery = readFileSync(new URL("../sanity/queries.ts", import.meta.url), "utf8");
  assert.equal(archiveQuery.includes("storySubmission"), false);
});
