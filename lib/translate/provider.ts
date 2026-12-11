import {
  classifyGeminiThrottle,
  parseGeminiQuotaDetails,
  QuotaExceededError,
  retryWaitMs,
} from "@/lib/translate/rate-limit";
import type { LocaleCode } from "@/lib/translate/types";

export type ProviderFieldInput = {
  key: string;
  kind: "string" | "text" | "tagged";
  text: string;
};

export type ProviderRequest = {
  sourceLang: LocaleCode;
  targetLang: LocaleCode;
  fields: ProviderFieldInput[];
};

export type ProviderResponse = {
  translations: Record<string, string>;
};

export interface TranslateProvider {
  translateBatch(request: ProviderRequest): Promise<ProviderResponse>;
}

export async function withRetries<T>(
  run: () => Promise<T>,
  options: { attempts?: number; baseMs?: number; label?: string } = {},
): Promise<T> {
  const attempts = options.attempts ?? 5;
  const baseMs = options.baseMs ?? 1000;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (classifyGeminiThrottle(message) === "quota") {
        throw new QuotaExceededError(message, parseGeminiQuotaDetails(message));
      }
      const retryable =
        classifyGeminiThrottle(message) === "rpm" || /\b503\b|\b502\b|\b504\b|timeout/i.test(message);
      if (!retryable || attempt === attempts - 1) break;
      const wait = retryWaitMs(message, attempt, baseMs);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
