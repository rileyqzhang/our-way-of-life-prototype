import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export class DailyLimitReachedError extends Error {
  readonly code = "GEMINI_DAILY_LIMIT";
  constructor(message: string) {
    super(message);
    this.name = "DailyLimitReachedError";
  }
}

export type GeminiQuotaKind = "rpm" | "daily" | "token" | "unknown";

export type GeminiQuotaDetails = {
  kind: GeminiQuotaKind;
  quotaId?: string;
  quotaMetric?: string;
  retryDelay?: string;
  /** Human-readable one-liner for logs (no secrets). */
  summary: string;
};

/** Google / provider daily or token quota on the primary model — stop the whole run. */
export class QuotaExceededError extends Error {
  readonly code = "GEMINI_QUOTA_EXCEEDED";
  readonly details: GeminiQuotaDetails;
  constructor(message: string, details: GeminiQuotaDetails) {
    super(message);
    this.name = "QuotaExceededError";
    this.details = details;
  }
}

/** Fallback model daily budget exhausted — skip fallback for this batch; do not stop the primary run. */
export class FallbackLimitReachedError extends Error {
  readonly code = "GEMINI_FALLBACK_LIMIT";
  readonly details?: GeminiQuotaDetails;
  constructor(message: string, details?: GeminiQuotaDetails) {
    super(message);
    this.name = "FallbackLimitReachedError";
    this.details = details;
  }
}

type DayState = {
  day: string; // YYYY-MM-DD America/Los_Angeles
  count: number;
};

/** Calendar day in America/Los_Angeles (matches Google AI Studio free-tier reset). */
export function pacificDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function primaryStatePath() {
  return path.join(process.cwd(), "source-documents/backups/gemini-daily-usage.json");
}

function fallbackStatePath() {
  return path.join(process.cwd(), "source-documents/backups/gemini-fallback-daily-usage.json");
}

function readState(file: string): DayState {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as DayState;
    if (raw && typeof raw.day === "string" && typeof raw.count === "number") return raw;
  } catch {
    // missing or invalid
  }
  return { day: pacificDay(), count: 0 };
}

function writeState(file: string, state: DayState) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
}

/** Strip API keys from log text. */
export function redactSecrets(text: string): string {
  return text
    .replace(/([?&]key=)[^&\s"'\\]+/gi, "$1REDACTED")
    .replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, "REDACTED_KEY");
}

/** Primary RPM. Default 8. Set GEMINI_RPM=0 to disable pacing. */
export function geminiRpm(): number {
  const raw = process.env.GEMINI_RPM?.trim();
  if (raw === "0") return 0;
  const n = raw ? Number(raw) : 8;
  return Number.isFinite(n) && n > 0 ? n : 8;
}

/** Max successful primary requests per Pacific day. Default 200. Set GEMINI_DAILY_LIMIT=0 to disable. */
export function geminiDailyLimit(): number {
  const raw = process.env.GEMINI_DAILY_LIMIT?.trim();
  if (raw === "0") return 0;
  const n = raw ? Number(raw) : 200;
  return Number.isFinite(n) && n > 0 ? n : 200;
}

/** Fallback model for failed batches. Default gemini-4-hydrogen. */
export function geminiFallbackModel(): string {
  return process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-4-hydrogen";
}

/** Max successful fallback requests per Pacific day. Default 15. Set 0 to disable fallback. */
export function geminiFallbackDailyLimit(): number {
  const raw = process.env.GEMINI_FALLBACK_DAILY_LIMIT?.trim();
  if (raw === "0") return 0;
  const n = raw ? Number(raw) : 15;
  return Number.isFinite(n) && n > 0 ? n : 15;
}

/** Fallback RPM. Default 4 (hydrogen free tier ~5). Set 0 to disable pacing. */
export function geminiFallbackRpm(): number {
  const raw = process.env.GEMINI_FALLBACK_RPM?.trim();
  if (raw === "0") return 0;
  const n = raw ? Number(raw) : 4;
  return Number.isFinite(n) && n > 0 ? n : 4;
}

export function getGeminiDailyUsage() {
  const today = pacificDay();
  const state = readState(primaryStatePath());
  if (state.day !== today) return { day: today, count: 0, limit: geminiDailyLimit() };
  return { day: state.day, count: state.count, limit: geminiDailyLimit() };
}

export function getGeminiFallbackDailyUsage() {
  const today = pacificDay();
  const state = readState(fallbackStatePath());
  if (state.day !== today) return { day: today, count: 0, limit: geminiFallbackDailyLimit() };
  return { day: state.day, count: state.count, limit: geminiFallbackDailyLimit() };
}

let lastPrimaryAt = 0;
let lastFallbackAt = 0;
let primaryChain: Promise<void> = Promise.resolve();
let fallbackChain: Promise<void> = Promise.resolve();

export function parseRetryDelayMs(message: string): number | null {
  const seconds =
    /retry in\s*([0-9]+(?:\.[0-9]+)?)\s*s/i.exec(message)?.[1] ||
    /retryDelay["\s:]*"?([0-9]+(?:\.[0-9]+)?)s"?/i.exec(message)?.[1];
  if (seconds) {
    const ms = Math.ceil(Number(seconds) * 1000);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  const msRaw = /retryDelay["\s:]*"?([0-9]+)ms"?/i.exec(message)?.[1];
  if (msRaw) {
    const ms = Number(msRaw);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  return null;
}

export const QUOTA_RETRY_DELAY_MS = 120_000;

function kindFromQuotaLabels(quotaId?: string, quotaMetric?: string): GeminiQuotaKind | null {
  const blob = `${quotaId || ""} ${quotaMetric || ""}`;
  if (!blob.trim()) return null;
  if (/token/i.test(blob)) return "token";
  if (/per\s*minute|PerMinute|requestsperminute/i.test(blob)) return "rpm";
  if (/per\s*day|PerDay|requestsperday/i.test(blob)) return "daily";
  return null;
}

/**
 * Extract quotaId / quotaMetric / retryDelay from a Gemini error body or message.
 * Safe to log — secrets are redacted.
 */
export function parseGeminiQuotaDetails(raw: string): GeminiQuotaDetails {
  const text = redactSecrets(raw);
  let quotaId: string | undefined;
  let quotaMetric: string | undefined;
  let retryDelay: string | undefined;

  const idMatch =
    /"quota[_ ]?id"\s*:\s*"([^"]+)"/i.exec(text) ||
    /quotaId["\s:=]+([A-Za-z0-9_.-]+)/i.exec(text) ||
    /\b(Generate(?:Content)?RequestsPer(?:Day|Minute)PerProjectPerModel[A-Za-z0-9_-]*)\b/.exec(text) ||
    /\b((?:Generate|Input|Output)?TokensPer(?:Day|Minute)PerProjectPerModel[A-Za-z0-9_-]*)\b/.exec(text);
  if (idMatch) quotaId = idMatch[1];

  const metricMatch =
    /"quota[_ ]?metric"\s*:\s*"([^"]+)"/i.exec(text) ||
    /quotaMetric["\s:=]+([A-Za-z0-9_./-]+)/i.exec(text);
  if (metricMatch) quotaMetric = metricMatch[1];

  const delayMatch =
    /"retryDelay"\s*:\s*"([^"]+)"/i.exec(text) ||
    /retryDelay["\s:]*"?([0-9]+(?:\.[0-9]+)?(?:s|ms))"?/i.exec(text) ||
    /retry in\s*([0-9]+(?:\.[0-9]+)?\s*s)/i.exec(text);
  if (delayMatch) retryDelay = delayMatch[1].replace(/\s+/g, "");

  let kind = kindFromQuotaLabels(quotaId, quotaMetric);
  if (!kind) {
    const delayMs = parseRetryDelayMs(text);
    if (/GenerateRequestsPerDay|per\s*day|PerDay|check your plan and billing|billing details/i.test(text)) {
      kind = "daily";
    } else if (/token/i.test(text) && (/quota|limit|exceeded/i.test(text) || /\b429\b/.test(text))) {
      kind = "token";
    } else if (delayMs != null && delayMs >= QUOTA_RETRY_DELAY_MS) {
      kind = "daily";
    } else if (delayMs != null && delayMs < QUOTA_RETRY_DELAY_MS) {
      kind = "rpm";
    } else if (/\b429\b|RESOURCE_EXHAUSTED|rate.?limit/i.test(text)) {
      kind = "rpm";
    } else if (/quota exceeded|exceeded your current quota/i.test(text)) {
      kind = "daily";
    } else {
      kind = "unknown";
    }
  }

  const parts = [
    `kind=${kind}`,
    quotaId ? `quotaId=${quotaId}` : null,
    quotaMetric ? `quotaMetric=${quotaMetric}` : null,
    retryDelay ? `retryDelay=${retryDelay}` : null,
  ].filter(Boolean);
  return {
    kind,
    quotaId,
    quotaMetric,
    retryDelay,
    summary: parts.join(" | "),
  };
}

/**
 * Classify a Gemini 429 (or quota) error for retry vs stop.
 * - rpm → wait and retry
 * - daily / token / unknown-with-quota-wording → stop (or skip fallback)
 */
export function classifyGeminiThrottle(message: string): "rpm" | "quota" | null {
  if (!/\b429\b|RESOURCE_EXHAUSTED|rate.?limit|quota|exceeded your current/i.test(message)) {
    return null;
  }
  const details = parseGeminiQuotaDetails(message);
  if (details.kind === "rpm") return "rpm";
  if (details.kind === "daily" || details.kind === "token") return "quota";
  if (details.kind === "unknown") {
    // Unknown but clearly a throttle message — treat long delay as stop, else rpm.
    const delayMs = parseRetryDelayMs(message);
    if (delayMs != null && delayMs >= QUOTA_RETRY_DELAY_MS) return "quota";
    return "rpm";
  }
  return "quota";
}

/**
 * Reserve a primary request slot (daily cap + RPM). Does not increment —
 * call recordGeminiSuccess after a successful response.
 */
export async function acquireGeminiSlot(): Promise<void> {
  const run = async () => {
    const limit = geminiDailyLimit();
    const today = pacificDay();
    let state = readState(primaryStatePath());
    if (state.day !== today) state = { day: today, count: 0 };
    if (limit > 0 && state.count >= limit) {
      throw new DailyLimitReachedError(
        `GEMINI_DAILY_LIMIT reached (${state.count}/${limit} on ${state.day} America/Los_Angeles). Progress saved; resume tomorrow or raise the limit.`,
      );
    }

    const rpm = geminiRpm();
    if (rpm > 0) {
      const minGap = Math.ceil(60_000 / rpm);
      const wait = Math.max(0, lastPrimaryAt + minGap - Date.now());
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    }
    lastPrimaryAt = Date.now();
  };

  const next = primaryChain.then(run, run);
  primaryChain = next.then(
    () => undefined,
    () => undefined,
  );
  await next;
}

export function recordGeminiSuccess(): void {
  const today = pacificDay();
  const file = primaryStatePath();
  let state = readState(file);
  if (state.day !== today) state = { day: today, count: 0 };
  state.count += 1;
  writeState(file, state);
}

/**
 * Reserve a fallback (hydrogen) slot. Separate daily counter.
 * Throws FallbackLimitReachedError when exhausted (does not stop the primary run).
 */
export async function acquireGeminiFallbackSlot(): Promise<void> {
  const limit = geminiFallbackDailyLimit();
  if (limit <= 0) {
    throw new FallbackLimitReachedError("GEMINI_FALLBACK_DAILY_LIMIT=0; fallback disabled.");
  }

  const run = async () => {
    const today = pacificDay();
    let state = readState(fallbackStatePath());
    if (state.day !== today) state = { day: today, count: 0 };
    if (state.count >= limit) {
      throw new FallbackLimitReachedError(
        `GEMINI_FALLBACK_DAILY_LIMIT reached (${state.count}/${limit} on ${state.day} America/Los_Angeles). Skipping further fallback retries today.`,
      );
    }

    const rpm = geminiFallbackRpm();
    if (rpm > 0) {
      const minGap = Math.ceil(60_000 / rpm);
      const wait = Math.max(0, lastFallbackAt + minGap - Date.now());
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    }
    lastFallbackAt = Date.now();
  };

  const next = fallbackChain.then(run, run);
  fallbackChain = next.then(
    () => undefined,
    () => undefined,
  );
  await next;
}

export function recordGeminiFallbackSuccess(): void {
  const today = pacificDay();
  const file = fallbackStatePath();
  let state = readState(file);
  if (state.day !== today) state = { day: today, count: 0 };
  state.count += 1;
  writeState(file, state);
}

export function retryWaitMs(message: string, attempt: number, baseMs = 1000): number {
  const fromHeader = parseRetryDelayMs(message);
  if (fromHeader != null) return fromHeader + Math.floor(Math.random() * 250);
  return baseMs * 2 ** attempt + Math.floor(Math.random() * 250);
}

/** Format quota details for console (no secrets). */
export function formatQuotaDetailsForLog(details: GeminiQuotaDetails): string {
  const kindLabel =
    details.kind === "rpm"
      ? "per-minute rate limit"
      : details.kind === "daily"
        ? "daily request quota"
        : details.kind === "token"
          ? "token quota"
          : "unknown quota";
  return [
    `Google 429 stop reason: ${kindLabel}`,
    details.quotaId ? `  quotaId: ${details.quotaId}` : "  quotaId: (not in response)",
    details.quotaMetric ? `  quotaMetric: ${details.quotaMetric}` : "  quotaMetric: (not in response)",
    details.retryDelay ? `  retryDelay: ${details.retryDelay}` : "  retryDelay: (not in response)",
  ].join("\n");
}
