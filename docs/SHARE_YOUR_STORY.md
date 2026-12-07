# Share Your Story

The public questionnaire lives in the published Sanity `survey` document (`shareYourStorySurvey`) and is edited in Studio under **Share Your Story → Survey**.

## Submission flow

Visitors submit on `/[lang]/share-your-story`. The site:

1. Validates answers (required fields, email format, honeypot, timing, rate limit).
2. Accepts optional audio recordings (MediaRecorder) and an optional creative image.
3. Emails everything to `ourwayoflifearchive@gmail.com` through the **Resend** API (`POST https://api.resend.com/emails`).
4. Does **not** create a Sanity `storySubmission` (or any other) document.

Mail format matches the previous Netlify site:

- From: `Our Way of Life <onboarding@resend.dev>` (override with `SURVEY_NOTIFY_FROM` after verifying a domain)
- Subject: `Submission {ISO-datetime}-{id}`
- Body: “New Story Submission”, Submission ID, time, language, then each question and answer
- Audio/creative files as attachments named `Q{n}-{submissionId}.{ext}`

If sending fails, the visitor sees an error asking them to email `ourwayoflifearchive@gmail.com` directly. Success is never shown unless the email was accepted.

## Server env (never `NEXT_PUBLIC_`)

```bash
RESEND_API_KEY=re_...            # Resend API key for this site
SURVEY_NOTIFY_TO=ourwayoflifearchive@gmail.com   # optional; this is the default
SURVEY_NOTIFY_FROM=              # optional; defaults to Our Way of Life <onboarding@resend.dev>
```

## Studio

Only the Survey singleton is listed. Legacy `storySubmission` schema may still exist for old drafts, but new submissions are not written there.
