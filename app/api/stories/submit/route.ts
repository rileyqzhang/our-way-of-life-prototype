import { handleSurveySubmission } from "@/lib/survey/handle";
import { MAX_ATTACHMENT_BYTES } from "@/lib/survey/limits";
import { getShareSurvey } from "@/lib/survey/load";

export const runtime = "nodejs";
export const maxDuration = 60;

// Raw attachment limit is 20MB; base64 + form JSON needs headroom.
const MAX_BODY_BYTES = Math.ceil(MAX_ATTACHMENT_BYTES * (4 / 3)) + 1_000_000;

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return Response.json({ error: "Submission is too large." }, { status: 413 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Submission could not be read." }, { status: 400 });
  }
  if (JSON.stringify(body).length > MAX_BODY_BYTES) {
    return Response.json({ error: "Submission is too large." }, { status: 413 });
  }

  const { survey } = await getShareSurvey();
  if (!survey) {
    return Response.json({ error: "The questionnaire is not available.", retry: true }, { status: 503 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const result = await handleSurveySubmission(body && typeof body === "object" ? body : {}, {
    survey,
    ip,
  });
  return Response.json(result.body, { status: result.status });
}
