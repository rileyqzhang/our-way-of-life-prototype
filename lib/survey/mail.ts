import { MAX_ATTACHMENT_BYTES } from "@/lib/survey/limits";
import type { SurveyAnswer, SurveyFile } from "@/lib/survey/types";

export const SURVEY_MAIL_TO = "ourwayoflifearchive@gmail.com";
/** Exact From used by the previous Netlify / Resend site. */
export const SURVEY_MAIL_FROM = "Our Way of Life <onboarding@resend.dev>";
export { MAX_ATTACHMENT_BYTES };

export function createSubmissionId(now = new Date()) {
  // Same as the old Netlify function: ISO stamp with : and . → -, plus 6-char suffix.
  return `${now.toISOString().replace(/[:.]/g, "-").slice(0, 19)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function resendConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim() || "";
  const to = process.env.SURVEY_NOTIFY_TO?.trim() || SURVEY_MAIL_TO;
  const fromRaw = process.env.SURVEY_NOTIFY_FROM?.trim() || "";
  const from = fromRaw
    ? fromRaw.includes("<")
      ? fromRaw
      : `Our Way of Life <${fromRaw}>`
    : SURVEY_MAIL_FROM;
  return { apiKey, to, from, configured: Boolean(apiKey) };
}

/** Matches the old Netlify submit-story.js escape helper. */
function escapeHtml(value: string) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function extensionFor(contentType: string, filename: string) {
  if (/\.[a-z0-9]+$/i.test(filename)) return "";
  if (contentType.includes("mp4") || contentType.includes("aac") || contentType.includes("m4a")) return ".m4a";
  if (contentType.includes("ogg")) return ".ogg";
  if (contentType.includes("mpeg") || contentType.includes("mp3")) return ".mp3";
  if (contentType.startsWith("image/")) {
    const subtype = contentType.split("/")[1]?.split(";")[0] || "jpg";
    return `.${subtype === "jpeg" ? "jpg" : subtype}`;
  }
  return ".webm";
}

function answerBlock(label: string, value: string) {
  // Exact markup from the old Resend email / Netlify submit-story.js
  return `
        <div style="margin-bottom:18px;">
          <div style="color:#5c3a1e;font-weight:600;font-size:14px;line-height:1.4;margin-bottom:6px;">${escapeHtml(label)}</div>
          <div style="background:#fff;border-left:3px solid #daa520;padding:10px 14px;white-space:pre-wrap;font-size:14px;line-height:1.5;">${escapeHtml(value)}</div>
        </div>`;
}

export function buildSubmissionEmail(input: {
  submissionId: string;
  submittedAt: Date;
  language: string;
  answers: SurveyAnswer[];
  files: SurveyFile[];
  questionNumbers: Record<string, number>;
}) {
  const attachmentNames = new Map<string, string>();
  const attachments = input.files
    .filter((file) => file.dataBase64 && file.byteLength > 0)
    .map((file) => {
      const audioKey = file.key.endsWith("__audio") ? file.key.slice(0, -"__audio".length) : "";
      const questionKey = audioKey || file.key;
      const number = input.questionNumbers[questionKey] || input.questionNumbers[file.key] || 0;
      const base =
        number > 0
          ? `Q${number}-${input.submissionId}`
          : `file-${input.submissionId}-${questionKey}`;
      const ext = extensionFor(file.contentType || "", file.filename);
      const filename = `${base}${ext || (file.filename.includes(".") ? "" : ".bin")}`;
      if (audioKey) attachmentNames.set(audioKey, filename);
      else attachmentNames.set(file.key, filename);
      return {
        filename,
        content: Buffer.from(file.dataBase64!, "base64"),
        contentType: file.contentType || "application/octet-stream",
      };
    });

  const blocks = input.answers
    .map((answer) => {
      const audioName = attachmentNames.get(answer.key);
      const value = audioName
        ? `${answer.value || "(no typed answer)"}\n\n[Audio recording attached: ${audioName}]`
        : answer.value;
      return answerBlock(answer.label, value);
    })
    .join("");

  const orphanBlocks = [...attachmentNames.entries()]
    .filter(([key]) => !input.answers.some((answer) => answer.key === key))
    .map(([key, filename]) => answerBlock(key, `[File attached: ${filename}]`))
    .join("");

  // Outer shell matches source-documents/old-email/sample-submission.html (old Netlify template).
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:680px;margin:0 auto;color:#3d2817;">
      <h2 style="color:#5c3a1e;border-bottom:2px solid #daa520;padding-bottom:8px;">New Story Submission</h2>
      <p style="color:#7a6347;font-size:13px;">
        <strong>Submission ID:</strong> ${escapeHtml(input.submissionId)}<br>
        <strong>Submitted:</strong> ${input.submittedAt.toUTCString()}<br>
        <strong>Language:</strong> ${escapeHtml(input.language)}
      </p>
      ${blocks}${orphanBlocks}
      <p style="color:#a8987b;font-size:12px;margin-top:24px;">
        Audio recordings and any creative file are attached to this email.
      </p>
    </div>
  `;

  return {
    subject: `Submission ${input.submissionId}`,
    html,
    attachments,
  };
}

export async function sendSubmissionEmail(message: {
  subject: string;
  html: string;
  attachments: { filename: string; content: Buffer; contentType: string }[];
}) {
  const config = resendConfig();
  if (!config.configured) return { sent: false as const, reason: "not_configured" as const };

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [config.to],
      subject: message.subject,
      html: message.html,
      attachments: message.attachments.map((file) => ({
        filename: file.filename,
        content: file.content.toString("base64"),
      })),
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Resend responded ${response.status}${detail ? `: ${detail}` : ""}`);
  }

  return { sent: true as const, reason: "sent" as const };
}
