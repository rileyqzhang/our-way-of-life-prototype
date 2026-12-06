/**
 * Import the archived Share Your Story questionnaire into Sanity.
 *
 * Usage:
 *   npx tsx scripts/migrate-survey.ts           # dry run
 *   npx tsx scripts/migrate-survey.ts --write   # backup + write + publish
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";
import type { SurveyConfig, SurveyQuestion, SurveyText } from "@/lib/survey/types";
import { legacySurvey } from "./_archive/legacy-survey";

loadEnvConfig(process.cwd());

const write = process.argv.includes("--write");
const SURVEY_ID = "shareYourStorySurvey";

function words(value: SurveyText) {
  return { _type: "localeString" as const, en: value.en || "", es: value.es || "", zh: value.zh || "" };
}

function prose(value: SurveyText) {
  return { _type: "localeText" as const, en: value.en || "", es: value.es || "", zh: value.zh || "" };
}

function questionDoc(question: SurveyQuestion, index: number) {
  return {
    _type: "surveyQuestion" as const,
    _key: `q${index}-${question.key}`,
    key: question.key,
    type: question.type,
    group: question.group,
    required: question.required,
    label: words(question.label),
    description: question.description ? prose(question.description) : undefined,
    placeholder: question.placeholder ? words(question.placeholder) : undefined,
    accept: question.accept,
    options: question.options?.map((option, optionIndex) => ({
      _type: "object" as const,
      _key: `o${index}${optionIndex}`,
      value: option.value,
      label: words(option.label),
    })),
  };
}

function surveyDocument(source: SurveyConfig) {
  return {
    _id: SURVEY_ID,
    _type: "survey" as const,
    version: source.version,
    title: words(source.title),
    introduction: prose(source.introduction),
    submitNote: prose(source.submitNote),
    confirmationTitle: words(source.confirmationTitle),
    confirmationBody: prose(source.confirmationBody),
    thankYouTitle: words(source.thankYouTitle),
    thankYouBody: prose(source.thankYouBody),
    thankYouNote: prose(source.thankYouNote),
    questions: source.questions.map(questionDoc),
  };
}

function preview(source: SurveyConfig) {
  return {
    id: source.id,
    version: source.version,
    title: source.title,
    introduction: source.introduction,
    submitNote: source.submitNote,
    confirmationTitle: source.confirmationTitle,
    confirmationBody: source.confirmationBody,
    thankYouTitle: source.thankYouTitle,
    thankYouBody: source.thankYouBody,
    thankYouNote: source.thankYouNote,
    questionCount: source.questions.length,
    questions: source.questions.map((question) => ({
      key: question.key,
      type: question.type,
      group: question.group,
      required: question.required,
      label: question.label,
      options: question.options?.map((option) => option.value) || [],
    })),
  };
}

async function main() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("SANITY_API_WRITE_TOKEN is missing.");

  const client = createClient({
    projectId,
    dataset,
    apiVersion: "2024-10-01",
    token,
    useCdn: false,
    perspective: "raw",
  });

  const existing = await client.fetch(`*[_id == $id || _id == $draft]{_id, version, title, "questionCount": count(questions)}`, {
    id: SURVEY_ID,
    draft: `drafts.${SURVEY_ID}`,
  });
  const proposed = surveyDocument(legacySurvey);
  const summary = preview(legacySurvey);

  console.log(`Mode: ${write ? "WRITE" : "DRY RUN"}`);
  console.log(`\nExisting documents: ${JSON.stringify(existing, null, 2)}`);
  console.log(`\n=== Survey to import (${summary.questionCount} questions) ===\n`);
  console.log(`Title EN: ${summary.title.en}`);
  console.log(`Title ES: ${summary.title.es}`);
  console.log(`Title ZH: ${summary.title.zh}`);
  console.log(`\nIntroduction EN: ${summary.introduction.en}`);
  console.log(`\nThank-you EN: ${summary.thankYouTitle.en} / ${summary.thankYouBody.en}`);
  console.log("\nQuestions:");
  for (const [index, question] of summary.questions.entries()) {
    console.log(
      `  ${index + 1}. [${question.group}/${question.type}${question.required ? "*" : ""}] ${question.key} — ${question.label.en}`,
    );
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(backupDir, { recursive: true });
  const reportFile = path.join(backupDir, `survey-dry-run-${stamp}.json`);
  writeFileSync(reportFile, `${JSON.stringify({ mode: write ? "write" : "dry-run", existing, summary, proposed }, null, 2)}\n`);
  console.log(`\nReport: ${path.relative(process.cwd(), reportFile)}`);

  if (!write) {
    console.log("\nDry run only. Re-run with --write to backup, write, and publish.");
    return;
  }

  const live = await client.fetch(`*[_id == $id || _id == $draft]`, {
    id: SURVEY_ID,
    draft: `drafts.${SURVEY_ID}`,
  });
  const backupFile = path.join(backupDir, `survey-before-write-${stamp}.json`);
  writeFileSync(backupFile, `${JSON.stringify({ exportedAt: new Date().toISOString(), documents: live }, null, 2)}\n`);
  console.log(`Backup: ${path.relative(process.cwd(), backupFile)}`);

  await client.createOrReplace(proposed);
  const draftId = `drafts.${SURVEY_ID}`;
  if (await client.getDocument(draftId)) {
    await client.createOrReplace({ ...proposed, _id: draftId });
  }
  console.log(`Wrote and published ${SURVEY_ID} (${legacySurvey.questions.length} questions).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
