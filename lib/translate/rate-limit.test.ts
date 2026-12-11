import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyGeminiThrottle,
  parseGeminiQuotaDetails,
  parseRetryDelayMs,
  QUOTA_RETRY_DELAY_MS,
  redactSecrets,
} from "@/lib/translate/rate-limit";

test("parseRetryDelayMs reads retry in Ns and retryDelay", () => {
  assert.equal(parseRetryDelayMs("Please retry in 23.4s"), 23400);
  assert.equal(parseRetryDelayMs('retryDelay":"12s"'), 12000);
  assert.equal(parseRetryDelayMs("no delay here"), null);
});

test("classifyGeminiThrottle treats short 429 as rpm", () => {
  assert.equal(
    classifyGeminiThrottle("Gemini HTTP 429: RESOURCE_EXHAUSTED Please retry in 8.2s"),
    "rpm",
  );
  assert.equal(classifyGeminiThrottle("HTTP 429 rate limit exceeded, retryDelay\":\"5s\""), "rpm");
});

test("classifyGeminiThrottle treats daily/billing quota as quota", () => {
  assert.equal(
    classifyGeminiThrottle(
      "Gemini HTTP 429: You exceeded your current quota, please check your plan and billing details.",
    ),
    "quota",
  );
  assert.equal(
    classifyGeminiThrottle("429 GenerateRequestsPerDayPerProjectPerModel-FreeTier"),
    "quota",
  );
  assert.equal(
    classifyGeminiThrottle(`Gemini HTTP 429: Please retry in ${QUOTA_RETRY_DELAY_MS / 1000 + 10}s`),
    "quota",
  );
});

test("parseGeminiQuotaDetails extracts quotaId, quotaMetric, retryDelay and kind", () => {
  const body = JSON.stringify({
    error: {
      code: 429,
      message: "Resource exhausted",
      details: [
        {
          "@type": "type.googleapis.com/google.rpc.ErrorInfo",
          metadata: {
            quota_id: "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
            quota_metric: "generativelanguage.googleapis.com/generate_content_free_tier_requests",
          },
        },
        {
          "@type": "type.googleapis.com/google.rpc.RetryInfo",
          retryDelay: "36s",
        },
      ],
    },
  });
  const details = parseGeminiQuotaDetails(`Gemini HTTP 429: ${body}`);
  assert.equal(details.kind, "daily");
  assert.equal(details.quotaId, "GenerateRequestsPerDayPerProjectPerModel-FreeTier");
  assert.equal(details.quotaMetric, "generativelanguage.googleapis.com/generate_content_free_tier_requests");
  assert.equal(details.retryDelay, "36s");
});

test("parseGeminiQuotaDetails classifies per-minute and token quotas", () => {
  assert.equal(
    parseGeminiQuotaDetails("429 quotaId=GenerateRequestsPerMinutePerProjectPerModel-FreeTier retryDelay:5s")
      .kind,
    "rpm",
  );
  assert.equal(
    parseGeminiQuotaDetails("429 quota_id=GenerateContentInputTokensPerModelPerMinute-FreeTier").kind,
    "token",
  );
});

test("redactSecrets strips API keys", () => {
  const redacted = redactSecrets(
    "https://generativelanguage.googleapis.com/v1beta/models/x:generateContent?key=AIzaSyDummyKeyValue1234567890",
  );
  assert.equal(redacted.includes("AIza"), false);
  assert.match(redacted, /key=REDACTED|REDACTED_KEY/);
});
