import {
  type ProviderRequest,
  type ProviderResponse,
  type TranslateProvider,
  withRetries,
} from "@/lib/translate/provider";

const LANG_NAME: Record<string, string> = {
  en: "English",
  es: "Spanish",
  zh: "Simplified Chinese",
};

function apiKey() {
  return process.env.GEMINI_API_KEY?.trim() || "";
}

function modelName() {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
}

export function createGeminiProvider(): TranslateProvider {
  return {
    async translateBatch(request: ProviderRequest): Promise<ProviderResponse> {
      const key = apiKey();
      if (!key) throw new Error("GEMINI_API_KEY is missing.");
      if (!request.fields.length) return { translations: {} };

      const payload = Object.fromEntries(request.fields.map((field) => [field.key, field.text]));
      const system = [
        "You translate oral-history archive content for Our Way of Life.",
        "Be faithful to the source. Keep the speaker's tone. Do not polish, summarize, or omit.",
        "If the text contains XML-like tags (<p>, <strong>, <em>, <a>, <mark>, <storyImage />), keep every tag exactly — same names, attributes, and counts. Translate only human-visible text.",
        "Chinese must be Simplified Chinese.",
        `Translate from ${LANG_NAME[request.sourceLang] || request.sourceLang} to ${LANG_NAME[request.targetLang] || request.targetLang}.`,
        "Return a single JSON object whose keys match the input keys and whose values are translated strings. No markdown fences.",
      ].join(" ");

      return withRetries(async () => {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName()}:generateContent?key=${encodeURIComponent(key)}`;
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
          const detail = await response.text().catch(() => "");
          throw new Error(`Gemini HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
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
        return { translations };
      });
    },
  };
}
