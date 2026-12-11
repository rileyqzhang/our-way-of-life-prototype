# Auto-translation (Sanity)

The site displays stored `en` / `es` / `zh` fields only. Gemini fills the non-source languages after content is published. Runtime pages never call Gemini.

## Environment (server only)

| Variable | Role |
|----------|------|
| `GEMINI_API_KEY` | Google Gemini API key |
| `GEMINI_MODEL` | Optional primary model id (default `gemini-flash-lite-latest`). |
| `GEMINI_RPM` | Optional primary rate limit (default `8` req/min; `0` disables). Short 429s wait on `retryDelay` and retry. |
| `GEMINI_DAILY_LIMIT` | Optional **successful** primary request cap per `America/Los_Angeles` day (default `200`; `0` disables). Failures do not count. Google 429 daily/token quota always stops the run and logs `quotaId` / `quotaMetric` / `retryDelay`. |
| `GEMINI_FALLBACK_MODEL` | Failed-batch retry model (default `gemini-4-hydrogen`). |
| `GEMINI_FALLBACK_DAILY_LIMIT` | Max successful fallback requests per Pacific day (default `15`; `0` disables fallback). Separate counter from primary. |
| `GEMINI_FALLBACK_RPM` | Fallback rate limit (default `4`). |
| `SANITY_API_WRITE_TOKEN` | Write translations back (also used by migrate scripts) |
| `SANITY_API_READ_TOKEN` | Optional read token |
| `SANITY_WEBHOOK_SECRET` | Verify Sanity → `/api/translate/webhook` (phase 2 route) |
| `NEXT_PUBLIC_SANITY_PROJECT_ID` / `NEXT_PUBLIC_SANITY_DATASET` | Existing project settings |

Never use `NEXT_PUBLIC_` for Gemini or write tokens.

## Local one-document test

```bash
npx tsx scripts/translate-doc.ts --id=homePage          # dry run
npx tsx scripts/translate-doc.ts --id=homePage --write  # backup, translate, patch published + draft
```

## Seal baselines for existing translations (no Gemini)

Legacy es/zh without `i18n` would otherwise stay `manual_hold`. Run baseline once:

```bash
npx tsx scripts/translate-backfill.ts                            # dry-run translate scan (all types)
npx tsx scripts/translate-backfill.ts --only=homePage,story
npx tsx scripts/translate-backfill.ts --only=timelineEvent,teamMember,survey --write
npx tsx scripts/translate-backfill.ts --baseline                 # dry run seal i18n
npx tsx scripts/translate-backfill.ts --baseline --only=homePage
npx tsx scripts/translate-backfill.ts --baseline --id=homePage
npx tsx scripts/translate-backfill.ts --baseline --write         # backup + write i18n only

Large docs are split into Gemini requests of ~4,000 source characters (segment fields stay together). Each batch is validated (tag + paragraph/block counts) and written on its own; a failed batch does not roll back earlier batches. Short 429s wait on `retryDelay` and retry; daily/billing quota stops the run and saves progress without marking unfinished batches failed.

# Or one doc:
npx tsx scripts/translate-doc.ts --id=homePage --baseline
npx tsx scripts/translate-doc.ts --id=homePage --baseline --write
```

Empty source or empty target fields are not sealed (left for normal translate).

Story original language backfill:

```bash
npx tsx scripts/migrate-story-original-language.ts           # dry run
npx tsx scripts/migrate-story-original-language.ts --write
```

## Sanity webhook (phase 2 route; configure when deploying the route)

Create a webhook in [Sanity manage](https://www.sanity.io/manage) → API → Webhooks:

- **URL:** `https://<your-vercel-host>/api/translate/webhook`
- **Trigger on:** Create and Update  
- **Filter (GROQ):** only published docs in the translation registry, never drafts:

```
!(_id in path("drafts.**"))
&& _type in [
  "story",
  "homePage",
  "aboutPage",
  "storyPage",
  "collectionPage",
  "collection",
  "teamMember",
  "publication",
  "timelineEvent",
  "survey",
  "siteSettings",
  "researchAccessPage",
  "researchMethodologyPage",
  "researchPublicationsPage",
  "page"
]
```

- **Projection:** useful to include `_id`, `_type`, and `originalLanguage` for stories; the route may also re-fetch the full document.
- **Secret:** same value as `SANITY_WEBHOOK_SECRET`.
- **HTTP method:** POST.

Set `maxDuration` on the Vercel function high enough for Gemini (for example 60s). Partial field failures are recorded; successful fields are written immediately so a later run can finish the rest. Hash metadata prevents a write-back from looping.

## Change detection (summary)

- **Pronouns (EN):** Infer interviewee gender from the source; use consistent he/she (they only when unknown — never mix).
- **Per-field source:** Prefer the document `originalLanguage` when that locale slot has content; if empty, fall back to the first filled of `en` → `es` → `zh`. Dry-run / reports mark those rows with `fallback_source=<lang>`.
- Empty preferred source and no filled fallback → skip `empty_source`.
- Empty target → translate.
- Target equals source (copied source locale into en/es/zh) → translate (not `manual_hold`), unless the text is language-agnostic (years, numbers, short all-caps acronyms) or on `IDENTICAL_OK_WHITELIST` (e.g. `Black Lives Matter`) → skip `identical_ok`.
- Source hash unchanged → skip (stops webhook loops).
- Source changed, target still equals last auto hash → retranslate.
- Source changed, target differs from last auto hash → do not overwrite; set `needsReview`.
- Existing distinct target with no `i18n` baseline yet → leave as-is (legacy / `manual_hold`).

## Draft sync

When writing translations to a published id, if `drafts.<id>` exists, the same locale values and `i18n` metadata are patched onto the draft so the next Publish cannot wipe translations with a stale draft.
