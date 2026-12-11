export const LOCALES = ["en", "es", "zh"] as const;
export type LocaleCode = (typeof LOCALES)[number];

export type LocaleKind = "string" | "text" | "block" | "highlightTitle" | "sectionText";

export type TranslationMeta = {
  sourceHash?: string;
  generated?: Partial<Record<LocaleCode, string>>;
  needsReview?: Partial<Record<LocaleCode, boolean>>;
};

export type LocaleValue = {
  _type?: string;
  en?: unknown;
  es?: unknown;
  zh?: unknown;
  i18n?: TranslationMeta;
};

export type FieldDecision =
  | {
      action: "skip";
      reason:
        | "unchanged"
        | "empty_source"
        | "empty_target"
        | "manual_hold"
        | "already_baselined"
        | "target_equals_source"
        | "identical_ok";
    }
  | { action: "translate"; reason: "empty_target" | "source_changed_auto" | "target_equals_source" }
  | { action: "mark_review"; reason: "source_changed_manual" }
  | { action: "baseline"; reason: "seal_existing" };

export type FieldPlan = {
  path: string;
  kind: LocaleKind;
  sourceLang: LocaleCode;
  /** True when sourceLang came from en/es/zh fallback because preferred original was empty. */
  fallbackSource?: boolean;
  targetLang: LocaleCode;
  decision: FieldDecision;
  sourceChars: number;
  sourceValue: unknown;
  targetValue: unknown;
  meta: TranslationMeta;
};

export type TranslateFieldResult =
  | { path: string; targetLang: LocaleCode; ok: true; value: unknown; meta: TranslationMeta }
  | { path: string; targetLang: LocaleCode; ok: false; error: string };

export type TranslateBatchFailure = {
  targetLang: LocaleCode;
  batchIndex: number;
  paths: string[];
  sourceChars: number;
  error: string;
};

export type TranslateDocumentReport = {
  id: string;
  type: string;
  sourceLang: LocaleCode;
  dryRun: boolean;
  mode?: "translate" | "baseline";
  plans: FieldPlan[];
  toTranslate: FieldPlan[];
  toBaseline?: FieldPlan[];
  markReview: FieldPlan[];
  skipped: FieldPlan[];
  estimatedChars: number;
  estimatedRequests: number;
  written?: TranslateFieldResult[];
  batchFailures?: TranslateBatchFailure[];
  draftSynced?: boolean;
  backupPath?: string;
  stoppedDueToDailyLimit?: boolean;
  /** Why the document run stopped early (local limit or Google quota). */
  stopReason?: string;
  /** Parsed Google 429 quota fields when stop was caused by provider quota. */
  quotaDetails?: {
    kind: "rpm" | "daily" | "token" | "unknown";
    quotaId?: string;
    quotaMetric?: string;
    retryDelay?: string;
    summary: string;
  };
};

export type BaselineBatchReport = {
  dryRun: boolean;
  documents: TranslateDocumentReport[];
  byType: Record<string, { docs: number; fields: number }>;
  totalFields: number;
  backupPath?: string;
};

export type TranslateBatchReport = {
  dryRun: boolean;
  documents: TranslateDocumentReport[];
  byType: Record<
    string,
    { docs: number; fields: number; chars: number; requests: number }
  >;
  totalFields: number;
  totalChars: number;
  totalRequests: number;
  stoppedDueToDailyLimit?: boolean;
  progressPath?: string;
  stopReason?: string;
  quotaDetails?: {
    kind: "rpm" | "daily" | "token" | "unknown";
    quotaId?: string;
    quotaMetric?: string;
    retryDelay?: string;
    summary: string;
  };
};
