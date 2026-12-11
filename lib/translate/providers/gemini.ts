import { type ProviderRequest, type ProviderResponse, type TranslateProvider } from "@/lib/translate/provider";
import {
  acquireGeminiFallbackSlot,
  acquireGeminiSlot,
  classifyGeminiThrottle,
  FallbackLimitReachedError,
  geminiFallbackModel,
  parseGeminiQuotaDetails,
  QuotaExceededError,
  recordGeminiFallbackSuccess,
  recordGeminiSuccess,
  redactSecrets,
  retryWaitMs,
} from "@/lib/translate/rate-limit";

const LANG_NAME: Record<string, string> = {
  en: "English",
  es: "Spanish",
  zh: "Simplified Chinese",
};

function apiKey() {
  return process.env.GEMINI_API_KEY?.trim() || "";
}

/** Resolved from GEMINI_MODEL; default gemini-flash-lite-latest. */
export function geminiModelName() {
  return process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest";
}

const TRANSIENT = /\b503\b|\b502\b|\b504\b|timeout|ECONNRESET|fetch failed/i;

export type GeminiProviderOptions = {
  /** Override model id for this provider instance. */
  model?: string;
  /** primary = main backfill counter; fallback = hydrogen failed-batch counter. */
  slot?: "primary" | "fallback";
};

function buildSystem(request: ProviderRequest) {
  return [
    "You translate oral-history archive content for Our Way of Life.",
    "Be faithful to the source. Keep the speaker's tone. Do not polish, summarize, or omit.",
    "If the text contains XML-like tags (<p>, <strong>, <em>, <a>, <mark>, <storyImage />), keep every tag exactly — same names, attributes, and counts. Translate only human-visible text.",
    "Chinese must be Simplified Chinese.",
    "Keep personal pronouns consistent for each person. Infer the interviewee's gender from the source (Spanish/Chinese gender marking and context). In English use he or she consistently; only use they when gender truly cannot be determined — never mix her/they or he/they for the same person.",
    `Translate from ${LANG_NAME[request.sourceLang] || request.sourceLang} to ${LANG_NAME[request.targetLang] || request.targetLang}.`,
    "Return a single JSON object whose keys match the input keys and whose values are translated strings. No markdown fences.",
  ].join(" ");
}

export function createGeminiProvider(options: GeminiProviderOptions = {}): TranslateProvider {
  const slot = options.slot || "primary";
  const model = options.model || (slot === "fallback" ? geminiFallbackModel() : geminiModelName());

  return {
    async translateBatch(request: ProviderRequest): Promise<ProviderResponse> {
      const key = apiKey();
      if (!key) throw new Error("GEMINI_API_KEY is missing.");
      if (!request.fields.length) return { translations: {} };

      const payload = Object.fromEntries(request.fields.map((field) => [field.key, field.text]));
      const system = buildSystem(request);
      let attempt = 0;

      for (;;) {
        if (slot === "fallback") await acquireGeminiFallbackSlot();
        else await acquireGeminiSlot();

        try {
          // Key only in URL for the request; never log this URL.
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
          const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [{ text: `${system}\n\nINPUT:\n${JSON.stringify(payload)}` }],
                },
              ],
              generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
            }),
          });
          if (!response.ok) {
            // Keep a large slice so quotaId / quotaMetric / retryDelay survive parsing.
            const detail = await response.text().catch(() => "");
            const safe = redactSecrets(detail);
            throw new Error(`Gemini HTTP ${response.status}${safe ? `: ${safe.slice(0, 4000)}` : ""}`);
          }
          const body = (await response.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(text) as Record<string, unknown>;
          } catch {
            throw new Error("Gemini returned non-JSON translations.");
          }
          const translations: Record<string, string> = {};
          for (const field of request.fields) {
            const value = parsed[field.key];
            if (typeof value !== "string") throw new Error(`Gemini omitted field ${field.key}`);
            translations[field.key] = value;
          }
          if (slot === "fallback") recordGeminiFallbackSuccess();
          else recordGeminiSuccess();
          return { translations };
        } catch (error) {
          if (error instanceof QuotaExceededError || error instanceof FallbackLimitReachedError) throw error;
          const message = error instanceof Error ? error.message : String(error);
          const kind = classifyGeminiThrottle(message);
          if (kind === "quota") {
            const details = parseGeminiQuotaDetails(message);
            if (slot === "fallback") {
              throw new FallbackLimitReachedError(
                `Fallback model quota exceeded (${details.summary}).`,
                details,
              );
            }
            throw new QuotaExceededError(
              `Gemini quota exceeded (${details.summary}). Progress saved; resume later.`,
              details,
            );
          }
          if (kind === "rpm" || TRANSIENT.test(message)) {
            const wait = retryWaitMs(message, attempt);
            attempt += 1;
            await new Promise((resolve) => setTimeout(resolve, wait));
            continue;
          }
          throw error instanceof Error ? error : new Error(message);
        }
      }
    },
  };
}

/** Provider for failed-batch retries (gemini-4-hydrogen by default). */
export function createGeminiFallbackProvider(): TranslateProvider {
  return createGeminiProvider({ slot: "fallback", model: geminiFallbackModel() });
}
